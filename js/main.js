// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// تشغيل اللعبة: وضع التدريب، وضع السباق، والحفظ التلقائي.
(function (root) {
  const AM = root.AM, { $ } = AM, DT = AM.DT;
  const SIZE = 60, RACE_LAPS = 3, SAVE_KEY = 'sawwaq-v2', HISTORY = 400;

  // 3D لو الجهاز فيه WebGL، وإلا الرسم المسطح القديم
  function makeScene(canvas) {
    try { return new AM.Scene3D(canvas); } catch { return new AM.Scene(canvas); }
  }
  const scene = makeScene($('scene')), net = new AM.NetView($('net'));
  const effects = new AM.EffectsView($('effects')), chart = new AM.Chart($('chart'));

  const state = {
    mode: 'train', trackId: 'pyramid', seed: 1, speed: 1, pace: 0.75, paused: false,
    passed: {}, champions: {}, gensHere: 0, stay: false,
    evo: new AM.Evolution(SIZE), history: [], log: [], champion: null, championGen: 0,
    record: 0, bestLap: Infinity, bestLapTrack: null, hotspot: 0, rival: 'easy',
  };
  // phase: تدريب ← امتحان ← نجح. study: أماكن سقط فيها ولازم يذاكرها
  let phase = 'round', exam = null, study = [], passTimer = 0;
  let track, round, race = null, solo = null, home = null, focus = null, picked = null, effect = null, acc = 0, last = 0, spoke = 0;
  // متوسط القرايات المعتاد: ده اللي بنقارن بيه عشان نعرف كل حساس أثّر قد إيه
  const usual = Float32Array.from(AM.INPUTS, () => 0.5);

  /* ---------- حفظ واسترجاع ---------- */
  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        trackId: home || state.trackId, seed: state.seed, passed: state.passed, gensHere: state.gensHere, history: state.history, log: state.log,
        record: state.record, bestLap: state.bestLap, championGen: state.championGen, generation: state.evo.generation,
        mutation: state.evo.mutation, champion: state.champion && pack(state.champion), genomes: state.evo.genomes.map(pack),
        champions: Object.fromEntries(Object.entries(state.champions).map(([k, g]) => [k, pack(g)])),
      }));
    } catch { /* التخزين مقفول أو مليان: اللعبة تشتغل عادي من غير حفظ */ }
  }
  const pack = (g) => Array.from(g, (v) => +v.toFixed(4));

  function restore() {
    try {
      const d = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (!d || d.genomes.length !== SIZE || d.genomes.some((g) => g.length !== AM.GENOME_SIZE)) return false;
      if (d.trackId !== 'random' && !AM.TRACK_DEFS[d.trackId]) return false;
      state.evo.genomes = d.genomes.map((g) => Float32Array.from(g));
      state.evo.generation = d.generation;
      state.evo.mutation = d.mutation;
      Object.assign(state, {
        trackId: d.trackId, seed: d.seed, passed: d.passed, gensHere: d.gensHere, history: d.history, log: d.log, record: d.record,
        bestLap: d.bestLap || Infinity, championGen: d.championGen, champion: d.champion && Float32Array.from(d.champion),
        champions: Object.fromEntries(Object.entries(d.champions || {}).map(([k, g]) => [k, Float32Array.from(g)])),
      });
      return true;
    } catch {
      return false;
    }
  }

  /* ---------- التدريب ---------- */
  function startRound() {
    phase = 'round';
    exam = null;
    $('pass').hidden = true;
    const start = study.shift();
    round = new AM.Round(track, state.evo.genomes, start);
    round.crashes = {};
    banner(start ? 'بيذاكر غلطه: بيبدأ من المكان اللي سقط فيه في الامتحان' : '');
    watch(round.cars[0]);
  }

  function startExam() {
    phase = 'exam';
    exam = new AM.Exam(track, state.champion);
    banner(`نفس العقل من ${AM.EXAM_CARS} أماكن مختلفة، ولازم الخمسة يكمّلوا لفة من غير خبط`);
    watch(exam.cars[0]);
  }

  function watch(car) {
    focus = car;
    picked = null;
    scene.trail = [];
  }

  function banner(text) {
    $('banner').textContent = text;
    $('banner').hidden = !text;
  }

  function finishExam() {
    const gen = state.championGen, no = AM.MAP_ORDER.indexOf(track.id) + 1;
    if (!exam.ok) {
      note(`سقط في الامتحان، ${exam.passed ? `كمّل ${exam.passed} بس من ${AM.EXAM_CARS}` : 'ولا عربية كمّلت'}. هيذاكر الأماكن اللي وقع فيها.`, gen);
      study = exam.mistakes.slice();
      startRound();
      return;
    }
    const took = state.gensHere === 1 ? 'من أول جيل' : state.gensHere === 2 ? 'بعد جيلين' : `بعد ${state.gensHere} ${state.gensHere <= 10 ? 'أجيال' : 'جيل'}`;
    note(`نجح في امتحان «${track.name}» ${took}!`, gen);
    if (no) state.passed[track.id] = state.gensHere;
    if (no) state.champions[track.id] = state.champion;
    const next = nextMap(), all = no && !next;
    phase = 'passed';
    banner('');
    $('pass-title').textContent = all ? 'اتخرّج!' : `نجح في «${track.name}»`;
    $('pass-text').textContent = all ? 'نجح في امتحانات الـ 10 مابات. سابقه إنت بقى، أو سيبه يجرّب حلبات عشوائية عمره ما شافها.'
      : `كمّل لفة من ${AM.EXAM_CARS} أماكن مختلفة من غير ولا خبطة، ${took}.`;
    passTimer = all ? Infinity : 5;
    $('pass').hidden = false;
    showNext();
    renderMaps();
    save();
  }

  const nextMap = () => (track.id === 'random' ? 'random' : AM.MAP_ORDER.find((id) => !state.passed[id]));

  function showNext() {
    const id = nextMap(), name = !id || id === 'random' ? 'حلبة عشوائية' : `الماب ${AM.MAP_ORDER.indexOf(id) + 1}: ${AM.TRACK_DEFS[id].name}`;
    $('next').textContent = passTimer < Infinity ? `${name} (${Math.ceil(passTimer)})` : name;
  }

  function onCrash(car, crashed) {
    if (!crashed) return;
    scene.crash(car);
    if (phase !== 'round') return;
    const c = track.cornerAt(car.idx);
    round.crashes[c] = (round.crashes[c] || 0) + 1;
  }

  function note(text, gen) {
    state.log.unshift({ gen: gen || state.evo.generation, text });
    state.log.length = Math.min(state.log.length, 60);
    renderLog();
  }

  function finishRound() {
    const scores = round.scores(), best = Math.max(...scores), gen = state.evo.generation;
    const lap = Math.min(...round.cars.map((c) => c.bestLap)), finishers = round.cars.filter((c) => c.laps > 0).length;
    state.champion = state.evo.genomes[scores.indexOf(best)];
    state.championGen = gen;
    state.history.push({ gen, best: +best.toFixed(3), mean: +(scores.reduce((a, b) => a + b, 0) / SIZE).toFixed(3), finishers, track: track.id + (track.seed || ''), name: track.name, no: AM.MAP_ORDER.indexOf(track.id) + 1 });
    if (state.history.length > HISTORY) state.history.shift();

    const notes = [];
    if (best >= 1 && state.record < 1) notes.push(`أول عربية تكمّل لفة كاملة على «${track.name}»!`);
    else if (best < 1 && best > state.record + 0.04) notes.push(`وصلوا لـ ${Math.round(best * 100)}% من اللفة.`);
    if (lap < state.bestLap - 0.1) notes.push(`أسرع لفة بقت ${lap.toFixed(1)} ث.`);
    const [corner, count] = Object.entries(round.crashes).sort((a, b) => b[1] - a[1])[0] || [0, 0];
    if (+corner && count >= SIZE * 0.3 && +corner !== state.hotspot) {
      notes.push(`${count} عربية وقعت عند منعطف ${corner}.`);
      state.hotspot = +corner;
    }
    state.record = Math.max(state.record, best);
    state.bestLap = Math.min(state.bestLap, lap);
    if (notes.length) note(notes.join(' '), gen);

    state.gensHere++;
    state.evo.evolve(scores);
    scene.fadeMarks(0.4);
    dirty = true;
    // جاهز للامتحان لما عُشر العربيات على الأقل يكمّلوا لفة، ومفيش حاجة لسه بيذاكرها
    if (!state.passed[track.id] && !state.stay && best >= 1 && finishers >= SIZE / 10) startExam();
    else startRound();
  }
  let dirty = false, savedAt = 0;

  function trainStep() {
    if (phase === 'passed') return;
    const heat = phase === 'exam' ? exam : round;
    heat.step(onCrash);
    if (picked && !picked.alive) picked = null;
    if (picked) focus = picked;
    else {
      // العين على المتصدرة، ومنغيّرش غير لو الفرق واضح عشان اللوحة متتهزش
      for (const c of heat.cars) if (c.alive && (!focus.alive || (phase === 'round' && c.progress > focus.progress + 5))) focus = c;
    }
    if (heat.done) (phase === 'exam' ? finishExam : finishRound)();
  }

  /* ---------- اتفرج عليه: عربية واحدة بس ---------- */
  function startSolo() {
    solo = { car: new AM.Car(track), rest: 0, fails: solo ? solo.fails : 0 };
    solo.car.brain = new AM.Brain(state.champions[track.id] || state.champion);
    watch(solo.car);
  }

  function soloStep() {
    const c = solo.car;
    if (c.alive) {
      c.step(DT, ...c.brain.think(c.sense()));
      c.stallTime = Math.abs(c.speed) < 12 ? c.stallTime + DT : 0;
      const crashed = c.offRoad();
      if (crashed || c.stallTime > 1.6) { c.alive = false; solo.fails++; }
      if (crashed) scene.crash(c);
    } else if ((solo.rest += DT) > 1.4) startSolo(); // خبط أو وقف: يبدأ من خط البداية تاني
  }

  /* ---------- السباق ---------- */
  const keys = { up: false, down: false, left: false, right: false };
  const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };

  function rivalGenome() {
    return state.rival === 'mine' ? state.champion : Float32Array.from(AM.PRETRAINED.find((l) => l.id === state.rival).genome);
  }

  function startRace() {
    const ai = new AM.Car(track, AM.RACE_OFFSET), player = new AM.Car(track, -AM.RACE_OFFSET);
    ai.brain = new AM.Brain(rivalGenome());
    race = { ai, player, tempo: AM.RACE_TEMPO[state.rival] || 1, clock: -3, stuck: 0, aiFinish: 0 };
    focus = ai;
    scene.trail = [];
    scene.fadeMarks(1);
    $('result').hidden = true;
    document.activeElement.blur(); // عشان الأسهم متلعبش في الزراير
  }

  function raceStep() {
    const { ai, player } = race;
    race.clock += DT;
    if (race.over) return;
    if (race.clock < 0) { ai.sense(); return; }
    const [s, p] = ai.brain.think(ai.sense());
    const slowing = ai.laps >= RACE_LAPS;
    ai.step(DT * race.tempo, s, slowing ? Math.min(p, 0) : p);
    ai.bounce();
    race.stuck = ai.speed < 18 && !slowing ? race.stuck + DT : 0;
    if (race.stuck > 1.2) { ai.respawn(); race.stuck = 0; }
    if (slowing && !race.aiFinish) race.aiFinish = race.clock;

    player.step(DT, (keys.right ? 1 : 0) - (keys.left ? 1 : 0), keys.up ? 1 : keys.down ? -1 : 0, true);
    const hit = player.bounce();
    if (hit > 60) scene.shake = Math.min(1, hit / 220);
    for (const c of [ai, player]) if (Math.abs(c.slip) > 25) scene.skid(c);
    if (player.laps >= RACE_LAPS) endRace();
  }

  function endRace() {
    race.over = true;
    const { ai, player } = race, won = !race.aiFinish;
    const gap = won ? `${Math.max(1, Math.round((player.progress - ai.progress) * track.step * AM.METERS))} متر` : `${(race.clock - race.aiFinish).toFixed(1)} ثانية`;
    $('res-title').textContent = won ? 'كسبت!' : 'الـ AI كسب';
    $('res-text').textContent = `${won ? 'سبقته بـ' : 'سبقك بـ'} ${gap}. أسرع لفة ليك ${player.bestLap.toFixed(1)} ث${ai.bestLap < Infinity ? ` وليه ${(ai.bestLap / race.tempo).toFixed(1)} ث` : ''}.`;
    $('result').hidden = false;
    $('again').focus({ preventScroll: true });
  }

  /* ---------- العرض ---------- */
  function think(now) {
    const car = focus, brain = car.brain, out = brain.think(car.sense()), raw = brain.explain(car.inputs, usual);
    if (!effect || effect.car !== car) effect = { car, steer: raw.steer, pedal: raw.pedal };
    else for (const k of ['steer', 'pedal']) for (let i = 0; i < raw[k].length; i++) effect[k][i] += (raw[k][i] - effect[k][i]) * 0.3;
    net.draw(brain, car.inputs, state.paused && state.mode === 'train' ? 0 : now / 1000);
    effects.draw(car, effect, out);
    if (now - spoke > 220) {
      spoke = now;
      const d = AM.describe(car, effect, out);
      $('say').textContent = d.say;
      $('why').textContent = d.why;
    }
  }

  const setText = (id, v) => { const el = $(id); if (el.textContent !== String(v)) el.textContent = v; };

  function hud() {
    if (state.mode === 'train') {
      const gen = state.evo.generation;
      if (phase === 'round') {
        setText('h-title', `الجيل ${gen}`);
        setText('h-mid', `عايش ${round.alive} من ${SIZE}`);
        setText('who', `${picked ? 'العربية اللي اخترتها' : 'المتصدرة دلوقتي'}، رقم ${round.cars.indexOf(focus) + 1} من الجيل ${gen}. دوس على أي عربية تشوف دماغها.`);
      } else {
        setText('h-title', 'امتحان');
        setText('h-mid', `كمّل ${exam.passed} من ${AM.EXAM_CARS}${exam.failed ? `، ووقع ${exam.failed}` : ''}`);
        setText('who', `أحسن عقل في الجيل ${state.championGen}، والخمس عربيات بيسوقهم نفس العقل.`);
      }
      setText('h-lap', state.bestLap < Infinity ? `أسرع لفة ${state.bestLap.toFixed(1)} ث` : 'لسه مفيش لفة كاملة');
      return;
    }
    if (state.mode === 'watch') {
      const c = solo.car, n = solo.fails; // خبط أو وقف مكانه
      setText('h-title', `لفة ${c.laps + 1}`);
      setText('h-mid', `${Math.round(Math.abs(AM.kmh(c.speed)))} كم/س`);
      setText('h-lap', `${c.bestLap < Infinity ? `أسرع لفة ${c.bestLap.toFixed(1)} ث` : 'لسه في أول لفة'}${n ? `، ${n === 1 ? 'وقع مرة' : n === 2 ? 'وقع مرتين' : `وقع ${n} ${n < 11 ? 'مرات' : 'مرة'}`}` : ''}`);
      setText('who', state.champions[track.id] ? 'العقل اللي نجح في الماب دي، سايق لوحده.' : `أحسن عقل في الجيل ${state.championGen}${state.passed[track.id] ? '' : '، ولسه منجحش في امتحان الماب دي'}، سايق لوحده.`);
      return;
    }
    const { ai, player, clock } = race;
    setText('r-pos', player.progress >= ai.progress ? 'الأول' : 'التاني');
    setText('r-lap', Math.min(RACE_LAPS, player.laps + 1));
    if (!race.over) setText('r-time', Math.max(0, clock).toFixed(1));
    setText('r-speed', Math.round(Math.abs(AM.kmh(player.speed))));
    setText('count', clock < 0 ? Math.ceil(-clock) : clock < 0.8 ? 'انطلق' : '');
    const level = AM.PRETRAINED.find((l) => l.id === state.rival);
    setText('who', level ? `خصمك «${level.name}»، متدرب ${level.generation} جيل${race.tempo < 1 ? `، وبيسوق بـ ${Math.round(race.tempo * 100)}% من سرعته` : ' وبيسوق بكل سرعته'}.` : `خصمك هو بطل الجيل ${state.championGen} اللي إنت دربته.`);
  }

  function renderLog() {
    $('log').innerHTML = state.log.map((e) => `<li><b>الجيل ${e.gen}</b><span>${e.text}</span></li>`).join('');
  }

  function renderHistory() {
    $('modes').querySelector('[data-mode="watch"]').disabled = !state.champion; // محتاج جيل واحد على الأقل
    chart.update(state.history);
    $('gens').tBodies[0].innerHTML = state.history.slice(-60).reverse()
      .map((d) => `<tr><td>${d.gen}</td><td>${d.best.toFixed(2)}</td><td>${d.mean.toFixed(2)}</td><td>${d.finishers}</td></tr>`).join('');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    const step = { race: raceStep, watch: soloStep, train: trainStep }[state.mode], began = performance.now(), budget = Math.max(14, Math.min(120, dt * 500));
    if (state.mode !== 'race' && state.paused) acc = 0;
    else if (state.mode === 'train' && state.speed === 'max') {
      const end = began + budget;
      while (performance.now() < end && phase !== 'passed') for (let k = 0; k < 5; k++) step();
    } else {
      acc += dt * (state.mode === 'race' ? state.pace : +state.speed || 1);
      const end = began + budget;
      while (acc >= DT) {
        acc -= DT;
        step();
        scene.pushTrail(focus);
        if (performance.now() > end) acc = 0; // جهاز بطيء: نمشي أبطأ بدل ما نهنّج
      }
    }
    if (state.mode === 'train' && phase === 'passed' && !state.paused && !$('help').open) {
      passTimer -= dt;
      showNext();
      if (passTimer <= 0) goNext();
    }
    for (let i = 0; i < usual.length; i++) usual[i] += (focus.inputs[i] - usual[i]) * 0.01;
    if (dirty) {
      dirty = false;
      renderHistory();
      renderRivals();
      if (now - savedAt > 2000) { savedAt = now; save(); }
    }
    think(now);
    hud();
    if (scene.world) scene.world.busy = performance.now() - began;
    scene.draw({
      crowd: state.mode !== 'train' ? [] : exam ? exam.cars : round.cars, team: Boolean(exam) && state.mode === 'train', mix: Math.min(1, acc / DT), focus, player: race && race.player, effect,
      showRays: $('t-rays').checked, showTrail: $('t-trail').checked && state.speed !== 'max',
    });
  }

  /* ---------- التحكم ---------- */
  function press(group, match) {
    for (const b of group.querySelectorAll('button')) b.setAttribute('aria-pressed', String(match(b)));
  }

  const shapes = {};
  function thumb(id) {
    const { pts } = (shapes[id] = shapes[id] || new AM.Track(AM.TRACK_DEFS[id], id));
    return `<svg viewBox="0 0 1200 720" aria-hidden="true"><path d="M${pts.filter((_, i) => i % 5 === 0).map((p) => `${p.x | 0} ${p.y | 0}`).join('L')}Z"/></svg>`;
  }

  function renderMaps() {
    const tile = (id, art, name, info, cls) => `<button data-track="${id}" class="${cls}" aria-pressed="${id === state.trackId}">${art}<span>${name}</span><small>${info}</small></button>`;
    $('maps').innerHTML = AM.MAP_ORDER.map((id, i) => {
      const g = state.passed[id], info = g ? `✓ ${g === 1 ? 'من أول جيل' : g === 2 ? 'في جيلين' : `في ${g} ${g <= 10 ? 'أجيال' : 'جيل'}`}` : id === state.trackId ? 'بيتعلمها' : 'لسه';
      return tile(id, thumb(id), `${i + 1}. ${AM.TRACK_DEFS[id].name}`, info, g ? 'done' : '');
    }).join('') + tile('random', '<span class="dice">؟</span>', 'عشوائية', 'كل دوسة حلبة', '');
    $('score').textContent = Object.keys(state.passed).length;
    const strip = $('maps').getBoundingClientRect(), now = $('maps').querySelector('[aria-pressed="true"]').getBoundingClientRect();
    $('maps').scrollLeft += now.left + now.width / 2 - strip.left - strip.width / 2;
  }

  function renderRivals() {
    const list = AM.PRETRAINED.map((l) => [l.id, l.name]).concat([['mine', state.champion ? `اللي دربته (الجيل ${state.championGen})` : 'اللي دربته']]);
    $('rivals').innerHTML = list.map(([id, name]) => `<button data-rival="${id}" aria-pressed="${id === state.rival}"${id === 'mine' && !state.champion ? ' disabled' : ''}>${name}</button>`).join('');
  }

  // moved: التدريب نفسه اتنقل، مش بنتفرج أو بنتسابق في ماب تانية بس
  function setTrack(id, fresh, moved = track && fresh) {
    if (id === 'random' && fresh) state.seed = 1 + Math.floor(Math.random() * 1e6);
    state.trackId = id;
    study = [];
    track = AM.loadTrack(id, state.seed);
    if (moved) {
      Object.assign(state, { record: 0, bestLap: Infinity, hotspot: 0, gensHere: 0, stay: false });
      note(`اتنقلوا لماب «${track.name}» بنفس العقول.`);
    }
    scene.setTrack(track);
    renderMaps();
    startRound();
    solo = null;
    if (state.mode === 'race') startRace();
    if (state.mode === 'watch') startSolo();
  }

  const goNext = () => setTrack(nextMap() || 'random', true);

  function setMode(mode) {
    const back = home; // الماب اللي التدريب واقف عندها
    home = mode === 'train' ? null : home || track.id;
    state.mode = mode;
    document.body.dataset.mode = mode;
    press($('modes'), (b) => b.dataset.mode === mode);
    effect = null;
    acc = 0;
    scene.fadeMarks(1);
    race = solo = null;
    $('t-rays').checked = mode !== 'race';
    view(mode === 'train' ? 'angle' : 'chase');
    if (mode === 'watch' && state.speed === 'max') setSpeed(1); // عشان يلحق يتشاف
    if (mode !== 'train') banner('');
    if (mode === 'race') startRace();
    else if (mode === 'watch') startSolo();
    else if (phase === 'passed') { passTimer = nextMap() ? 5 : Infinity; watch((exam || round).cars[0]); } // نكمّل من كارت النجاح
    else if (state.passed[back] && !state.stay && nextMap()) goNext();
    else if (back && back !== track.id) setTrack(back, false);
    else startRound();
  }

  function view(name) {
    scene.setView(name);
    press($('views'), (b) => b.dataset.view === name);
  }

  const on = (id, type, fn) => $(id).addEventListener(type, fn);
  const pick = (fn) => (e) => { const b = e.target.closest('button'); if (b && !b.disabled) fn(b); };
  const setSpeed = (v) => { state.speed = v; press($('speeds'), (x) => x.dataset.speed === String(v)); };
  on('modes', 'click', pick((b) => setMode(b.dataset.mode)));
  on('solo', 'click', () => setMode('watch'));
  on('maps', 'click', pick((b) => { if (b.dataset.track !== state.trackId || b.dataset.track === 'random') setTrack(b.dataset.track, true, state.mode === 'train'); }));
  on('speeds', 'click', pick((b) => setSpeed(b.dataset.speed === 'max' ? 'max' : +b.dataset.speed)));
  on('paces', 'click', pick((b) => { state.pace = +b.dataset.pace; press($('paces'), (x) => x === b); }));
  on('views', 'click', pick((b) => view(b.dataset.view)));
  on('next', 'click', goNext);
  on('stay', 'click', () => { state.stay = true; startRound(); });
  on('rivals', 'click', pick((b) => { state.rival = b.dataset.rival; renderRivals(); startRace(); }));
  on('again', 'click', startRace);
  on('help-open', 'click', () => $('help').showModal());
  const togglePause = () => { state.paused = !state.paused; $('pause').textContent = state.paused ? 'كمّل' : 'وقّف'; };
  on('pause', 'click', togglePause);
  const showMutation = () => { $('mut-v').textContent = `${Math.round(state.evo.mutation * 100)}%`; };
  on('mutation', 'input', (e) => { state.evo.mutation = +e.target.value; showMutation(); });
  on('reset', 'click', () => {
    const { mutation } = state.evo;
    state.evo = new AM.Evolution(SIZE);
    state.evo.mutation = mutation;
    Object.assign(state, { history: [], log: [], champion: null, championGen: 0, record: 0, bestLap: Infinity, hotspot: 0, passed: {}, champions: {}, gensHere: 0, stay: false });
    study = [];
    if (state.rival === 'mine') state.rival = 'easy';
    scene.fadeMarks(1);
    note(`${SIZE} عقل بأرقام عشوائية، ولا واحد فيهم ساق قبل كده.`);
    startRound();
    renderMaps();
    dirty = true;
    savedAt = -1e9;
  });
  on('scene', 'click', (e) => {
    if (state.mode !== 'train' || (scene.world && scene.world.moved)) return;
    const p = scene.toWorld(e.clientX, e.clientY);
    const near = (exam || round).cars.filter((c) => c.alive).map((c) => [Math.hypot(c.x - p.x, c.y - p.y), c]).sort((a, b) => a[0] - b[0])[0];
    picked = near && near[0] < 45 ? near[1] : null;
    if (picked) focus = picked;
  });

  addEventListener('keydown', (e) => {
    if ($('help').open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (state.mode === 'race') {
      if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
      if (e.code === 'KeyR' && race.clock > 0 && !race.over) race.player.respawn();
    } else if (e.code === 'Space' && e.target === document.body) { togglePause(); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
  addEventListener('blur', () => Object.keys(keys).forEach((k) => (keys[k] = false)));
  for (const b of document.querySelectorAll('.pads button')) {
    b.addEventListener('pointerdown', (e) => { keys[b.dataset.key] = true; e.preventDefault(); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => { keys[b.dataset.key] = false; });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  addEventListener('pagehide', save);

  /* ---------- البداية ---------- */
  const resumed = restore();
  setTrack(state.trackId, false);
  if (!resumed) note(`${SIZE} عقل بأرقام عشوائية، ولا واحد فيهم ساق قبل كده.`);
  $('mutation').value = state.evo.mutation;
  showMutation();
  renderLog();
  renderHistory();
  renderRivals();
  if (document.fonts) document.fonts.load('700 14px Alexandria', '1').then(() => scene.repaint());
  requestAnimationFrame(frame);
  AM.debug = { state, scene, get race() { return race; }, get solo() { return solo; }, get round() { return round; }, get focus() { return focus; }, get exam() { return exam; }, get phase() { return phase; }, keys };
})(globalThis);
