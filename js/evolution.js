// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// التعلم: خوارزمية جينية. محدش بيقول للعربية تسوق إزاي، الأحسن بس هو اللي بيخلّف.
(function (root) {
  const AM = (root.AM = root.AM || {});
  AM.DT = 1 / 60;
  // وقت الجيل على قد طول الحلبة، حوالي لفتين ونص لسواق شاطر
  AM.roundTime = (track) => track.length / 112;

  // محاولة واحدة لمجموعة عقول على حلبة: كل عربية بتسوق لحد ما تخبط أو الوقت يخلص.
  class Round {
    // start: مكان بداية مختلف [إزاحة، نقطة، ميل] لما الجيل يكون بيذاكر حتة سقط فيها
    constructor(track, genomes, start) {
      this.track = track;
      this.time = 0;
      this.limit = AM.roundTime(track);
      this.done = false;
      this.cars = genomes.map((g) => {
        const car = new AM.Car(track);
        if (start) car.reset(...start);
        car.brain = new AM.Brain(g);
        return car;
      });
      this.alive = this.cars.length;
    }

    step(onCrash) {
      if (this.done) return;
      this.time += AM.DT;
      for (const car of this.cars) {
        if (!car.alive) continue;
        const [steer, pedal] = car.brain.think(car.sense());
        car.step(AM.DT, steer, pedal);
        if (car.progress > car.stallMark + 3) {
          car.stallMark = car.progress;
          car.stallTime = 0;
        } else car.stallTime += AM.DT;
        const crashed = car.offRoad();
        if (crashed || car.stallTime > 1.6) {
          car.alive = false;
          this.alive--;
          if (onCrash) onCrash(car, crashed);
        }
      }
      if (!this.alive || this.time >= this.limit) this.done = true;
    }

    // الدرجة = كام لفة مشيها في الوقت ده. اللي يسوق أسرع من غير ما يخبط يكسب.
    scores() {
      return this.cars.map((c) => Math.max(0, c.distance()));
    }
  }

  // الامتحان: نفس العقل من 5 أماكن مختلفة على الحلبة، بإزاحة وميل مختلفين.
  // كده بنتأكد إنه اتعلم يسوق، مش حفظ المشوار من نقطة البداية.
  class Exam {
    constructor(track, genome) {
      this.track = track;
      this.time = 0;
      this.limit = AM.roundTime(track);
      this.done = false;
      this.passed = this.failed = 0;
      this.mistakes = [];
      this.cars = Array.from({ length: AM.EXAM_CARS }, (_, k) => {
        const car = new AM.Car(track);
        car.start = [((k % 3) - 1) * track.half * 0.35, Math.round((k * track.n) / AM.EXAM_CARS), ((k % 2) - 0.5) * 0.24];
        car.reset(...car.start);
        car.brain = new AM.Brain(genome);
        return car;
      });
    }

    step(onCrash) {
      if (this.done) return;
      this.time += AM.DT;
      for (const car of this.cars) {
        if (!car.alive) continue;
        const [steer, pedal] = car.brain.think(car.sense());
        car.step(AM.DT, steer, pedal);
        if (car.laps >= 1) {
          car.alive = false;
          car.passed = true;
          this.passed++;
        } else if (car.offRoad() || this.time >= this.limit) {
          car.alive = false;
          this.failed++;
          this.mistakes.push(car.start);
          if (onCrash) onCrash(car, true);
        }
      }
      this.done = this.passed + this.failed === this.cars.length;
    }

    get ok() {
      return this.passed === this.cars.length;
    }
  }

  class Evolution {
    constructor(size, rng, genomeSize = AM.GENOME_SIZE) {
      this.size = size;
      this.genomeSize = genomeSize;
      this.rng = rng || Math.random;
      this.mutation = 0.3;
      this.generation = 1;
      this.genomes = Array.from({ length: size }, () => this.randomGenome());
    }

    gauss() {
      return Math.sqrt(-2 * Math.log(1 - this.rng())) * Math.cos(2 * Math.PI * this.rng());
    }

    randomGenome() {
      return Float32Array.from({ length: this.genomeSize }, () => this.gauss() * 0.9);
    }

    // الجيل الجديد: الأبطال زي ما هم + أولاد الناجحين بطفرات + كام عقل عشوائي جديد.
    evolve(scores) {
      const { rng } = this;
      const order = scores.map((s, i) => i).sort((a, b) => scores[b] - scores[a]);
      const elites = Math.max(2, Math.round(this.size * 0.05)), fresh = Math.round(this.size * 0.05);
      const pick = () => {
        let best = this.size;
        for (let k = 0; k < 5; k++) best = Math.min(best, Math.floor(rng() * this.size));
        return this.genomes[order[best]];
      };
      const next = order.slice(0, elites).map((i) => this.genomes[i]);
      while (next.length < this.size - fresh) {
        const a = pick(), b = rng() < 0.35 ? pick() : a, child = new Float32Array(a.length);
        for (let i = 0; i < child.length; i++) {
          child[i] = rng() < 0.5 ? a[i] : b[i];
          if (rng() < 0.16) child[i] += this.gauss() * this.mutation;
        }
        next.push(child);
      }
      while (next.length < this.size) next.push(this.randomGenome());
      this.genomes = next;
      this.generation++;
    }
  }

  AM.EXAM_CARS = 5;
  AM.RACE_TEMPO = { easy: 0.78, medium: 0.9, hard: 1 }; // المستوى الأسهل بيسوق نفس السواقة بس على مهله
  AM.RACE_OFFSET = -15; // مكان الـ AI على خط البداية، واللاعب جنبه
  AM.Round = Round;
  AM.Exam = Exam;
  AM.Evolution = Evolution;
})(globalThis);
