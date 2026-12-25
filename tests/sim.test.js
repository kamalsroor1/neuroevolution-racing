// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// node --test
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
for (const f of ['maps', 'track', 'car', 'brain', 'evolution', 'pretrained']) require(path.join(__dirname, '..', 'js', f + '.js'));
const { AM } = globalThis;

test('المابات العشرة سليمة: جوه الشاشة والطريق مش بيخبط في نفسه', () => {
  assert.equal(AM.MAP_ORDER.length, 10);
  for (const id of AM.MAP_ORDER) {
    const t = AM.loadTrack(id);
    assert.ok(t.clearance() > t.width + 16, `${id}: جزئين من الطريق قريبين زيادة`);
    assert.ok(t.minRadius() > t.half - 2, `${id}: لفة أضيق من الطريق`);
    for (const p of t.pts) assert.ok(p.x > t.half && p.x < 1200 - t.half && p.y > t.half && p.y < 720 - t.half, `${id}: خارج الشاشة`);
  }
});

test('بيتعلم من الصفر وينجح في امتحانات العشر مابات بالترتيب', () => {
  for (const seed of [1, 3]) {
    const evo = new AM.Evolution(60, AM.makeRng(seed));
    for (const id of AM.MAP_ORDER) {
      const track = AM.loadTrack(id);
      let study = [], ok = false;
      for (let g = 0; g < 80 && !ok; g++) {
        const round = new AM.Round(track, evo.genomes, study.shift());
        while (!round.done) round.step();
        const scores = round.scores(), best = Math.max(...scores), champion = evo.genomes[scores.indexOf(best)];
        evo.evolve(scores);
        if (best < 1 || round.cars.filter((c) => c.laps).length < 6) continue;
        const exam = new AM.Exam(track, champion);
        while (!exam.done) exam.step();
        ok = exam.ok;
        study = exam.mistakes.slice();
      }
      assert.ok(ok, `seed ${seed}: منجحش في ${id}`);
    }
  }
});

test('الخصوم الجاهزين بيكمّلوا لفتين في كل ماب', () => {
  for (const level of AM.PRETRAINED) {
    for (const id of AM.MAP_ORDER) {
      const car = new AM.Car(AM.loadTrack(id), AM.RACE_OFFSET), brain = new AM.Brain(Float32Array.from(level.genome));
      while (car.laps < 2 && car.time < 90) {
        car.step(AM.DT * AM.RACE_TEMPO[level.id], ...brain.think(car.sense()));
        assert.ok(!car.offRoad(), `${level.id} خبط في ${id}`);
      }
      assert.equal(car.laps, 2, `${level.id} مكملش ${id}`);
    }
  }
});

test('التفسير صادق: لو القراية زي المعتاد تأثيرها صفر، والتأثير هو فرق القرار بالظبط', () => {
  const brain = new AM.Brain(Float32Array.from(AM.PRETRAINED[0].genome));
  const usual = new Float32Array(8).fill(0.5), inputs = Float32Array.from(usual);
  inputs[3] = 0.1;
  const { steer, pedal } = brain.explain(inputs, usual);
  const now = Array.from(brain.think(inputs)), before = Array.from(brain.think(usual));
  assert.ok(Math.abs(steer[3] - (now[0] - before[0])) < 1e-6 && Math.abs(pedal[3] - (now[1] - before[1])) < 1e-6);
  for (const i of [0, 1, 2, 4, 5, 6, 7]) assert.equal(steer[i], 0);
});
