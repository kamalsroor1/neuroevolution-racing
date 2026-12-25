// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// لوحات الشرح: الشبكة العصبية، تأثير الحساسات، جملة القرار، ومنحنى التعلم.
(function (root) {
  const AM = (root.AM = root.AM || {});
  const TAU = Math.PI * 2, C = AM.COLORS;
  const $ = (id) => document.getElementById(id);
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = (a) => `rgb(${a.join(',')})`;
  const WHITE = [255, 255, 255], BLUE = [31, 111, 214], ORANGE = [217, 102, 10], DARK = [22, 24, 29];
  const signed = (v) => rgb(mix(WHITE, v >= 0 ? BLUE : ORANGE, Math.min(1, Math.abs(v))));

  AM.sees = (car, i) => (car.rays[i] >= AM.SENSOR_RANGE ? 'فاضي' : `${Math.round(car.rays[i] * AM.METERS)} متر`);

  // وصف مدخلات ومخرجات كل لعبة، عشان نفس اللوحات تشتغل مع الاتنين
  AM.RACE_SPEC = {
    inputs: AM.INPUTS,
    outputs: [['الدركسيون', 'يمين', 'شمال'], ['البدال', 'بنزين', 'فرامل']],
    // درجة سواد دايرة المدخل: كل ما الحافة تقرب (أو السرعة تعلى) بتغمق
    shade: (i, v) => (i === AM.INPUTS.length - 1 ? v : 1 - v),
    sees: (car, i) => (i === AM.INPUTS.length - 1 ? `${Math.round(AM.kmh(car.speed))} كم/س` : AM.sees(car, i)),
  };

  /* ---------- الشبكة ---------- */
  // الاتجاه من اليمين للشمال زي القراية: اللي شايفاه ← الخلايا ← القرار.
  class NetView {
    constructor(canvas, spec = AM.RACE_SPEC) {
      this.spec = spec;
      this.canvas = canvas;
      this.g = canvas.getContext('2d');
      new ResizeObserver(() => this.resize()).observe(canvas);
      this.resize();
    }

    resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      this.w = this.canvas.clientWidth;
      this.h = this.canvas.clientHeight;
      this.canvas.width = this.w * dpr;
      this.canvas.height = this.h * dpr;
      this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    draw(brain, inputs, t) {
      const { g, w, h, spec } = this, act = brain.act;
      const xs = [w - 96, w * 0.52, 96];
      const pos = act.map((layer, l) => Array.from(layer, (_, i) => ({ x: xs[l], y: ((i + 0.5) / layer.length) * h })));
      g.clearRect(0, 0, w, h);
      g.lineCap = 'round';
      for (let l = 1; l < act.length; l++) {
        for (let j = 0; j < act[l].length; j++) {
          for (let i = 0; i < act[l - 1].length; i++) {
            const signal = brain.weight(l, j, i) * act[l - 1][i], s = Math.min(1, Math.abs(signal) / 1.6);
            const a = pos[l - 1][i], b = pos[l][j], mx = (a.x + b.x) / 2;
            g.strokeStyle = s < 0.06 ? '#e3e7ec' : signal > 0 ? C.plus : C.minus;
            g.globalAlpha = s < 0.06 ? 1 : 0.18 + s * 0.72;
            g.lineWidth = 0.8 + s * 3.6;
            g.setLineDash(s > 0.35 ? [9, 5] : []);
            g.lineDashOffset = -t * 40;
            g.beginPath();
            g.moveTo(a.x, a.y);
            g.bezierCurveTo(mx, a.y, mx, b.y, b.x, b.y);
            g.stroke();
          }
        }
      }
      g.setLineDash([]);
      g.globalAlpha = 1;
      g.font = '500 12px Alexandria, sans-serif';
      g.textBaseline = 'middle';
      g.direction = 'rtl';
      pos.forEach((layer, l) => layer.forEach((p, i) => {
        const v = act[l][i];
        g.fillStyle = l === 0 ? rgb(mix(WHITE, DARK, spec.shade(i, inputs[i]))) : signed(v);
        g.strokeStyle = '#16181d';
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(p.x, p.y, l === 2 ? 15 : l === 1 ? 11 : 8, 0, TAU);
        g.fill();
        g.stroke();
      }));
      g.fillStyle = '#16181d';
      g.textAlign = 'left';
      spec.inputs.forEach((name, i) => g.fillText(name, pos[0][i].x + 14, pos[0][i].y));
      g.textAlign = 'right';
      spec.outputs.forEach(([name, plus, minus], i) => {
        const p = pos[2][i], v = act[2][i];
        g.font = '700 13px Alexandria, sans-serif';
        g.fillText(name, p.x - 22, p.y - 9);
        g.font = '500 12px Alexandria, sans-serif';
        g.fillText(`${v >= 0 ? plus : minus} ${Math.round(Math.abs(v) * 100)}%`, p.x - 22, p.y + 10);
      });
    }
  }

  /* ---------- تأثير كل حساس ---------- */
  class EffectsView {
    constructor(el, spec = AM.RACE_SPEC) {
      this.spec = spec;
      const bar = '<div class="bar"><i></i></div>';
      const row = (name, cls) => `<div class="${cls}">${name}</div><div class="num"></div>${bar}${bar}`;
      el.innerHTML = '<div class="h">مين بيأثّر؟</div><div class="h">شايف إيه</div>'
        + spec.outputs.map(([name, plus, minus]) => `<div class="h">على ${name}<div class="poles"><span>${minus}</span><span>${plus}</span></div></div>`).join('')
        + spec.inputs.map((n) => row(n, 'name')).join('') + '<div class="rule"></div>' + row('القرار', 'out');
      this.nums = [...el.querySelectorAll('.num')];
      this.bars = [...el.querySelectorAll('.bar i')];
    }

    set(k, v) {
      const b = this.bars[k], size = Math.min(1, Math.abs(v)) * 50;
      b.className = v < 0 ? 'neg' : '';
      b.style.width = (size < 0.8 ? 0 : size) + '%';
    }

    draw(car, effect, out) {
      const n = this.spec.inputs.length;
      for (let i = 0; i < n; i++) {
        this.nums[i].textContent = this.spec.sees(car, i);
        this.set(i * 2, effect.steer[i]);
        this.set(i * 2 + 1, effect.pedal[i]);
      }
      this.set(n * 2, out[0]);
      this.set(n * 2 + 1, out[1]);
    }
  }

  // جملة القرار: القرار من خرج الشبكة، والسبب هو أكتر مدخل زقّ في نفس اتجاه القرار.
  AM.describe = function (car, effect, out) {
    const [s, p] = out, a = Math.abs(s), side = s > 0 ? 'يمين' : 'شمال';
    const turn = a < 0.15 ? 'همشي عدل' : a < 0.5 ? `هلف ${side} بالراحة` : `هلف ${side} جامد`;
    const foot = p > 0.6 ? 'وأدوس بنزين على الآخر' : p > 0.12 ? 'وأدوس بنزين خفيف' : p < -0.5 ? 'وأفرمل جامد' : p < -0.12 ? 'وأهدّي' : 'وأسيبها تجري';
    // أقوى سبب في القرارين مع بعض، بشرط يكون بيزقّ في نفس اتجاه القرار
    let best = { push: 0.06 };
    const scan = (list, out, steering) => list.forEach((v, i) => {
      if (v * Math.sign(out) > best.push) best = { push: v * Math.sign(out), i, steering };
    });
    if (a >= 0.15) scan(effect.steer, s, true);
    scan(effect.pedal, p, false);
    let why = 'مفيش حساس لوحده هو السبب، كل القرايات قريبة من المعتاد.';
    if (best.i !== undefined) {
      const { i, steering } = best, name = AM.INPUTS[i];
      const what = i === AM.INPUTS.length - 1 ? `سرعتي ${Math.round(AM.kmh(car.speed))} كم/س`
        : car.rays[i] >= AM.SENSOR_RANGE ? `حساس «${name}» شايف الطريق فاضي`
          : `حساس «${name}» شايف الحافة على بعد ${AM.sees(car, i)}`;
      why = `${steering ? 'لفّيت' : p >= 0 ? 'دُست' : 'هدّيت'} عشان ${what}.`;
    }
    return { say: `${turn} ${foot}`, why };
  };

  /* ---------- منحنى التعلم ---------- */
  class Chart {
    // peak: أعلى قيمة على المحور (أو بتتحسب من البيانات)، fmt: شكل الرقم في التلميح
    constructor(el, { peak = 0, ticks = 0, fmt = (v) => `${v.toFixed(2)} لفة` } = {}) {
      Object.assign(this, { peak, ticks, fmt });
      this.el = el;
      this.data = [];
      new ResizeObserver(() => this.render()).observe(el);
      el.addEventListener('pointermove', (e) => this.hover(e));
      el.addEventListener('pointerleave', () => { this.at = null; this.render(); });
    }

    update(data) {
      this.data = data;
      this.render();
    }

    hover(e) {
      if (!this.x) return;
      const r = this.el.getBoundingClientRect(), f = (e.clientX - r.left - this.x.l) / (this.x.r - this.x.l);
      this.at = Math.max(0, Math.min(this.data.length - 1, Math.round(f * (this.data.length - 1))));
      this.render();
    }

    render() {
      const { el, data } = this, w = el.clientWidth, h = el.clientHeight;
      if (!w) return;
      if (data.length < 2) {
        this.x = null;
        el.innerHTML = '<div class="empty">المنحنى هيبدأ بعد أول جيلين</div>';
        return;
      }
      const l = this.peak >= 100 ? 32 : 22, r = w - 58, top = 20, bottom = h - 20, peak = this.peak || Math.max(1, Math.ceil(Math.max(...data.map((d) => d.best))));
      this.x = { l, r };
      const X = (i) => l + (i / (data.length - 1)) * (r - l), Y = (v) => bottom - (v / peak) * (bottom - top);
      const path = (key) => data.map((d, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(d[key]).toFixed(1)}`).join('');
      let s = `<svg role="img" aria-label="أحسن نتيجة ومتوسط كل جيل">`;
      for (let v = 0; v <= peak; v += this.ticks || 1) s += `<path d="M${l} ${Y(v)}H${r}" stroke="${v ? '#e6eaef' : '#aab2bd'}"/><text x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
      // خط عند كل نقلة لماب جديدة، واسمها لو فيه مكان
      const moves = data.map((d, i) => i).filter((i) => i && data[i].track !== data[i - 1].track);
      moves.forEach((i, k) => {
        const room = (k + 1 < moves.length ? X(moves[k + 1]) : r) - X(i);
        const label = room > 74 ? data[i].name : room > 16 ? data[i].no || '' : '';
        s += `<path d="M${X(i)} ${top - 16}V${bottom}" stroke="#aab2bd" stroke-dasharray="3 3"/><text x="${X(i) + 4}" y="${top - 8}">${label}</text>`;
      });
      s += `<path d="${path('mean')}" fill="none" stroke="#8b94a1" stroke-width="2" stroke-linejoin="round"/>`
        + `<path d="${path('best')}" fill="none" stroke="#16181d" stroke-width="2.4" stroke-linejoin="round"/>`;
      const end = data[data.length - 1], yb = Y(end.best), ym = Math.max(Y(end.mean), yb + 15);
      s += `<text class="tag" x="${r + 7}" y="${yb + 4}">الأحسن</text><text x="${r + 7}" y="${Math.min(bottom, ym) + 4}">المتوسط</text>`;
      s += `<text x="${l}" y="${h - 4}">جيل ${data[0].gen}</text><text x="${r}" y="${h - 4}" text-anchor="end">جيل ${end.gen}</text>`;
      const d = this.at != null && data[this.at];
      if (d) {
        const x = X(this.at);
        s += `<path d="M${x} ${top}V${bottom}" stroke="#16181d"/><circle cx="${x}" cy="${Y(d.best)}" r="4" fill="#16181d" stroke="#fff" stroke-width="2"/><circle cx="${x}" cy="${Y(d.mean)}" r="4" fill="#8b94a1" stroke="#fff" stroke-width="2"/>`;
      }
      s += '</svg>';
      if (d) s += `<div class="tip" style="${X(this.at) > w / 2 ? `right:${w - X(this.at) + 10}px` : `left:${X(this.at) + 10}px`}">الجيل ${d.gen}، ${d.name}<br>الأحسن ${this.fmt(d.best)}<br>المتوسط ${this.fmt(d.mean)}</div>`;
      el.innerHTML = s;
    }
  }

  AM.$ = $;
  AM.NetView = NetView;
  AM.EffectsView = EffectsView;
  AM.Chart = Chart;
})(globalThis);
