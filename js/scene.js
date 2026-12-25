// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// الرسم: الحلبة ومحيطها (مرة واحدة) + العربيات والحساسات (كل فريم).
(function (root) {
  const AM = (root.AM = root.AM || {});
  const { W, H } = AM.WORLD;
  const TAU = Math.PI * 2;

  const THEMES = {
    desert: { ground: '#e6c88f', blot: ['#dcb977', '#efd6a4'], road: '#4b4a4f', shade: 'rgba(120,80,20,.16)', edge: '#fbf6e9' },
    nile: { ground: '#93b866', blot: ['#86ad58', '#a4c579'], road: '#494c50', shade: 'rgba(40,70,20,.18)', edge: '#f7f8ee' },
    night: { ground: '#2a3044', blot: ['#262b3d', '#30374d'], road: '#454b5e', shade: 'rgba(0,0,0,.25)', edge: '#c9d0e2' },
    temple: { ground: '#dfbb82', blot: ['#d3ac6f', '#e9cb98'], road: '#4c4a4d', shade: 'rgba(110,70,15,.17)', edge: '#fbf4e2' },
    oasis: { ground: '#ead6a6', blot: ['#dfc78f', '#f3e4bf'], road: '#4b4c4f', shade: 'rgba(120,85,20,.15)', edge: '#fffaf0' },
    port: { ground: '#b4bec5', blot: ['#a9b4bc', '#bfc8ce'], road: '#474b51', shade: 'rgba(30,40,55,.16)', edge: '#f7f9fb' },
    mountain: { ground: '#dfe5ec', blot: ['#d0d8e2', '#eef2f6'], road: '#4a4e57', shade: 'rgba(60,75,100,.16)', edge: '#ffffff' },
    bazaar: { ground: '#cfa67a', blot: ['#c49a6c', '#dab58c'], road: '#4d484a', shade: 'rgba(80,40,15,.2)', edge: '#fbefdc' },
    track: { ground: '#86b56a', blot: ['#7cab60', '#90be74'], road: '#46494e', shade: 'rgba(30,60,20,.17)', edge: '#ffffff' },
    beach: { ground: '#f0dfb6', blot: ['#e8d3a2', '#f7eacb'], road: '#4d4f55', shade: 'rgba(130,95,30,.15)', edge: '#ffffff' },
  };

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
  }

  /* ---------- ديكور ---------- */

  function pyramid(g, x, y, r, turn) {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.fillStyle = 'rgba(90,55,10,.22)';
    g.beginPath();
    g.moveTo(-r, r); g.lineTo(r, r); g.lineTo(r * 1.75, r * 1.5); g.lineTo(r, -r); g.lineTo(r, r);
    g.fill();
    const c = [[-r, -r], [r, -r], [r, r], [-r, r]], tone = ['#f3dba6', '#cfa460', '#b78a48', '#e6c684'];
    for (let i = 0; i < 4; i++) {
      const a = c[i], b = c[(i + 1) % 4];
      g.fillStyle = tone[i];
      g.beginPath();
      g.moveTo(0, 0); g.lineTo(a[0], a[1]); g.lineTo(b[0], b[1]);
      g.fill();
      g.strokeStyle = 'rgba(90,55,10,.16)';
      g.lineWidth = 1;
      for (let k = 0.2; k < 1; k += 0.16) {
        g.beginPath();
        g.moveTo(a[0] * k, a[1] * k); g.lineTo(b[0] * k, b[1] * k);
        g.stroke();
      }
    }
    g.restore();
  }

  function palm(g, x, y, r, turn) {
    g.save();
    g.translate(x + r * 0.35, y + r * 0.4);
    g.fillStyle = 'rgba(30,40,10,.18)';
    g.beginPath();
    g.arc(0, 0, r * 0.8, 0, TAU);
    g.fill();
    g.restore();
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    for (let i = 0; i < 9; i++) {
      g.rotate(TAU / 9);
      g.fillStyle = i % 2 ? '#3f7d3a' : '#55964a';
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(r * 0.55, -r * 0.3, r, 0);
      g.quadraticCurveTo(r * 0.55, r * 0.12, 0, 0);
      g.fill();
    }
    g.fillStyle = '#7a5a2c';
    g.beginPath();
    g.arc(0, 0, r * 0.13, 0, TAU);
    g.fill();
    g.restore();
  }

  function tree(g, x, y, r) {
    g.fillStyle = 'rgba(30,50,10,.2)';
    g.beginPath(); g.arc(x + r * 0.3, y + r * 0.35, r, 0, TAU); g.fill();
    g.fillStyle = '#4c8a40';
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.fillStyle = '#67a556';
    g.beginPath(); g.arc(x - r * 0.25, y - r * 0.28, r * 0.55, 0, TAU); g.fill();
  }

  function umbrella(g, x, y, r, turn, color) {
    g.fillStyle = 'rgba(110,80,20,.2)';
    g.beginPath(); g.arc(x + r * 0.35, y + r * 0.4, r, 0, TAU); g.fill();
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#fffaf0' : color;
      g.beginPath();
      g.moveTo(x, y);
      g.arc(x, y, r, turn + (i * TAU) / 8, turn + ((i + 1) * TAU) / 8);
      g.fill();
    }
  }

  function building(g, x, y, w, h, rng) {
    g.fillStyle = 'rgba(0,0,0,.28)';
    g.fillRect(x + 7, y + 8, w, h);
    g.fillStyle = ['#4b5470', '#556080', '#434b66', '#5d5a72'][Math.floor(rng() * 4)];
    g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(255,255,255,.12)';
    g.lineWidth = 2;
    g.strokeRect(x + 3, y + 3, w - 6, h - 6);
    // خزانات وأطباق فوق السطح
    g.fillStyle = 'rgba(12,15,28,.4)';
    g.fillRect(x + w * 0.2, y + h * 0.22, w * 0.22, h * 0.2);
    g.fillStyle = 'rgba(220,228,245,.5)';
    g.beginPath(); g.arc(x + w * 0.7, y + h * 0.65, Math.min(w, h) * 0.1, 0, TAU); g.fill();
    if (rng() < 0.6) {
      g.fillStyle = '#ffd27a';
      g.fillRect(x + w * 0.56, y + h * 0.18, 6, 6);
    }
  }

  function river(g, boats) {
    const path = () => {
      g.beginPath();
      g.moveTo(-40, 330);
      g.bezierCurveTo(180, 250, 330, 330, 500, 300);
      g.bezierCurveTo(640, 275, 760, 390, 800, 560);
      g.bezierCurveTo(815, 640, 800, 700, 790, 780);
    };
    g.lineCap = 'butt';
    for (const [w, c] of [[104, '#7a9f50'], [88, '#4a97b8'], [58, '#57a5c5']]) {
      g.strokeStyle = c;
      g.lineWidth = w;
      path();
      g.stroke();
    }
    if (boats) for (const [x, y, a] of [[232, 296, 0.15], [505, 300, -0.1], [772, 470, 1.1]]) {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.fillStyle = '#7b4b25';
      g.beginPath(); g.ellipse(0, 0, 17, 5.5, 0, 0, TAU); g.fill();
      g.fillStyle = '#fffdf4';
      g.beginPath(); g.moveTo(-8, -2); g.lineTo(12, -17); g.lineTo(8, 2); g.fill();
      g.restore();
    }
  }

  // معبد من فوق: صفين عواميد على قاعدة حجر
  function temple(g, x, y, r) {
    const w = r * 1.7, h = r * 1.1;
    g.fillStyle = 'rgba(90,55,10,.22)';
    g.fillRect(x - w / 2 + 7, y - h / 2 + 8, w, h);
    g.fillStyle = '#ecd3a3';
    g.fillRect(x - w / 2, y - h / 2, w, h);
    g.fillStyle = '#d4b077';
    g.fillRect(x - w / 2 + 5, y - h * 0.16, w - 10, h * 0.32);
    for (let i = 0; i < 6; i++) {
      for (const side of [-1, 1]) {
        const cx = x - w / 2 + (w * (i + 0.5)) / 6, cy = y + side * h * 0.33;
        g.fillStyle = '#b08848';
        g.beginPath(); g.arc(cx + 1.5, cy + 2, r * 0.105, 0, TAU); g.fill();
        g.fillStyle = '#faeccb';
        g.beginPath(); g.arc(cx, cy, r * 0.105, 0, TAU); g.fill();
      }
    }
  }

  function pond(g, x, y, r) {
    for (const [k, c] of [[1, '#8fae5a'], [0.88, '#f4efe0'], [0.8, '#4fb3bf'], [0.52, '#3d9fb0']]) {
      g.fillStyle = c;
      g.beginPath(); g.ellipse(x, y, r * k, r * k * 0.72, 0.2, 0, TAU); g.fill();
    }
  }

  function ship(g, x, y, len) {
    const w = len * 0.24;
    g.save();
    g.translate(x, y);
    g.fillStyle = '#27405c';
    g.beginPath(); g.moveTo(-len / 2, -w / 2); g.lineTo(len * 0.34, -w / 2); g.quadraticCurveTo(len / 2, -w * 0.3, len * 0.54, 0);
    g.quadraticCurveTo(len / 2, w * 0.3, len * 0.34, w / 2); g.lineTo(-len / 2, w / 2); g.fill();
    const colors = ['#d8573c', '#e8b23f', '#3a8f7c', '#4a7fc0', '#eef1f4'];
    for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) {
      g.fillStyle = colors[(i * 3 + j * 2) % 5];
      g.fillRect(-len * 0.3 + i * len * 0.07, -w * 0.38 + j * w * 0.26, len * 0.062, w * 0.23);
    }
    g.fillStyle = '#f7f9fb';
    g.fillRect(-len * 0.45, -w * 0.36, len * 0.1, w * 0.72);
    g.restore();
  }

  function basin(g, x, y, w, h) {
    g.fillStyle = '#8d99a3';
    roundRect(g, x - 5, y - 5, w + 10, h + 10, 12); g.fill();
    g.fillStyle = '#3f8fb0';
    roundRect(g, x, y, w, h, 8); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.22)';
    g.lineWidth = 2;
    for (let i = 0; i < w / 60; i++) { g.beginPath(); g.moveTo(x + 18 + i * 60, y + 12 + ((i * 23) % (h - 20))); g.lineTo(x + 40 + i * 60, y + 12 + ((i * 23) % (h - 20))); g.stroke(); }
  }

  function containers(g, x, y, r, rng) {
    const colors = ['#cf5a40', '#e0ab3f', '#3f8f80', '#4d7fbd'];
    for (let j = 0; j < 3; j++) {
      g.fillStyle = 'rgba(20,30,45,.2)';
      g.fillRect(x - r * 0.8 + 4, y - r * 0.55 + j * r * 0.4 + 5, r * 1.6, r * 0.34);
      g.fillStyle = colors[Math.floor(rng() * 4)];
      g.fillRect(x - r * 0.8, y - r * 0.55 + j * r * 0.4, r * 0.77, r * 0.34);
      g.fillStyle = colors[Math.floor(rng() * 4)];
      g.fillRect(x + r * 0.03, y - r * 0.55 + j * r * 0.4, r * 0.77, r * 0.34);
    }
  }

  function rock(g, x, y, r, rng) {
    const n = 7, pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, k = r * (0.75 + rng() * 0.3); return [x + Math.cos(a) * k, y + Math.sin(a) * k]; });
    const top = [x - r * 0.12, y - r * 0.15];
    g.fillStyle = 'rgba(50,60,85,.2)';
    g.beginPath(); pts.forEach((p) => g.lineTo(p[0] + r * 0.3, p[1] + r * 0.32)); g.fill();
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % n], a = Math.atan2((p[1] + q[1]) / 2 - y, (p[0] + q[0]) / 2 - x);
      const light = Math.cos(a + 2.3);
      g.fillStyle = light > 0.35 ? '#c2ab9b' : light > -0.35 ? '#a58d7e' : '#826d62';
      g.beginPath(); g.moveTo(...top); g.lineTo(...p); g.lineTo(...q); g.fill();
      g.fillStyle = light > 0 ? '#ffffff' : '#dbe3ee';
      g.beginPath(); g.moveTo(...top);
      for (const e of [p, q]) g.lineTo(top[0] + (e[0] - top[0]) * 0.42, top[1] + (e[1] - top[1]) * 0.42);
      g.fill();
    });
  }

  function awning(g, x, y, r, rng) {
    const w = r * 1.5, h = r * 1.1, color = ['#b8322c', '#1f7a6d', '#d99a26', '#3b5ea8'][Math.floor(rng() * 4)];
    g.fillStyle = 'rgba(60,25,5,.26)';
    g.fillRect(x - w / 2 + 5, y - h / 2 + 6, w, h);
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#fbf1df' : color; g.fillRect(x - w / 2 + (i * w) / 8, y - h / 2, w / 8 + 0.4, h); }
  }

  function dome(g, x, y, r) {
    g.fillStyle = 'rgba(60,25,5,.26)';
    g.fillRect(x - r * 0.8 + 6, y - r * 0.8 + 7, r * 1.6, r * 1.6);
    g.fillStyle = '#e6c9a0';
    g.fillRect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
    const shine = g.createRadialGradient(x - r * 0.2, y - r * 0.22, r * 0.05, x, y, r * 0.62);
    shine.addColorStop(0, '#fff3cf'); shine.addColorStop(0.5, '#d9a441'); shine.addColorStop(1, '#a87424');
    g.fillStyle = shine;
    g.beginPath(); g.arc(x, y, r * 0.62, 0, TAU); g.fill();
  }

  function stand(g, x, y, r, rng) {
    const w = r * 1.7, h = r * 0.9;
    g.fillStyle = 'rgba(20,40,15,.22)';
    g.fillRect(x - w / 2 + 6, y - h / 2 + 7, w, h);
    g.fillStyle = '#e9edf2';
    g.fillRect(x - w / 2, y - h / 2, w, h);
    const shirts = ['#dc2626', '#1f6fd6', '#f0b429', '#ffffff', '#2f8f6b', '#33383f'];
    for (let j = 0; j < 4; j++) for (let i = 0; i < Math.floor(w / 6) - 1; i++) {
      g.fillStyle = shirts[Math.floor(rng() * 6)];
      g.beginPath(); g.arc(x - w / 2 + 6 + i * 6, y - h / 2 + h * (0.17 + j * 0.22), 2, 0, TAU); g.fill();
    }
  }

  /* ---------- الحلبة ---------- */

  const DRAW = {
    pyramid: (g, x, y, r) => pyramid(g, x, y, r, 0),
    palm, tree, pond, dome,
    temple,
    umbrella: (g, x, y, r, turn, rng) => umbrella(g, x, y, r, turn, ['#e2574c', '#2f8fc4', '#f0a63a', '#3aa389'][Math.floor(rng() * 4)]),
    building: (g, x, y, r, turn, rng) => { const w = r * (1.1 + rng() * 0.3), h = r * (1.1 + rng() * 0.3); building(g, x - w / 2, y - h / 2, w, h, rng); },
    containers: (g, x, y, r, turn, rng) => containers(g, x, y, r, rng),
    rock: (g, x, y, r, turn, rng) => rock(g, x, y, r, rng),
    awning: (g, x, y, r, turn, rng) => awning(g, x, y, r, rng),
    stand: (g, x, y, r, turn, rng) => stand(g, x, y, r, rng),
  };

  // توزيع الديكور على الأماكن الفاضية: [النوع، العدد، أقل حجم، أكبر حجم، بعده عن الطريق]
  const DECOR = {
    desert: [['pyramid', 1, 62, 62, 10], ['pyramid', 1, 46, 46, 10], ['pyramid', 1, 30, 30, 10], ['palm', 26, 11, 19, 14]],
    nile: [['tree', 46, 9, 18, 14], ['palm', 22, 11, 20, 14]],
    night: [['building', 1, 44, 44, 14], ['building', 58, 22, 42, 14]],
    beach: [['umbrella', 46, 10, 15, 14], ['palm', 10, 12, 18, 14]],
    temple: [['temple', 1, 58, 58, 12], ['temple', 1, 48, 48, 12], ['temple', 1, 40, 40, 12], ['palm', 24, 10, 18, 14]],
    oasis: [['pond', 1, 70, 70, 8], ['pond', 1, 54, 54, 8], ['pond', 2, 32, 40, 8], ['palm', 60, 10, 19, 14]],
    port: [['containers', 40, 24, 32, 12]],
    mountain: [['rock', 4, 34, 44, 8], ['rock', 40, 10, 23, 12]],
    bazaar: [['dome', 2, 34, 40, 10], ['awning', 80, 17, 26, 12]],
    track: [['stand', 3, 40, 52, 12], ['tree', 40, 9, 18, 14]],
  };
  const RIVER = [[-40, 330], [70, 292], [180, 288], [300, 300], [420, 308], [505, 299], [590, 296], [670, 330], [735, 395], [778, 480], [802, 570], [806, 660], [796, 760]];
  const wet = (track, x, y, r) => (track.theme === 'nile' && RIVER.some((p, i) => {
    const q = RIVER[i + 1];
    if (!q) return false;
    const vx = q[0] - p[0], vy = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * vx + (y - p[1]) * vy) / (vx * vx + vy * vy)));
    return Math.hypot(x - p[0] - vx * t, y - p[1] - vy * t) < 54 + r;
  })) || (track.theme === 'port' && ((x > 200 && x < 1000 && y > 140 && y < 260) || (x > 200 && x < 760 && y > 325 && y < 445)));

  AM.trackProps = function (track) {
    const rng = AM.makeRng((track.seed || 0) + 23), out = [];
    for (const [kind, count, min, max, gap] of DECOR[track.theme]) {
      const reach = kind === 'pyramid' ? 1.35 : 1;
      for (let i = 0; i < count; i++) {
        const r = min + rng() * (max - min);
        for (let k = 0; k < (r > 28 ? 700 : 60); k++) {
          const x = 20 + rng() * (W - 40), y = 20 + rng() * (H - 40), R = r * reach;
          if (track.edge(x, y) > -(R + gap) || wet(track, x, y, r) || out.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + R + 6)) continue;
          out.push({ kind, x, y, r, turn: rng() * TAU, seed: Math.floor(rng() * 1e9) });
          break;
        }
      }
    }
    return out;
  };

  function paintTrack(track, scale, props = true) {
    const canvas = makeCanvas(W * scale, H * scale), g = canvas.getContext('2d');
    g.scale(scale, scale);
    const th = THEMES[track.theme], rng = AM.makeRng(track.seed || 11);
    g.fillStyle = th.ground;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) {
      g.globalAlpha = 0.5;
      g.fillStyle = th.blot[i % 2];
      g.beginPath();
      g.ellipse(rng() * W, rng() * H, 20 + rng() * 80, 8 + rng() * 26, rng() * 0.6 - 0.3, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    if (track.theme === 'nile') river(g, props);
    if (track.theme === 'port') {
      basin(g, 230, 162, 740, 74);
      if (props) ship(g, 560, 199, 230);
      basin(g, 230, 350, 500, 72);
      if (props) ship(g, 420, 386, 200);
    }
    if (track.theme === 'track') {
      g.save();
      g.globalAlpha = 0.1;
      g.fillStyle = '#ffffff';
      g.transform(1, 0, -0.5, 1, 0, 0);
      for (let x = -20; x < W + 400; x += 90) g.fillRect(x, 0, 45, H);
      g.restore();
    }

    if (props) for (const p of AM.trackProps(track)) DRAW[p.kind](g, p.x, p.y, p.r, p.turn, AM.makeRng(p.seed));

    const line = (from, to, close) => {
      g.beginPath();
      for (let i = from; i <= to; i++) { const p = track.pts[(i + track.n) % track.n]; g.lineTo(p.x, p.y); }
      if (close) g.closePath();
    };
    g.lineJoin = 'round';
    g.lineCap = 'butt';
    const w = track.width;
    g.strokeStyle = th.shade; g.lineWidth = w + 34; line(0, track.n - 1, true); g.stroke();
    g.strokeStyle = th.edge; g.lineWidth = w + 7; line(0, track.n - 1, true); g.stroke();
    for (const c of track.corners) {
      g.lineWidth = w + 18;
      g.strokeStyle = '#fbfbfb'; line(c.from - 2, c.to + 2); g.stroke();
      g.setLineDash([13, 13]);
      g.strokeStyle = '#d3352f'; line(c.from - 2, c.to + 2); g.stroke();
      g.setLineDash([]);
    }
    g.strokeStyle = th.road; g.lineWidth = w; line(0, track.n - 1, true); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,.07)'; g.lineWidth = w * 0.42; line(0, track.n - 1, true); g.stroke();
    if (track.theme === 'night') {
      for (let i = 0; i < track.n; i += 17) {
        const p = track.pts[i], side = (i / 17) % 2 ? 1 : -1, d = w / 2 + 14;
        const x = p.x - Math.sin(p.angle) * d * side, y = p.y + Math.cos(p.angle) * d * side;
        const glow = g.createRadialGradient(x, y, 2, x, y, 72);
        glow.addColorStop(0, 'rgba(255,214,130,.42)');
        glow.addColorStop(1, 'rgba(255,214,130,0)');
        g.fillStyle = glow;
        g.fillRect(x - 72, y - 72, 144, 144);
        g.fillStyle = '#ffe6ad';
        g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill();
      }
    }

    // خط البداية
    const s = track.pts[0], cell = w / 10;
    g.save();
    g.translate(s.x, s.y);
    g.rotate(s.angle);
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 3; c++) {
        g.fillStyle = (r + c) % 2 ? '#17181c' : '#ffffff';
        g.fillRect(16 + c * cell, -w / 2 + r * cell, cell + 0.3, cell + 0.3);
      }
    }
    g.restore();

    // أرقام المنعطفات
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 14px Alexandria, sans-serif';
    for (const c of track.corners) {
      const p = track.pts[c.mid % track.n], d = (w / 2 + 28) * -c.dir;
      const x = Math.max(16, Math.min(W - 16, p.x - Math.sin(p.angle) * d)), y = Math.max(16, Math.min(H - 16, p.y + Math.cos(p.angle) * d));
      g.fillStyle = '#17181c';
      g.beginPath(); g.arc(x, y, 12, 0, TAU); g.fill();
      g.fillStyle = '#ffffff';
      g.fillText(c.no, x, y + 0.5);
    }
    return canvas;
  }

  /* ---------- العربية ---------- */

  function carSprite(color, dark) {
    const c = makeCanvas(40 * 4, 24 * 4), g = c.getContext('2d');
    g.scale(4, 4);
    g.translate(20, 12);
    g.fillStyle = color;
    roundRect(g, -16, -7.5, 32, 15, 5); g.fill();
    g.fillStyle = dark; // مقدمة العربية أغمق شوية عشان الاتجاه يبان
    roundRect(g, 13, -5.5, 3, 11, 1.5); g.fill();
    g.fillStyle = '#20242c';
    roundRect(g, -8.5, -6, 16, 12, 3); g.fill();
    g.fillStyle = color;
    roundRect(g, -5.5, -5.4, 8, 10.8, 2); g.fill();
    g.fillStyle = '#fff6cf';
    g.fillRect(14.2, -6, 1.8, 2.8);
    g.fillRect(14.2, 3.2, 1.8, 2.8);
    return c;
  }

  class Scene {
    constructor(canvas) {
      this.canvas = canvas;
      this.g = canvas.getContext('2d');
      this.sprites = {
        crowd: carSprite('#eef0f3', '#c3c8d0'),
        ai: carSprite(AM.COLORS.ai, '#c98f00'),
        player: carSprite(AM.COLORS.player, '#97141a'),
      };
      this.cam = { x: W / 2, y: H / 2, zoom: 1 };
      this.shake = 0;
      new ResizeObserver(() => this.resize()).observe(canvas);
      this.resize();
    }

    resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1), r = this.canvas.getBoundingClientRect();
      if (!r.width) return;
      this.canvas.width = Math.round(r.width * dpr);
      this.canvas.height = Math.round(r.height * dpr);
      this.scale = this.canvas.width / W;
    }

    setTrack(track) {
      this.track = track;
      this.repaint();
      this.marks = makeCanvas(W, H);
      this.trail = [];
    }

    setView(name) { this.viewName = name; }

    repaint() {
      this.bg = paintTrack(this.track, 2);
    }

    // آثار الحوادث: بتبهت مع كل جيل جديد
    crash(car) {
      const g = this.marks.getContext('2d');
      g.strokeStyle = '#ff5a4f';
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(car.x - 5, car.y - 5); g.lineTo(car.x + 5, car.y + 5);
      g.moveTo(car.x + 5, car.y - 5); g.lineTo(car.x - 5, car.y + 5);
      g.stroke();
    }

    skid(car) {
      const g = this.marks.getContext('2d'), c = Math.cos(car.angle), s = Math.sin(car.angle);
      g.fillStyle = 'rgba(15,15,20,.35)';
      for (const side of [-6, 6]) g.fillRect(car.x - c * 11 - s * side - 1.3, car.y - s * 11 + c * side - 1.3, 2.6, 2.6);
    }

    fadeMarks(amount) {
      const g = this.marks.getContext('2d');
      g.save();
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = `rgba(0,0,0,${amount})`;
      g.fillRect(0, 0, W, H);
      g.restore();
    }

    pushTrail(car) {
      const last = this.trail[this.trail.length - 1];
      if (last && last.car !== car) this.trail = [];
      if (last && last.car === car && Math.hypot(last.x - car.x, last.y - car.y) < 6) return;
      this.trail.push({ car, x: car.x, y: car.y, pedal: car.pedal });
      if (this.trail.length > 420) this.trail.shift();
    }

    // تحويل مكان الماوس لمكان في العالم
    toWorld(clientX, clientY) {
      const r = this.canvas.getBoundingClientRect(), z = (r.width / W) * this.cam.zoom;
      return { x: (clientX - r.left - r.width / 2) / z + this.cam.x, y: (clientY - r.top - r.height / 2) / z + this.cam.y };
    }

    moveCamera(target, follow) {
      const zoom = follow ? (this.canvas.clientWidth < 640 ? 2.6 : 1.9) : 1, k = 0.08, cam = this.cam;
      cam.zoom += (zoom - cam.zoom) * k;
      const mx = W / 2 / cam.zoom, my = Math.min(H / 2, this.canvas.height / this.scale / 2 / cam.zoom);
      const tx = follow && target ? target.dx + target.vx * 0.25 : W / 2, ty = follow && target ? target.dy + target.vy * 0.25 : H / 2;
      cam.x += (tx - cam.x) * k * 1.4;
      cam.y += (ty - cam.y) * k * 1.4;
      cam.x = Math.max(mx, Math.min(W - mx, cam.x));
      cam.y = Math.max(my, Math.min(H - my, cam.y));
    }

    drawCar(car, sprite, alpha) {
      const { g } = this;
      g.save();
      g.globalAlpha = alpha;
      g.translate(car.dx, car.dy);
      g.rotate(car.da);
      g.fillStyle = '#15161a';
      for (const [x, front] of [[9, true], [-10, false]]) {
        for (const y of [-7.6, 7.6]) {
          g.save();
          g.translate(x, y);
          if (front) g.rotate(car.steer * 0.45);
          g.fillRect(-3.4, -1.7, 6.8, 3.4);
          g.restore();
        }
      }
      g.drawImage(sprite, -20, -12, 40, 24);
      if (car.pedal < -0.1 && car.alive) {
        g.fillStyle = '#ff3b30';
        g.fillRect(-17, -6.5, 2.4, 4);
        g.fillRect(-17, 2.5, 2.4, 4);
      }
      g.restore();
    }

    drawRays(car, effect) {
      const { g } = this;
      let top = 0.12;
      if (effect) for (let i = 0; i < car.rays.length; i++) top = Math.max(top, Math.abs(effect.steer[i]));
      g.lineCap = 'round';
      for (let i = 0; i < car.rays.length; i++) {
        const a = car.angle + AM.SENSORS[i].angle, d = car.rays[i];
        const x = car.dx + Math.cos(a) * d, y = car.dy + Math.sin(a) * d;
        const v = effect ? effect.steer[i] / top : 0;
        g.globalAlpha = 0.45 + Math.abs(v) * 0.55;
        g.strokeStyle = Math.abs(v) < 0.12 ? '#ffffff' : v > 0 ? AM.COLORS.plusLit : AM.COLORS.minusLit;
        g.lineWidth = 1.4 + Math.abs(v) * 4;
        g.beginPath(); g.moveTo(car.dx, car.dy); g.lineTo(x, y); g.stroke();
        if (d < AM.SENSOR_RANGE) {
          g.globalAlpha = 1;
          g.fillStyle = '#ffffff';
          g.beginPath(); g.arc(x, y, 3.6, 0, TAU); g.fill();
        }
      }
      g.globalAlpha = 1;
    }

    drawTrail() {
      const { g, trail } = this;
      g.lineCap = 'round';
      g.lineWidth = 3.6;
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1], b = trail[i];
        g.globalAlpha = 0.85 * (i / trail.length);
        g.strokeStyle = b.pedal > 0.1 ? AM.COLORS.plusLit : b.pedal < -0.1 ? AM.COLORS.minusLit : '#e8eaee';
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
      g.globalAlpha = 1;
    }

    // view: { crowd, team, focus, player, effect, mix, showRays, showTrail }
    draw(view) {
      // مكان الرسم بين آخر خطوتين، عشان الحركة تفضل ناعمة في السرعات البطيئة
      for (const c of [...view.crowd, view.focus, view.player]) {
        if (!c) continue;
        const m = c.alive ? view.mix : 1;
        c.dx = c.ox + (c.x - c.ox) * m;
        c.dy = c.oy + (c.y - c.oy) * m;
        c.da = c.oa + (c.angle - c.oa) * m;
      }
      const { g, canvas, cam } = this, z = this.scale * cam.zoom;
      this.moveCamera(view.player || view.focus, this.viewName === 'chase');
      this.shake *= 0.86;
      const jx = (Math.random() - 0.5) * this.shake * 10, jy = (Math.random() - 0.5) * this.shake * 10;
      g.setTransform(z, 0, 0, z, canvas.width / 2 - (cam.x + jx) * z, canvas.height / 2 - (cam.y + jy) * z);
      g.drawImage(this.bg, 0, 0, W, H);
      g.drawImage(this.marks, 0, 0);
      if (view.showTrail) this.drawTrail();
      const crowd = view.team ? this.sprites.ai : this.sprites.crowd; // في الامتحان كلهم نفس العقل
      for (const car of view.crowd) if (!car.alive) this.drawCar(car, crowd, car.passed ? 0.5 : 0.16);
      for (const car of view.crowd) if (car.alive && car !== view.focus) this.drawCar(car, crowd, view.team ? 1 : 0.62);
      const { focus, player } = view;
      if (focus) {
        if (view.showRays) this.drawRays(focus, view.effect);
        this.drawCar(focus, this.sprites.ai, focus.alive ? 1 : 0.5);
      }
      if (player) this.drawCar(player, this.sprites.player, 1);
    }
  }

  AM.paintTrack = paintTrack;
  AM.THEMES = THEMES;
  AM.Scene = Scene;
})(globalThis);
