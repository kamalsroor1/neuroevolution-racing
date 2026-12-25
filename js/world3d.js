// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// أساس الـ 3D المشترك بين السباق والركن: الإضاءة، السما، الكاميرا، وموديل العربية.
// المقاسات بالمتر. x و y بتوع المحاكاة بيبقوا x و z هنا، و y لفوق.
(function (root) {
  const AM = (root.AM = root.AM || {});
  const T = root.THREE, TAU = Math.PI * 2;
  const G3 = (AM.G3 = {});

  /* ---------- تجميع أشكال كتير في mesh واحد (رسمة واحدة بدل مئات) ---------- */
  class Batch {
    constructor() { this.pos = []; this.nor = []; this.col = []; }

    add(geometry, color, x = 0, y = 0, z = 0, turn = 0, scale = 1) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position, n = g.attributes.normal;
      const c = new T.Color(color), cos = Math.cos(turn), sin = Math.sin(turn);
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i) * scale, pz = p.getZ(i) * scale;
        this.pos.push(x + px * cos + pz * sin, y + p.getY(i) * scale, z - px * sin + pz * cos);
        this.nor.push(n.getX(i) * cos + n.getZ(i) * sin, n.getY(i), -n.getX(i) * sin + n.getZ(i) * cos);
        this.col.push(c.r, c.g, c.b);
      }
      return this;
    }

    geometry() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
      return g;
    }

    mesh(material) {
      const m = new T.Mesh(this.geometry(), material || new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.45 }));
      m.castShadow = m.receiveShadow = true;
      return m;
    }
  }
  G3.Batch = Batch;

  const box = (l, h, w, x = 0, y = 0, z = 0) => new T.BoxGeometry(l, h, w).translate(x, y, z);
  G3.box = box;
  G3.cyl = (r1, r2, h, n, y = 0) => new T.CylinderGeometry(r1, r2, h, n).translate(0, y, 0);

  /* ---------- العربية ---------- */

  function extrude(points, depth, bevel, fine) {
    const s = new T.Shape();
    points(s);
    return new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: fine ? 4 : 2, curveSegments: fine ? 14 : 5 }).translate(0, 0, -depth / 2);
  }

  // fine للعربية البطل، والنسخة الخفيفة للعربيات الكتير
  const made = {};
  function carParts(fine) {
    if (made[fine]) return made[fine];
    const arch = 0.41, wx = 1.3;
    const body = extrude((s) => {
      s.moveTo(1.95, 0.3);
      s.lineTo(wx + arch, 0.3); s.absarc(wx, 0.33, arch, 0, Math.PI, false);
      s.lineTo(-wx + arch, 0.3); s.absarc(-wx, 0.33, arch, 0, Math.PI, false);
      s.lineTo(-1.92, 0.32);
      s.quadraticCurveTo(-2.04, 0.34, -2.04, 0.5);
      s.lineTo(-2.0, 0.82);
      s.quadraticCurveTo(-1.98, 0.93, -1.82, 0.94);
      s.lineTo(0.72, 0.92);
      s.quadraticCurveTo(1.5, 0.86, 1.88, 0.7);
      s.quadraticCurveTo(2.04, 0.62, 2.04, 0.48);
      s.quadraticCurveTo(2.04, 0.3, 1.95, 0.3);
    }, 1.58, 0.09, fine);
    const glass = extrude((s) => {
      s.moveTo(-1.72, 0.94);
      s.quadraticCurveTo(-1.4, 1.36, -1.02, 1.4);
      s.lineTo(-0.1, 1.42);
      s.quadraticCurveTo(0.22, 1.4, 0.86, 0.93);
    }, 1.3, 0.07, fine);
    const roof = extrude((s) => {
      s.moveTo(-1.22, 1.4);
      s.quadraticCurveTo(-1.0, 1.5, -0.8, 1.5);
      s.lineTo(-0.15, 1.5);
      s.quadraticCurveTo(0.05, 1.49, 0.2, 1.4);
    }, 1.24, 0.05, fine);
    const both = (f) => [f(1), f(-1)];
    const trim = [ // قطع غامقة
      box(1.7, 0.1, 1.72, 0, 0.27, 0), box(0.05, 0.2, 1.1, 2.12, 0.46, 0), box(0.05, 0.14, 1.3, -2.12, 0.42, 0),
      ...both((k) => box(0.02, 0.5, 0.02, -0.42, 0.68, 0.876 * k)), ...both((k) => box(0.02, 0.5, 0.02, 0.62, 0.66, 0.876 * k)),
    ];
    const paint = [
      ...both((k) => box(0.2, 0.13, 0.16, 0.62, 1.0, 0.95 * k)), ...both((k) => box(0.09, 0.44, 0.03, -0.42, 1.17, 0.715 * k)),
      ...both((k) => box(0.18, 0.03, 0.03, -0.15, 0.82, 0.885 * k)),
    ];
    const head = both((k) => box(0.14, 0.13, 0.42, 1.99, 0.66, 0.58 * k)), tail = both((k) => box(0.08, 0.14, 0.4, -2.09, 0.78, 0.6 * k));
    const plate = [box(0.02, 0.12, 0.5, 2.15, 0.44, 0), box(0.02, 0.12, 0.5, -2.15, 0.6, 0)];
    const tyre = new T.CylinderGeometry(0.33, 0.33, 0.24, fine ? 26 : 12).rotateX(Math.PI / 2);
    const rim = [new T.CylinderGeometry(0.22, 0.22, 0.25, fine ? 20 : 10).rotateX(Math.PI / 2)];
    const spokes = [0, 1, 2, 3, 4].map((i) => box(0.05, 0.2, 0.262, 0, 0.1, 0).rotateZ((i / 5) * TAU));
    made[fine] = { body, glass, roof, trim, paint, head, tail, plate, tyre, rim, spokes, wx, wz: 0.78 };
    return made[fine];
  }

  const DARK = '#1b1d22', GLASS = '#1c2733';

  // نسخة مدموجة للعربيات الكتير: لون الدهان بيتضرب في لون كل نسخة
  let merged = null;
  G3.carGeometry = function () {
    if (merged) return merged;
    const p = carParts(false), b = new Batch();
    b.add(p.body, '#fff').add(p.roof, '#fff').add(p.glass, GLASS);
    p.paint.forEach((g) => b.add(g, '#fff'));
    p.trim.forEach((g) => b.add(g, DARK));
    p.head.forEach((g) => b.add(g, '#fffbe8'));
    p.tail.forEach((g) => b.add(g, '#c01818'));
    p.plate.forEach((g) => b.add(g, '#f2f4f6'));
    for (const x of [p.wx, -p.wx]) for (const z of [p.wz, -p.wz]) {
      b.add(p.tyre, '#17181b', x, 0.33, z);
      b.add(p.rim[0], '#8f969f', x, 0.33, z);
    }
    merged = b.geometry();
    return merged;
  };

  // شبح العربية: الجسم بس من غير تفاصيل، عشان لما يتراكبوا يفضلوا مقروئين
  let shell = null;
  G3.ghostGeometry = function () {
    const p = carParts(false);
    shell = shell || new Batch().add(p.body, '#fff').add(p.roof, '#fff').add(p.glass, '#8d97a3').geometry();
    return shell;
  };

  // مجموعة أشباح: بتترسم مرة واحدة فوق بعض، ومبتغطيش على عربية البطل (البطل بيعلّم مكانه في الـ stencil)
  G3.ghosts = function (scene, max, opacity, color = '#ffffff') {
    const material = new T.MeshStandardMaterial({ vertexColors: true, color, transparent: true, opacity, roughness: 0.6, stencilWrite: true, stencilRef: 1, stencilFunc: T.NotEqualStencilFunc });
    const m = new T.InstancedMesh(G3.ghostGeometry(), material, max);
    m.frustumCulled = false;
    m.renderOrder = 3;
    m.count = 0;
    scene.add(m);
    return m;
  };

  // عربية البطل: دهان لميع، عجل بيلف وبيتوجّه، وكشافات فرامل
  G3.heroCar = function (color, opacity = 1) {
    const p = carParts(true), group = new T.Group(), ghost = opacity < 1;
    const mat = (o, physical) => new (physical ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({ transparent: ghost, opacity, stencilWrite: !ghost, stencilRef: 1, stencilZPass: T.ReplaceStencilOp, ...o });
    const paint = mat({ color, roughness: 0.42, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.6 }, true);
    const glass = mat({ color: GLASS, roughness: 0.08, metalness: 0.4 }), dark = mat({ color: DARK, roughness: 0.7 });
    const lamp = mat({ color: '#fffdf2', emissive: '#fff3c4', emissiveIntensity: 0.9 }), brake = mat({ color: '#7d0f0f', emissive: '#ff2020', emissiveIntensity: 0.25 });
    const white = mat({ color: '#f2f4f6', roughness: 0.5 }), rubber = mat({ color: '#17181b', roughness: 0.9 }), metal = mat({ color: '#c4c9d0', roughness: 0.3, metalness: 0.75 });
    const add = (g, m, to = group) => { const o = new T.Mesh(g, m); o.castShadow = !ghost; o.receiveShadow = !ghost; to.add(o); return o; };
    const join = (list) => list.reduce((b, g) => b.add(g, '#fff'), new Batch()).geometry();
    add(join([p.body, p.roof, ...p.paint]), paint);
    add(p.glass, glass);
    add(join(p.trim), dark);
    add(join(p.head), lamp);
    add(join(p.tail), brake);
    add(join(p.plate), white);
    const wheels = [], discs = join(p.rim), spokes = join(p.spokes);
    for (const x of [p.wx, -p.wx]) for (const z of [p.wz, -p.wz]) {
      const hub = new T.Group(), spin = new T.Group();
      hub.position.set(x, 0.33, z);
      hub.add(spin);
      add(p.tyre, rubber, spin);
      add(discs, dark, spin);
      add(spokes, metal, spin);
      group.add(hub);
      wheels.push({ hub, spin, front: x > 0 });
    }
    group.userData = { wheels, brake };
    return group;
  };

  // pose: { x, z, angle, wheel, spin, braking }
  G3.poseCar = function (group, pose) {
    group.position.set(pose.x, 0, pose.z);
    group.rotation.set(0, -pose.angle, 0);
    for (const w of group.userData.wheels) {
      if (w.front) w.hub.rotation.y = -pose.wheel;
      w.spin.rotation.z = -pose.spin;
    }
    group.userData.brake.emissiveIntensity = pose.braking ? 3 : 0.25;
  };

  /* ---------- الأشعة والخطوط ---------- */

  // شرايط مسطحة بالعرض اللي عايزينه (خطوط WebGL العادية رفيعة دايماً)
  class Ribbons {
    constructor(max, y) {
      this.max = max;
      this.y = y;
      const g = (this.g = new T.BufferGeometry());
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(max * 18), 3).setUsage(T.DynamicDrawUsage));
      g.setAttribute('color', new T.BufferAttribute(new Float32Array(max * 24), 4).setUsage(T.DynamicDrawUsage));
      this.mesh = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = 2;
      this.n = 0;
    }

    clear() { this.n = 0; }

    line(x1, z1, x2, z2, width, color, alpha) {
      if (this.n >= this.max) return;
      const p = this.g.attributes.position.array, c = this.g.attributes.color.array, k = this.n++;
      const len = Math.hypot(x2 - x1, z2 - z1) || 1, nx = (-(z2 - z1) / len) * width / 2, nz = ((x2 - x1) / len) * width / 2, y = this.y;
      p.set([x1 + nx, y, z1 + nz, x1 - nx, y, z1 - nz, x2 + nx, y, z2 + nz, x2 + nx, y, z2 + nz, x1 - nx, y, z1 - nz, x2 - nx, y, z2 - nz], k * 18);
      for (let i = 0; i < 6; i++) c.set([color.r, color.g, color.b, alpha], k * 24 + i * 4);
    }

    flush() {
      this.g.setDrawRange(0, this.n * 6);
      this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true;
    }
  }
  G3.Ribbons = Ribbons;

  /* ---------- الأجواء ---------- */

  G3.MOODS = {
    day: { top: '#4f9be0', low: '#d3e6f4', sun: '#fff0d2', power: 3.4, fill: 0.62, from: [-0.55, 1, 0.42], fog: 0.0022 },
    sunset: { top: '#5b6fae', low: '#ffc79a', sun: '#ffc48e', power: 3.5, fill: 0.7, from: [-0.95, 0.7, 0.4], fog: 0.0026 },
    street: { top: '#5ba3e4', low: '#dfeaf2', sun: '#ffeccb', power: 3.2, fill: 0.62, from: [0.6, 1, 0.55], fog: 0.0022 },
    night: { top: '#0b1024', low: '#27304f', sun: '#aebfff', power: 0.95, fill: 0.75, from: [-0.4, 1, 0.3], fog: 0.0045 },
    garage: { top: '#23272e', low: '#3a4049', sun: '#ffeccc', power: 2.3, fill: 0.8, from: [0.25, 1, 0.25], fog: 0.004 },
    snow: { top: '#6fa6da', low: '#e8f0f8', sun: '#fff8ea', power: 2.7, fill: 0.7, from: [-0.5, 1, 0.35], fog: 0.0022 },
  };

  // لو الجهاز مش لاحق بننزّل الجودة درجة درجة، ولو بقى سريع بنعلّيها: [دقة الشاشة، حجم خريطة الضل]
  const QUALITY = [[2, 1], [1.25, 1], [1, 0.5], [0.75, 0.25], [0.5, 0]];

  class World {
    constructor(canvas) {
      this.canvas = canvas;
      const r = (this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
      r.shadowMap.enabled = true;
      r.shadowMap.type = T.PCFSoftShadowMap;
      r.toneMapping = T.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.02;
      this.scene = new T.Scene();
      this.camera = new T.PerspectiveCamera(36, 5 / 3, 0.5, 900);
      this.sun = new T.DirectionalLight('#fff', 3);
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      this.sun.shadow.bias = -0.0006;
      this.sun.shadow.normalBias = 0.03;
      this.fill = new T.HemisphereLight('#fff', '#888', 1);
      this.quality = this.slow = this.fast = this.lastFrame = this.floor = 0;
      this.raisedAt = -1e9;
      this.busy = 0; // وقت حسابات اللعبة في الفريم ده، عشان منحسبوش على الرسم
      document.addEventListener('visibilitychange', () => { this.lastFrame = 0; });
      this.sky = new T.Mesh(new T.SphereGeometry(600, 32, 16), new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false, toneMapped: false }));
      this.stage = new T.Group(); // الديكور الثابت للمكان الحالي
      this.scene.add(this.sun, this.sun.target, this.fill, this.sky, this.stage);
      this.view = { azimuth: 0, polar: 0.75, distance: 34, target: new T.Vector3() };
      this.goal = { azimuth: 0, polar: 0.75, distance: 34, target: new T.Vector3() };
      new ResizeObserver(() => this.resize()).observe(canvas);
      this.resize();
      this.dragging();
    }

    resize() {
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      if (!w || !h) return;
      const cap = QUALITY[this.quality][0];
      this.renderer.setPixelRatio(cap < 1 ? cap : Math.min(cap, root.devicePixelRatio || 1));
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }

    setMood(name, shadowSize, haze = 1) {
      const m = (this.mood = G3.MOODS[name]), top = new T.Color(m.top), low = new T.Color(m.low), c = new T.Color();
      const p = this.sky.geometry.attributes.position, colors = [];
      for (let i = 0; i < p.count; i++) { c.copy(low).lerp(top, Math.max(0, Math.min(1, (p.getY(i) / 600) * 1.7))); colors.push(c.r, c.g, c.b); }
      this.sky.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      this.scene.fog = new T.FogExp2(m.low, m.fog * haze);
      this.sun.color.set(m.sun);
      this.sun.intensity = m.power;
      this.fill.color.set(m.top).lerp(new T.Color('#ffffff'), 0.75);
      this.fill.groundColor.set(m.low).lerp(new T.Color('#7d6f5c'), 0.5);
      this.fill.intensity = m.fill;
      this.sunDir = new T.Vector3(...m.from).normalize();
      const s = this.sun.shadow.camera;
      s.left = s.bottom = -shadowSize; s.right = s.top = shadowSize;
      s.near = 1; s.far = shadowSize * 6;
      s.updateProjectionMatrix();
      this.shadowSize = shadowSize;
      this.reflections(m);
    }

    // انعكاسات بسيطة للدهان: سما متدرجة + شباكين إضاءة
    reflections(m) {
      const s = new T.Scene(), sky = this.sky.clone();
      s.add(sky);
      const panel = (w, h, x, y, z, power) => { const o = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(m.sun).multiplyScalar(power), side: T.DoubleSide })); o.position.set(x, y, z); o.lookAt(0, 0, 0); s.add(o); };
      panel(160, 90, -120, 170, 90, m.power * 1.4);
      panel(220, 40, 160, 120, -60, m.power * 0.7);
      const ground = new T.Mesh(new T.CircleGeometry(500, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#5a5a5c' }));
      ground.position.y = -12;
      s.add(ground);
      const pm = new T.PMREMGenerator(this.renderer), old = this.scene.environment;
      this.scene.environment = pm.fromScene(s, 0.02, 1, 1000).texture;
      if (old) old.dispose();
      pm.dispose();
    }

    clearStage() {
      this.stage.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
      this.stage.clear();
    }

    // السحب بيلف الكاميرا، والعجلة بتقرّب
    dragging() {
      const c = this.canvas, g = this.goal;
      let last = null;
      this.moved = false;
      c.addEventListener('pointerdown', (e) => { last = [e.clientX, e.clientY]; this.moved = false; });
      addEventListener('pointermove', (e) => {
        if (!last) return;
        const dx = e.clientX - last[0], dy = e.clientY - last[1];
        if (!this.moved && Math.hypot(dx, dy) < 5) return;
        this.moved = true;
        g.azimuth -= dx * 0.006;
        g.polar = Math.max(0.05, Math.min(1.42, g.polar - dy * 0.005));
        last = [e.clientX, e.clientY];
      });
      addEventListener('pointerup', () => { last = null; });
      c.addEventListener('wheel', (e) => {
        e.preventDefault();
        g.distance = Math.max(this.zoomMin || 8, Math.min(this.zoomMax || 60, g.distance * (1 + Math.sign(e.deltaY) * 0.09)));
      }, { passive: false });
    }

    aim(ease = 0.09) {
      const v = this.view, g = this.goal;
      v.azimuth += AM.wrapAngle(g.azimuth - v.azimuth) * ease;
      v.polar += (g.polar - v.polar) * ease;
      v.distance += (g.distance - v.distance) * ease;
      v.target.lerp(g.target, Math.min(1, ease * 1.5));
      const flat = Math.sin(v.polar) * v.distance;
      this.camera.position.set(v.target.x + Math.sin(v.azimuth) * flat, v.target.y + Math.cos(v.polar) * v.distance, v.target.z + Math.cos(v.azimuth) * flat);
      this.camera.up.set(v.polar < 0.06 ? -Math.sin(v.azimuth) : 0, v.polar < 0.06 ? 0 : 1, v.polar < 0.06 ? -Math.cos(v.azimuth) : 0);
      this.camera.lookAt(v.target);
      this.sky.position.copy(this.camera.position);
    }

    lightAt(x, z) {
      this.sun.target.position.set(x, 0, z);
      this.sun.position.set(x, 0, z).addScaledVector(this.sunDir, this.shadowSize * 3);
    }

    // مكان الماوس على الأرض
    ground(clientX, clientY) {
      const r = this.canvas.getBoundingClientRect(), ray = new T.Raycaster();
      ray.setFromCamera(new T.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2), this.camera);
      const hit = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3());
      return hit && { x: hit.x, y: hit.z };
    }

    render() {
      const now = performance.now(), took = this.lastFrame ? now - this.lastFrame - this.busy : 0;
      this.lastFrame = now;
      // فريم أطول من كده معناه إن الصفحة مش ظاهرة، مش إن الجهاز بطيء
      if (took < 900) {
        this.slow = took > 36 ? this.slow + took : Math.max(0, this.slow - took * 2);
        this.fast = took < 24 ? this.fast + took : Math.max(0, this.fast - took * 4);
      }
      if (this.slow > 1500 && this.quality < QUALITY.length - 1) {
        if (now - this.raisedAt < 8000) this.floor = this.quality + 1; // جرّبنا نعلّي ومنفعش
        this.setQuality(this.quality + 1);
      } else if (this.fast > 3000 && this.quality > this.floor) {
        this.raisedAt = now;
        this.setQuality(this.quality - 1);
      }
      this.renderer.render(this.scene, this.camera);
    }

    setQuality(level) {
      const { shadow } = this.sun, size = QUALITY[level][1];
      this.quality = level;
      this.slow = this.fast = 0;
      this.fullShadow = this.fullShadow || shadow.mapSize.x;
      this.sun.castShadow = size > 0;
      if (size) shadow.mapSize.setScalar(this.fullShadow * size);
      if (shadow.map) { shadow.map.dispose(); shadow.map = null; }
      this.resize();
    }
  }
  G3.World = World;

  // قماشة مرسومة كخامة على الأرض
  G3.groundFrom = function (canvas, w, h, y = 0) {
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 8;
    const m = new T.Mesh(new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: tex, roughness: 0.95, envMapIntensity: 0.35 }));
    m.position.y = y;
    m.receiveShadow = true;
    return m;
  };

  /* ---------- شجر وعواميد وغيره ---------- */
  G3.tree = function (b, x, z, r, rng) {
    b.add(G3.cyl(0.12, 0.18, r * 1.3, 7, r * 0.65), '#7b5a3a', x, 0, z);
    const greens = ['#4d8f43', '#5da250', '#418039'];
    for (const [dx, y, dz, k] of [[0, 1.75, 0, 1], [0.45, 1.45, 0.25, 0.72], [-0.4, 1.5, -0.3, 0.7], [0.05, 2.25, -0.1, 0.66]]) {
      b.add(new T.IcosahedronGeometry(r * k, 1), greens[Math.floor(rng() * 3)], x + dx * r, y * r, z + dz * r, rng() * 6);
    }
  };
  G3.palm = function (b, x, z, h, rng) {
    const lean = rng() * TAU;
    for (let i = 0; i < 9; i++) b.add(G3.cyl(0.15, 0.19, h / 9 + 0.03, 7, 0), i % 2 ? '#8a6a44' : '#9a784e', x + Math.cos(lean) * i * i * 0.009, (h / 9) * (i + 0.5), z + Math.sin(lean) * i * i * 0.009);
    const tx = x + Math.cos(lean) * 0.6, tz = z + Math.sin(lean) * 0.6;
    for (let i = 0; i < 9; i++) {
      const leaf = new T.ConeGeometry(0.34, h * 0.62, 4, 3).scale(1, 1, 0.22).rotateZ(-Math.PI / 2).translate(h * 0.31, 0, 0), p = leaf.attributes.position;
      for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) + 0.35 * h * 0.3 - 0.055 * p.getX(k) ** 2 * (6 / h));
      leaf.computeVertexNormals();
      b.add(leaf, i % 2 ? '#3f8a3c' : '#56a04b', tx, h - 0.3, tz, (i / 9) * TAU + rng() * 0.3);
    }
  };
})(globalThis);
