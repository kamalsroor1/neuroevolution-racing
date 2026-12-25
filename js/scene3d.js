// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// لعبة السباق 3D. نفس واجهة Scene بتاعة الـ 2D بالظبط، فاللعبة تشتغل على أي واحد فيهم.
(function (root) {
  const AM = root.AM, T = root.THREE, { G3 } = AM;
  if (!T) return;
  const { W, H } = AM.WORLD, S = AM.METERS, { box, cyl } = G3, TAU = Math.PI * 2, CAR = 1.16;
  const X = (x) => (x - W / 2) * S, Z = (y) => (y - H / 2) * S;
  const MOOD = { desert: 'day', nile: 'day', beach: 'day', oasis: 'day', track: 'day', night: 'night', temple: 'sunset', bazaar: 'sunset', port: 'street', mountain: 'snow' };
  const from = (list, rng) => list[Math.floor(rng() * list.length)];

  /* ---------- الديكور: كل نوع بيضيف شكله على نفس الـ batch ---------- */
  const BUILD = {
    pyramid(b, x, z, r) {
      const n = 14, h = r * 1.25;
      for (let i = 0; i < n; i++) { const w = 2 * r * (1 - i / n); b.add(box(w, h / n, w, 0, (h / n) * (i + 0.5), 0), i % 2 ? '#d9b069' : '#e5c181', x, 0, z); }
    },
    palm: (b, x, z, r, turn, rng) => G3.palm(b, x, z, 3.6 + r * 1.1, rng),
    tree: (b, x, z, r, turn, rng) => G3.tree(b, x, z, r * 0.9, rng),
    umbrella(b, x, z, r, turn, rng) {
      const c = from(['#e2574c', '#2f8fc4', '#f0a63a', '#3aa389'], rng);
      b.add(cyl(0.05, 0.05, 2.3, 6, 1.15), '#f3efe6', x, 0, z);
      for (let i = 0; i < 8; i++) b.add(new T.ConeGeometry(r, 0.75, 1, 1, true, (i / 8) * TAU, TAU / 8).translate(0, 2.4, 0), i % 2 ? '#fffaf0' : c, x, 0, z, turn);
      b.add(box(1.7, 0.12, 0.65, 0.4, 0.2, r * 0.75), c, x, 0, z, turn);
    },
    building(b, x, z, r, turn, rng, glow) {
      const w = r * (1.1 + rng() * 0.3), d = r * (1.1 + rng() * 0.3), h = 3.2 + rng() * 4.6;
      b.add(box(w, h, d, 0, h / 2, 0), from(['#545f80', '#606b8c', '#4a5372', '#6a6580'], rng), x, 0, z);
      b.add(box(w + 0.25, 0.25, d + 0.25, 0, h, 0), '#7580a3', x, 0, z);
      b.add(box(w * 0.25, 0.7, d * 0.25, w * 0.2, h + 0.4, -d * 0.15), '#3d4560', x, 0, z);
      for (let y = 1.1; y < h - 0.7; y += 1.35) for (const side of [0, 1, 2, 3]) {
        const span = side % 2 ? d : w, off = (side % 2 ? w : d) / 2 + 0.03;
        for (let k = -span / 2 + 0.7; k < span / 2 - 0.3; k += 1.15) (rng() < 0.5 ? glow : b).add(box(0.55, 0.7, 0.04, k, y, off), rng() < 0.6 ? '#ffd98a' : '#6f7da6', x, 0, z, (side * Math.PI) / 2);
      }
    },
    temple(b, x, z, r) {
      const w = r * 1.7, d = r * 1.1;
      b.add(box(w, 0.5, d, 0, 0.25, 0), '#d8b57c', x, 0, z);
      for (let i = 0; i < 6; i++) for (const side of [-1, 1]) {
        const cx = x - w / 2 + (w * (i + 0.5)) / 6, cz = z + side * d * 0.36;
        b.add(cyl(r * 0.075, r * 0.09, 4.2, 12, 2.6), '#edd4a4', cx, 0, cz);
        b.add(cyl(r * 0.13, r * 0.075, 0.55, 12, 4.9), '#f5e2b9', cx, 0, cz);
      }
      for (const side of [-1, 1]) b.add(box(w, 0.7, r * 0.24, 0, 5.5, side * d * 0.36), '#e2c088', x, 0, z);
      b.add(box(w * 0.55, 3.2, d * 0.34, 0, 2.1, 0), '#cfa768', x, 0, z);
    },
    pond(b, x, z, r, turn, rng, glow, water) {
      const disc = (k, y) => new T.CircleGeometry(r * k, 36).rotateX(-Math.PI / 2).scale(1, 1, 0.74).translate(0, y, 0);
      b.add(disc(1, 0.03), '#8fae5a', x, 0, z).add(disc(0.9, 0.05), '#f1e9d2', x, 0, z);
      water.add(disc(0.82, 0.08), '#37a7b5', x, 0, z);
      for (let i = 0; i < 26; i++) { const a = rng() * TAU; b.add(new T.ConeGeometry(0.09, 0.9 + rng() * 0.7, 4).translate(0, 0.5, 0), '#5f8f3e', x + Math.cos(a) * r * 0.94, 0, z + Math.sin(a) * r * 0.7); }
    },
    containers(b, x, z, r, turn, rng) {
      const l = r * 1.6, colors = ['#cf5a40', '#e0ab3f', '#3f8f80', '#4d7fbd', '#e9edf0'];
      for (let j = 0; j < 3; j++) for (let k = 0; k <= Math.floor(rng() * 3); k++) b.add(box(l, 1.25, r * 0.36, 0, 0.63 + k * 1.28, (j - 1) * r * 0.42), from(colors, rng), x, 0, z);
    },
    rock(b, x, z, r, turn, rng) {
      const g = new T.IcosahedronGeometry(r, 1).toNonIndexed(), p = g.attributes.position, seen = {};
      for (let i = 0; i < p.count; i++) {
        const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join(), k = (seen[key] = seen[key] || 0.78 + rng() * 0.42);
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.95, p.getZ(i) * k);
      }
      g.computeVertexNormals();
      b.add(g, from(['#a08a7d', '#94806f', '#ab978a'], rng), x, r * 0.15, z);
      const cap = g.clone(), c = cap.attributes.position;
      for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 0.74, c.getY(i) * 0.74, c.getZ(i) * 0.74);
      b.add(cap, '#fbfdff', x, r * 0.52, z);
    },
    awning(b, x, z, r, turn, rng) {
      const w = r * 1.5, d = r * 1.1, c = from(['#b8322c', '#1f7a6d', '#d99a26', '#3b5ea8'], rng);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(cyl(0.05, 0.05, 2, 5, 1), '#7b5a3a', x + sx * w * 0.46, 0, z + sz * d * 0.46);
      for (let i = 0; i < 8; i++) b.add(box(w / 8 + 0.01, 0.09, d, -w / 2 + ((i + 0.5) * w) / 8, 0, 0).rotateX(0.16).translate(0, 2.1, 0), i % 2 ? '#fbf1df' : c, x, 0, z);
      b.add(box(w * 0.8, 0.8, d * 0.5, 0, 0.4, 0), '#a9793f', x, 0, z);
      for (let i = 0; i < 7; i++) b.add(new T.IcosahedronGeometry(0.17, 0), from(['#e2574c', '#f0a63a', '#5da250', '#8d4a9e'], rng), x + (rng() - 0.5) * w * 0.7, 0.92, z + (rng() - 0.5) * d * 0.4);
    },
    dome(b, x, z, r) {
      b.add(box(r * 1.5, r * 0.8, r * 1.5, 0, r * 0.4, 0), '#e6c9a0', x, 0, z);
      b.add(cyl(r * 0.58, r * 0.62, r * 0.25, 20, r * 0.92), '#d8b685', x, 0, z);
      b.add(new T.SphereGeometry(r * 0.56, 24, 12, 0, TAU, 0, Math.PI / 2).translate(0, r * 1.03, 0), '#d9a441', x, 0, z);
      const mx = x + r * 0.62, mz = z + r * 0.62;
      b.add(cyl(r * 0.1, r * 0.13, r * 1.7, 10, r * 0.85), '#efd9b4', mx, 0, mz).add(cyl(r * 0.17, r * 0.17, r * 0.1, 10, r * 1.45), '#d8b685', mx, 0, mz).add(new T.ConeGeometry(r * 0.12, r * 0.35, 10).translate(0, r * 1.87, 0), '#d9a441', mx, 0, mz);
    },
    stand(b, x, z, r, turn, rng) {
      const w = r * 1.7, shirts = ['#dc2626', '#1f6fd6', '#f0b429', '#ffffff', '#2f8f6b', '#33383f'];
      for (let j = 0; j < 5; j++) {
        b.add(box(w, 0.55 * (j + 1), 1, 0, 0.275 * (j + 1), 2 - j), j % 2 ? '#dde2e8' : '#cbd2da', x, 0, z);
        for (let k = -w / 2 + 0.5; k < w / 2 - 0.3; k += 0.62) if (rng() < 0.8) b.add(box(0.32, 0.6, 0.3, k, 0.55 * (j + 1) + 0.3, 2 - j), from(shirts, rng), x, 0, z).add(new T.IcosahedronGeometry(0.15, 0).translate(k, 0.55 * (j + 1) + 0.74, 2 - j), '#d9a27c', x, 0, z);
      }
      b.add(box(w + 0.6, 0.16, 5.4, 0, 5, 0), '#c0392b', x, 0, z);
      for (const k of [-1, 1]) b.add(cyl(0.1, 0.1, 5, 6, 2.5), '#8b949e', x + k * w * 0.48, 0, z - 2.3);
    },
  };

  function ship(b, x, z, len) {
    const w = len * 0.2, s = new T.Shape();
    s.moveTo(-len / 2, -w / 2); s.lineTo(len * 0.32, -w / 2); s.quadraticCurveTo(len * 0.47, -w * 0.3, len / 2, 0);
    s.quadraticCurveTo(len * 0.47, w * 0.3, len * 0.32, w / 2); s.lineTo(-len / 2, w / 2);
    b.add(new T.ExtrudeGeometry(s, { depth: 1.8, bevelEnabled: false }).rotateX(-Math.PI / 2), '#27405c', x, 0, z);
    const colors = ['#d8573c', '#e8b23f', '#3a8f7c', '#4a7fc0', '#eef1f4'];
    for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) for (let k = 0; k <= (i * 5 + j * 3) % 3; k++) b.add(box(len * 0.062, 1, w * 0.26, -len * 0.27 + i * len * 0.068, 2.3 + k, (j - 1) * w * 0.29), colors[(i * 3 + j * 2 + k) % 5], x, 0, z);
    b.add(box(len * 0.08, 4.4, w * 0.8, -len * 0.41, 3.9, 0), '#f7f9fb', x, 0, z).add(box(len * 0.05, 1.2, w * 0.3, -len * 0.46, 6.4, 0), '#c0392b', x, 0, z);
  }

  function felucca(b, glow, x, z, turn) {
    const hull = (k) => { const h = new T.Shape(); h.moveTo(-2.6 * k, -0.6 * k); h.quadraticCurveTo(1.2 * k, -1.1 * k, 3 * k, 0); h.quadraticCurveTo(1.2 * k, 1.1 * k, -2.6 * k, 0.6 * k); return h; };
    b.add(new T.ExtrudeGeometry(hull(1), { depth: 0.7, bevelEnabled: false }).rotateX(-Math.PI / 2), '#7b4b25', x, 0, z, turn);
    b.add(new T.ShapeGeometry(hull(0.86)).rotateX(-Math.PI / 2).translate(0, 0.72, 0), '#c79a62', x, 0, z, turn);
    b.add(cyl(0.05, 0.07, 4.6, 6, 2.6), '#d9c39a', x, 0, z, turn);
    const s = new T.Shape();
    s.moveTo(-1.6, 0.9); s.lineTo(1.9, 1.2); s.quadraticCurveTo(1, 3.4, 0.3, 5.6); s.lineTo(-1.6, 0.9);
    const sail = new T.ShapeGeometry(s);
    glow.add(sail, '#fffdf4', x, 0, z, turn).add(sail.clone().rotateY(Math.PI).scale(-1, 1, 1), '#fffdf4', x, 0, z, turn);
  }

  // سور واطي على حافة الطريق، أحمر وأبيض في اللفات
  function barriers(track, b) {
    const d = track.half + 13, n = track.n, hot = new Set();
    for (const c of track.corners) for (let i = c.from - 3; i <= c.to + 3; i++) hot.add((i + n) % n);
    for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
      const p = track.pts[i], q = track.pts[(i + 1) % n];
      const at = (k) => [k.x - Math.sin(k.angle) * d * side, k.y + Math.cos(k.angle) * d * side], [x1, y1] = at(p), [x2, y2] = at(q);
      if (track.edge(x1, y1) > -11.5 || track.edge(x2, y2) > -11.5) continue;
      const len = Math.hypot(x2 - x1, y2 - y1) * S;
      if (len < 0.05) continue;
      const color = hot.has(i) ? ((i >> 1) % 2 ? '#d3352f' : '#fafafa') : (i >> 2) % 2 ? '#c9ced5' : '#b7bdc6';
      b.add(box(len + 0.04, 0.62, 0.26, 0, 0.31, 0), color, X((x1 + x2) / 2), 0, Z((y1 + y2) / 2), -Math.atan2(y2 - y1, x2 - x1));
    }
  }

  function gantry(track, b) {
    const p = track.pts[0], turn = -p.angle, half = (track.half + 17) * S, x = X(p.x + Math.cos(p.angle) * 24), z = Z(p.y + Math.sin(p.angle) * 24);
    for (const k of [-1, 1]) b.add(box(0.3, 5.2, 0.3, 0, 2.6, half * k), '#2a2d33', x, 0, z, turn);
    b.add(box(0.35, 1.5, half * 2 + 0.3, 0, 5.3, 0), '#16181d', x, 0, z, turn);
    const cells = 24, size = (half * 2) / cells;
    for (let i = 0; i < cells; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) b.add(box(0.4, size, size, 0, 4.98 + j * size, -half + (i + 0.5) * size), '#ffffff', x, 0, z, turn);
  }

  const VIEWS = {
    angle: { azimuth: 0, polar: 0.8, distance: 174 },
    top: { azimuth: 0, polar: 0.05, distance: 172 },
    chase: { polar: 1.3, distance: 13.5 },
  };

  class Scene3D {
    constructor(canvas) {
      this.canvas = canvas;
      const world = (this.world = new G3.World(canvas)), { scene } = world;
      world.sun.shadow.mapSize.set(4096, 4096);
      world.zoomMin = 10;
      world.zoomMax = 230;
      this.ai = G3.heroCar(AM.COLORS.ai);
      this.player = G3.heroCar(AM.COLORS.player);
      this.ai.scale.setScalar(CAR);
      this.player.scale.setScalar(CAR);
      const many = (geometry, material, shadow) => {
        const m = new T.InstancedMesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1, ...material }), 80);
        m.count = 0; m.frustumCulled = false; m.castShadow = shadow;
        scene.add(m);
        return m;
      };
      this.crowd = many(G3.carGeometry(), { stencilWrite: true, stencilRef: 1, stencilFunc: T.NotEqualStencilFunc }, true);
      this.crowd.renderOrder = 1; // بعد الصفرا، عشان متتغطاش في الزحمة
      this.dead = G3.ghosts(scene, 80, 0.25);
      this.rays = new G3.Ribbons(12, 0.7);
      this.path = new G3.Ribbons(430, 0.06);
      this.marks = document.createElement('canvas');
      this.marks.width = W;
      this.marks.height = H;
      this.decal = G3.groundFrom(this.marks, W * S, H * S, 0.03);
      Object.assign(this.decal.material, { transparent: true, depthWrite: false });
      this.dots = new T.InstancedMesh(new T.SphereGeometry(0.42, 10, 8), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 8);
      this.dots.frustumCulled = false;
      // كشافات العربيتين في المابات الليلي
      this.beams = [this.ai, this.player].map((car) => {
        const l = new T.SpotLight('#fff1c9', 0, 42, 0.42, 0.6, 1.1);
        l.position.set(1.8, 0.9, 0);
        l.target.position.set(14, 0, 0);
        car.add(l, l.target);
        return l;
      });
      scene.add(this.ai, this.player, this.rays.mesh, this.path.mesh, this.decal, this.dots);
      this.trail = [];
      this.shake = 0;
      this.tint = { plus: new T.Color(AM.COLORS.plusLit), minus: new T.Color(AM.COLORS.minusLit), white: new T.Color('#ffffff'), ai: new T.Color(AM.COLORS.ai), body: new T.Color('#eef1f5') };
      this.setView('angle');
    }

    setView(name) {
      this.viewName = name;
      Object.assign(this.world.goal, VIEWS[name]);
      this.world.moved = false;
      // شاشة طولية: نبعد شوية عشان الحلبة كلها تبان
      if (name !== 'chase') this.world.goal.distance *= Math.max(1, 1.62 / this.world.camera.aspect);
    }

    setTrack(track) {
      this.track = track;
      const { world } = this, { stage } = world, th = AM.THEMES[track.theme], mood = MOOD[track.theme];
      world.clearStage();
      world.setMood(mood, 100, 0.3);
      const far = new T.Mesh(new T.CircleGeometry(560, 48).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: th.ground, roughness: 1, envMapIntensity: 0.35 }));
      far.position.y = -0.12;
      far.receiveShadow = true;
      stage.add(far);
      this.ground = G3.groundFrom(AM.paintTrack(track, 3, false), W * S, H * S);
      stage.add(this.ground);
      const b = new G3.Batch(), glow = new G3.Batch(), water = new G3.Batch();
      for (const p of AM.trackProps(track)) BUILD[p.kind](b, X(p.x), Z(p.y), p.r * S, p.turn, AM.makeRng(p.seed), glow, water);
      if (track.theme === 'port') { ship(b, X(560), Z(199), 230 * S); ship(b, X(420), Z(386), 200 * S); }
      if (track.theme === 'nile') for (const [x, y, a] of [[232, 296, 0.15], [505, 300, -0.1], [772, 470, -1.1]]) felucca(b, glow, X(x), Z(y), a);
      if (track.theme === 'beach') water.add(new T.PlaneGeometry(900, 260).rotateX(-Math.PI / 2).translate(0, 0.02, -H * S / 2 - 136), '#2fa3bd');
      if (track.theme === 'night') for (let i = 0; i < track.n; i += 17) {
        const p = track.pts[i], side = (i / 17) % 2 ? 1 : -1, d = track.half + 20, x = X(p.x - Math.sin(p.angle) * d * side), z = Z(p.y + Math.cos(p.angle) * d * side);
        b.add(cyl(0.07, 0.1, 4.6, 6, 2.3), '#59627a', x, 0, z);
        glow.add(new T.SphereGeometry(0.34, 10, 8).translate(0, 4.7, 0), '#ffe9b5', x, 0, z);
      }
      barriers(track, b);
      gantry(track, b);
      stage.add(b.mesh());
      if (glow.pos.length) stage.add(new T.Mesh(glow.geometry(), new T.MeshBasicMaterial({ vertexColors: true })));
      if (water.pos.length) { const m = water.mesh(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.15 })); m.castShadow = false; stage.add(m); }
      this.beams.forEach((l) => { l.intensity = mood === 'night' ? 220 : 0; });
      this.trail = [];
      this.fadeMarks(1);
    }

    repaint() { if (this.track) this.setTrack(this.track); }

    touchMarks() { this.marksDirty = true; }
    crash(car) { AM.Scene.prototype.crash.call(this, car); this.touchMarks(); }
    skid(car) { AM.Scene.prototype.skid.call(this, car); this.touchMarks(); }
    fadeMarks(k) { AM.Scene.prototype.fadeMarks.call(this, k); this.touchMarks(); }
    pushTrail(car) { AM.Scene.prototype.pushTrail.call(this, car); }

    toWorld(clientX, clientY) {
      const p = this.world.ground(clientX, clientY);
      return p ? { x: p.x / S + W / 2, y: p.y / S + H / 2 } : { x: -999, y: -999 };
    }

    draw(view) {
      const { world, tint } = this, m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), size = new T.Vector3(CAR, CAR, CAR), at = new T.Vector3();
      const pose = (c) => {
        const k = c.alive ? view.mix : 1;
        c.dx = c.ox + (c.x - c.ox) * k; c.dy = c.oy + (c.y - c.oy) * k; c.da = c.oa + (c.angle - c.oa) * k;
        return { x: X(c.dx), z: Z(c.dy), angle: c.da, wheel: c.steer * 0.45, spin: (c.time * c.speed * S) / 0.33, braking: c.pedal < -0.1 };
      };
      let live = 0, gone = 0;
      for (const c of view.crowd) {
        if (c === view.focus) continue;
        const p = pose(c);
        if (c.alive && view.focus && Math.hypot(c.x - view.focus.x, c.y - view.focus.y) < 7) continue; // فوق الصفرا بالظبط
        m.compose(at.set(p.x, 0, p.z), q.setFromAxisAngle(up, -p.angle), size);
        if (c.alive || c.passed) { this.crowd.setColorAt(live, view.team ? tint.ai : tint.body); this.crowd.setMatrixAt(live++, m); } else this.dead.setMatrixAt(gone++, m);
      }
      this.crowd.count = live;
      this.dead.count = gone;
      this.crowd.instanceMatrix.needsUpdate = this.dead.instanceMatrix.needsUpdate = true;
      if (this.crowd.instanceColor) this.crowd.instanceColor.needsUpdate = true;
      for (const [group, c] of [[this.ai, view.focus], [this.player, view.player]]) {
        group.visible = Boolean(c);
        if (c) G3.poseCar(group, pose(c));
      }

      const f = view.focus;
      let dots = 0;
      this.rays.clear();
      if (f && view.showRays) {
        let top = 0.12;
        const dot = this.viewName === 'chase' ? 0.35 : 1;
        if (view.effect) for (let i = 0; i < f.rays.length; i++) top = Math.max(top, Math.abs(view.effect.steer[i]));
        for (let i = 0; i < f.rays.length; i++) {
          const a = f.da + AM.SENSORS[i].angle, d = f.rays[i] * S, x = X(f.dx) + Math.cos(a) * d, z = Z(f.dy) + Math.sin(a) * d;
          const v = view.effect ? view.effect.steer[i] / top : 0, k = Math.abs(v), w = this.viewName === 'chase' ? 0.35 : 1;
          this.rays.line(X(f.dx), Z(f.dy), x, z, (0.22 + k * 0.6) * w, k < 0.12 ? tint.white : v > 0 ? tint.plus : tint.minus, 0.5 + k * 0.45);
          if (f.rays[i] < AM.SENSOR_RANGE) this.dots.setMatrixAt(dots++, m.makeScale(dot, dot, dot).setPosition(x, 0.7, z));
        }
      }
      this.rays.flush();
      this.dots.count = dots;
      this.dots.instanceMatrix.needsUpdate = true;
      this.path.clear();
      if (view.showTrail) for (let i = 1; i < this.trail.length; i++) {
        const a = this.trail[i - 1], c = this.trail[i];
        this.path.line(X(a.x), Z(a.y), X(c.x), Z(c.y), this.viewName === 'chase' ? 0.2 : 0.5, c.pedal > 0.1 ? tint.plus : c.pedal < -0.1 ? tint.minus : tint.white, 0.85 * (i / this.trail.length));
      }
      this.path.flush();
      if (this.marksDirty) { this.decal.material.map.needsUpdate = true; this.marksDirty = false; }

      const star = view.player || f, { goal } = world, chase = this.viewName === 'chase' && star;
      if (chase) {
        goal.target.set(X(star.dx) + Math.cos(star.da) * 5, 1.4, Z(star.dy) + Math.sin(star.da) * 5);
        if (!world.moved) goal.azimuth = -star.da - Math.PI / 2;
      } else goal.target.set(0, 0, this.viewName === 'top' ? 0 : 7);
      this.shake *= 0.86;
      if (this.shake > 0.02) goal.target.x += (Math.random() - 0.5) * this.shake * 3;
      const near = chase ? 45 : 100;
      if (near !== this.area) {
        this.area = near;
        const s = world.sun.shadow.camera;
        s.left = s.bottom = -near; s.right = s.top = near; s.far = near * 6;
        s.updateProjectionMatrix();
        world.shadowSize = near;
      }
      world.lightAt(chase ? Math.round(X(star.dx) / 6) * 6 : 0, chase ? Math.round(Z(star.dy) / 6) * 6 : 0);
      world.aim(chase ? 0.13 : 0.08);
      world.render();
    }
  }
  AM.Scene3D = Scene3D;
})(globalThis);
