// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// فيزيا العربية. نفس القوانين بالظبط للاعب وللـ AI.
(function (root) {
  const AM = (root.AM = root.AM || {});
  const RAD = Math.PI / 180;

  AM.SENSORS = [
    { angle: -90 * RAD, name: 'شمال' },
    { angle: -50 * RAD, name: 'شمال مايل' },
    { angle: -22 * RAD, name: 'قدام شمال' },
    { angle: 0, name: 'قدام' },
    { angle: 22 * RAD, name: 'قدام يمين' },
    { angle: 50 * RAD, name: 'يمين مايل' },
    { angle: 90 * RAD, name: 'يمين' },
  ];
  AM.SENSOR_RANGE = 320;
  AM.INPUTS = AM.SENSORS.map((s) => s.name).concat('السرعة');
  AM.METERS = 0.15; // العالم بالبكسل، والبكسل = 15 سم
  AM.kmh = (v) => v * AM.METERS * 3.6;

  const ENGINE = 230, BRAKE = 420, DRAG = 0.6, GRIP = 430, TURN = 3;
  AM.TOP_SPEED = ENGINE / DRAG;

  class Car {
    constructor(track, offset) {
      this.track = track;
      this.inputs = new Float32Array(AM.INPUTS.length);
      this.rays = new Float32Array(AM.SENSORS.length);
      this.reset(offset || 0);
    }

    // offset: إزاحة بالعرض، idx: مكان البداية على الحلبة، tilt: ميل بسيط في الاتجاه
    reset(offset, idx = 0, tilt = 0) {
      const p = this.track.pts[idx];
      this.x = p.x - Math.sin(p.angle) * offset;
      this.y = p.y + Math.cos(p.angle) * offset;
      this.angle = p.angle + tilt;
      this.remember();
      this.vx = this.vy = 0;
      this.speed = this.slip = 0;
      this.steer = this.pedal = 0;
      this.idx = idx;
      this.progress = 0; // عدد خطوات خط المنتصف، بالسالب لو ماشي عكسي
      this.alive = true;
      this.time = 0;
      this.lapStart = 0;
      this.laps = 0;
      this.bestLap = Infinity;
      this.lastLap = 0;
      this.stallMark = 0;
      this.stallTime = 0;
      this.hit = 0;
    }

    // المكان قبل الخطوة دي (للرسم الناعم بس)
    remember() {
      this.ox = this.x;
      this.oy = this.y;
      this.oa = this.angle;
    }

    sense() {
      const { track, rays, inputs } = this;
      for (let i = 0; i < rays.length; i++) {
        rays[i] = track.ray(this.x, this.y, this.angle + AM.SENSORS[i].angle, AM.SENSOR_RANGE);
        inputs[i] = rays[i] / AM.SENSOR_RANGE;
      }
      inputs[rays.length] = Math.max(0, this.speed) / AM.TOP_SPEED;
      return inputs;
    }

    step(dt, steer, pedal, canReverse) {
      this.remember();
      this.time += dt;
      this.steer += (steer - this.steer) * Math.min(1, 14 * dt);
      this.pedal = pedal;

      let c = Math.cos(this.angle), s = Math.sin(this.angle);
      const before = this.vx * c + this.vy * s;
      this.angle += this.steer * TURN * Math.min(1, Math.abs(before) / 120) * (before < 0 ? -1 : 1) * dt;
      c = Math.cos(this.angle);
      s = Math.sin(this.angle);

      let fwd = this.vx * c + this.vy * s, lat = -this.vx * s + this.vy * c;
      fwd += ((pedal > 0 ? pedal * ENGINE : pedal * (fwd > 0 ? BRAKE : 140)) - fwd * DRAG) * dt;
      fwd = Math.max(canReverse ? -90 : 0, fwd);
      // الكاوتش ليه حد: لو السرعة عالية في اللفة، العربية بتزحلق.
      const grab = GRIP * dt;
      lat = Math.abs(lat) <= grab ? 0 : lat - Math.sign(lat) * grab;
      this.speed = fwd;
      this.slip = lat;
      this.vx = fwd * c - lat * s;
      this.vy = fwd * s + lat * c;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.trackProgress();
    }

    trackProgress() {
      const { track } = this, idx = track.locate(this.x, this.y, this.idx);
      let d = idx - this.idx;
      if (d > track.n / 2) d -= track.n;
      if (d < -track.n / 2) d += track.n;
      this.idx = idx;
      this.progress += d;
      if (this.progress >= (this.laps + 1) * track.n) {
        this.laps++;
        this.lastLap = this.time - this.lapStart;
        this.bestLap = Math.min(this.bestLap, this.lastLap);
        this.lapStart = this.time;
      }
    }

    distance() {
      return this.progress / this.track.n; // باللفات
    }

    offRoad() {
      const nx = this.x + Math.cos(this.angle) * 14, ny = this.y + Math.sin(this.angle) * 14;
      return this.track.edge(this.x, this.y) < 7 || this.track.edge(nx, ny) < 3;
    }

    // في السباق مفيش موت: الحيطة بترجّعك وتاخد من سرعتك.
    bounce() {
      const { track } = this, d = track.edge(this.x, this.y);
      this.hit = Math.max(0, this.hit - 0.05);
      if (d >= 10) return 0;
      let nx = track.edge(this.x + 3, this.y) - track.edge(this.x - 3, this.y);
      let ny = track.edge(this.x, this.y + 3) - track.edge(this.x, this.y - 3);
      const len = Math.hypot(nx, ny) || 1;
      nx /= len;
      ny /= len;
      this.x += nx * (10 - d);
      this.y += ny * (10 - d);
      const into = this.vx * nx + this.vy * ny;
      if (into < 0) {
        this.vx = (this.vx - nx * into * 1.35) * 0.97;
        this.vy = (this.vy - ny * into * 1.35) * 0.97;
        // لف مقدمة العربية ناحية الطريق شوية عشان متتزنقش
        const along = Math.atan2(this.vy, this.vx);
        if (this.speed > 20) this.angle += AM.wrapAngle(along - this.angle) * 0.18;
        this.hit = Math.min(1, -into / 160);
      }
      return Math.max(0, -into);
    }

    respawn() {
      const p = this.track.pts[this.idx];
      this.x = p.x;
      this.y = p.y;
      this.angle = p.angle;
      this.remember();
      this.vx = this.vy = this.speed = this.slip = 0;
    }
  }

  AM.Car = Car;
})(globalThis);
