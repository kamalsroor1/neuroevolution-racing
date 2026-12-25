// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// الحلبة: خط منتصف مقفول + خريطة مسافات بتخلي الحساسات والتصادم سريعين جداً.
(function (root) {
  const AM = (root.AM = root.AM || {});
  const W = 1200, H = 720, CELL = 4, STEP = 8;
  const GW = W / CELL + 1, GH = H / CELL + 1;

  AM.WORLD = { W, H };

  AM.makeRng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // منحنى Catmull-Rom مقفول، متقسم نقط على مسافات متساوية.
  function resample(points, step) {
    const n = points.length, dense = [];
    for (let i = 0; i < n; i++) {
      const p0 = points[(i - 1 + n) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
      const d1 = Math.sqrt(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]));
      const d2 = Math.sqrt(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]));
      const d3 = Math.sqrt(Math.hypot(p3[0] - p2[0], p3[1] - p2[1]));
      const m1 = [0, 1].map((k) => p2[k] - p1[k] + d2 * ((p1[k] - p0[k]) / d1 - (p2[k] - p0[k]) / (d1 + d2)));
      const m2 = [0, 1].map((k) => p2[k] - p1[k] + d2 * ((p3[k] - p2[k]) / d3 - (p3[k] - p1[k]) / (d2 + d3)));
      for (let s = 0; s < 60; s++) {
        const t = s / 60, t2 = t * t, t3 = t2 * t;
        dense.push([0, 1].map((k) => (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1[k]
          + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * m2[k]));
      }
    }
    const cum = [0];
    for (let i = 1; i <= dense.length; i++) {
      const a = dense[i - 1], b = dense[i % dense.length];
      cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const total = cum[dense.length], count = Math.round(total / step), out = [];
    for (let i = 0, j = 0; i < count; i++) {
      const target = (total * i) / count;
      while (cum[j + 1] < target) j++;
      const f = (target - cum[j]) / (cum[j + 1] - cum[j] || 1), a = dense[j], b = dense[(j + 1) % dense.length];
      out.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f });
    }
    return { pts: out, length: total };
  }

  class Track {
    constructor(def, id) {
      this.id = id;
      this.name = def.name;
      this.theme = def.theme;
      this.width = def.width;
      this.half = def.width / 2;
      const { pts, length } = resample(def.points, STEP);
      this.pts = pts;
      this.n = pts.length;
      this.length = length;
      this.step = length / this.n;
      pts.forEach((p, i) => {
        const a = pts[(i - 1 + this.n) % this.n], b = pts[(i + 1) % this.n];
        p.angle = Math.atan2(b.y - a.y, b.x - a.x);
      });
      pts.forEach((p, i) => {
        const a = pts[(i - 3 + this.n) % this.n], b = pts[(i + 3) % this.n];
        p.curve = AM.wrapAngle(b.angle - a.angle) / (6 * this.step); // 1 / نصف القطر، موجب = يمين
      });
    }

    // الجزء التقيل: بيتعمل مرة واحدة بعد ما نتأكد إن شكل الحلبة سليم.
    build() {
      this.corners = this.findCorners();
      this.buildField();
      return this;
    }

    findCorners() {
      const limit = 1 / 210, n = this.n, corners = [];
      const sign = (i) => (Math.abs(this.pts[i].curve) > limit ? Math.sign(this.pts[i].curve) : 0);
      let i = 0;
      while (i < n) {
        const s = sign(i);
        if (!s) { i++; continue; }
        let j = i, turn = 0;
        while (j < n && sign(j) === s) { turn += Math.abs(this.pts[j].curve) * this.step; j++; }
        if (turn > 0.45) corners.push({ from: i, to: j - 1, mid: (i + j) >> 1, dir: s, no: corners.length + 1 });
        i = j;
      }
      return corners;
    }

    // رقم المنعطف اللي النقطة دي تبعه (أو الأقرب ليها قدام).
    cornerAt(idx) {
      const slack = Math.round(60 / this.step);
      const c = this.corners.find((k) => idx >= k.from - slack && idx <= k.to + slack);
      return c ? c.no : 0;
    }

    buildField() {
      const { pts, n } = this, dist = (this.dist = new Float32Array(GW * GH));
      for (let gy = 0; gy < GH; gy++) {
        for (let gx = 0; gx < GW; gx++) {
          const x = gx * CELL, y = gy * CELL;
          let best = Infinity, bi = 0;
          for (let i = 0; i < n; i++) {
            const dx = pts[i].x - x, dy = pts[i].y - y, d = dx * dx + dy * dy;
            if (d < best) { best = d; bi = i; }
          }
          dist[gy * GW + gx] = this.distToCenter(x, y, bi);
        }
      }
    }

    distToCenter(x, y, i) {
      const { pts, n } = this;
      let best = Infinity;
      for (const k of [(i - 1 + n) % n, i]) {
        const a = pts[k], b = pts[(k + 1) % n], vx = b.x - a.x, vy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / (vx * vx + vy * vy)));
        best = Math.min(best, Math.hypot(x - a.x - vx * t, y - a.y - vy * t));
      }
      return best;
    }

    // المسافة لأقرب حافة: موجبة جوه الطريق، سالبة بره.
    edge(x, y) {
      const fx = Math.max(0, Math.min(GW - 1.001, x / CELL)), fy = Math.max(0, Math.min(GH - 1.001, y / CELL));
      const ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, k = iy * GW + ix, d = this.dist;
      return this.half - ((d[k] * (1 - tx) + d[k + 1] * tx) * (1 - ty) + (d[k + GW] * (1 - tx) + d[k + GW + 1] * tx) * ty);
    }

    // شعاع حساس: بيمشي لحد ما يخبط في حافة الطريق أو يوصل لأقصى مدى.
    ray(x, y, angle, max) {
      const cx = Math.cos(angle), cy = Math.sin(angle);
      let t = 0;
      for (let k = 0; k < 48; k++) {
        const d = this.edge(x + cx * t, y + cy * t);
        if (d < 0.8) return t;
        t += Math.max(d, 1.2);
        if (t >= max) return max;
      }
      return t;
    }

    // أقرب نقطة على خط المنتصف بالبحث حوالين آخر مكان معروف.
    locate(x, y, last) {
      const { pts, n } = this;
      let best = Infinity, bi = last;
      for (let o = -8; o <= 8; o++) {
        const i = (last + o + n) % n, dx = pts[i].x - x, dy = pts[i].y - y, d = dx * dx + dy * dy;
        if (d < best) { best = d; bi = i; }
      }
      return bi;
    }

    // أقل مسافة بين جزئين مختلفين من الحلبة (للتأكد إن الطريق مش بيخبط في نفسه).
    clearance() {
      const { pts, n } = this, gap = Math.round((this.width * 2.2) / this.step);
      let best = Infinity;
      for (let i = 0; i < n; i++) {
        for (let j = i + gap; j < n; j++) {
          if (n - j + i < gap) break;
          best = Math.min(best, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
        }
      }
      return best;
    }

    minRadius() {
      return 1 / Math.max(...this.pts.map((p) => Math.abs(p.curve)));
    }
  }

  AM.wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  AM.Track = Track;

  // حلبة عشوائية: حلقة متعرجة، بنرفض أي شكل بيقفل على نفسه أو لفّته ضيقة زيادة.
  AM.randomTrack = function (seed) {
    const rng = AM.makeRng(seed);
    for (let attempt = 0; attempt < 200; attempt++) {
      const count = 11 + Math.floor(rng() * 4), points = [], spin = rng() < 0.5 ? 1 : -1;
      for (let i = 0; i < count; i++) {
        const a = spin * ((i + (rng() - 0.5) * 0.5) / count) * Math.PI * 2 + Math.PI / 2;
        const r = 0.5 + rng() * 0.5;
        points.push([W / 2 + Math.cos(a) * 500 * r, H / 2 + Math.sin(a) * 272 * r]);
      }
      const { pts } = resample(points, STEP);
      if (pts.some((p) => p.x < 70 || p.x > W - 70 || p.y < 62 || p.y > H - 62)) continue;
      const track = new Track({ name: 'عشوائية', theme: 'track', width: 76, points }, 'random');
      if (track.length > 1900 && track.clearance() > 104 && track.minRadius() > 46) {
        track.seed = seed;
        return track.build();
      }
    }
    return AM.randomTrack(seed + 1);
  };

  AM.loadTrack = function (id, seed) {
    if (id === 'random') return AM.randomTrack(seed || 1);
    return new Track(AM.TRACK_DEFS[id], id).build();
  };
})(globalThis);
