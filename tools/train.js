// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// بيدرب الخصوم الجاهزين لوضع السباق ويكتبهم في js/pretrained.js
// التشغيل: node tools/train.js [عدد الأجيال] [seed]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Worker, isMainThread, parentPort } = require('node:worker_threads');
for (const f of ['maps', 'track', 'car', 'brain', 'evolution']) require(path.join(__dirname, '..', 'js', f + '.js'));
const { AM } = globalThis;

// كل حلبة بتتحسب في thread لوحدها
const cache = {};
const getTrack = ([id, seed]) => (cache[id + seed] = cache[id + seed] || AM.loadTrack(id, seed));

// لفتين لوحده من مكان بداية السباق: بيرجع أحسن لفة، أو null لو خبط أو وقف.
function solo(genome, track, offset) {
  const car = new AM.Car(track, offset), brain = new AM.Brain(genome);
  while (car.laps < 2 && car.time < 90) {
    car.step(AM.DT, ...brain.think(car.sense()));
    if (car.offRoad()) return null;
  }
  return car.laps >= 2 ? car.bestLap : null;
}

const JOBS = {
  round({ track, genomes }) {
    const round = new AM.Round(getTrack(track), genomes);
    while (!round.done) round.step();
    return round.scores();
  },
  // لازم ينجح من نص الطريق ومن مكانه في السباق
  solo: ({ track, genome }) => (solo(genome, getTrack(track), 0) && solo(genome, getTrack(track), AM.RACE_OFFSET)),
};

if (!isMainThread) parentPort.on('message', (m) => parentPort.postMessage(JOBS[m.job](m)));
else main();

async function main() {
  const GENS = Number(process.argv[2]) || 70, SEED = Number(process.argv[3]) || 5;
  const pool = Array.from({ length: Math.max(1, Math.min(12, os.availableParallelism() - 1)) }, () => new Worker(__filename));
  const runAll = (jobs) => new Promise((resolve, reject) => {
    const out = [];
    let next = 0, left = jobs.length;
    const feed = (w) => {
      if (next >= jobs.length) return;
      const k = next++;
      w.once('message', (r) => { out[k] = r; feed(w); if (!--left) resolve(out); });
      w.postMessage(jobs[k]);
    };
    pool.forEach((w) => { w.removeAllListeners('error'); w.once('error', reject); feed(w); });
  });

  const maps = AM.MAP_ORDER.map((id) => [id, 0]);
  const training = maps.concat([['random', 1], ['random', 2]]);
  const unseen = Array.from({ length: 12 }, (_, i) => ['random', 100 + i]);
  const evo = new AM.Evolution(100, AM.makeRng(SEED)), finishers = [];

  for (let g = 1; g <= GENS; g++) {
    const total = new Array(evo.size).fill(0);
    // الدرجة باللفات، ومحسوبة على كل الحلبات عشان ميحفظش حلبة واحدة
    for (const scores of await runAll(training.map((track) => ({ job: 'round', track, genomes: evo.genomes })))) scores.forEach((s, i) => (total[i] += Math.sqrt(s)));
    // بنختبر نفس الأرقام المقرّبة اللي هتتحفظ في الملف
    const genome = evo.genomes[total.indexOf(Math.max(...total))].map((v) => +v.toFixed(4));
    const laps = await runAll(maps.map((track) => ({ job: 'solo', track, genome })));
    const passed = (await runAll(unseen.map((track) => ({ job: 'solo', track, genome })))).filter(Boolean).length;
    if (laps.every(Boolean)) finishers.push({ g, laps, passed, genome });
    if (g % 5 === 0 || g === 1) console.log(g, Math.max(...total).toFixed(2), laps.map((l) => (l ? l.toFixed(1) : '×')).join(' '), `unseen ${passed}/12`);
    evo.evolve(total);
  }
  pool.forEach((w) => w.terminate());
  if (!finishers.length) throw new Error('مفيش عقل كمّل كل الحلبات، زوّد عدد الأجيال');

  const sum = (f) => f.laps.reduce((a, b) => a + b, 0);
  const solid = finishers.filter((f) => f.passed >= 10);
  const ranked = (solid.length >= 3 ? solid : finishers).sort((a, b) => sum(b) - sum(a));
  const slow = ranked[0], fast = ranked[ranked.length - 1], mid = (sum(slow) + sum(fast)) / 2;
  const middle = ranked.reduce((a, b) => (Math.abs(sum(b) - mid) < Math.abs(sum(a) - mid) ? b : a));
  const levels = [['easy', 'مبتدئ', slow], ['medium', 'شاطر', middle], ['hard', 'بطل', fast]].map(([id, name, f]) => {
    console.log(id, 'gen', f.g, f.laps.map((l) => l.toFixed(1)).join(' '), `unseen ${f.passed}/12`);
    return { id, name, generation: f.g, genome: Array.from(f.genome, (v) => +v.toFixed(4)) };
  });
  const body = levels.map((l) => '  ' + JSON.stringify(l)).join(',\n');
  fs.writeFileSync(path.join(__dirname, '..', 'js', 'pretrained.js'), `// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)\n// ملف متولد من tools/train.js، متعدلش فيه بإيدك.\n(globalThis.AM = globalThis.AM || {}).PRETRAINED = [\n${body},\n];\n`);
}
