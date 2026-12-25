// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// العقل: شبكة عصبية صغيرة، شكلها بيتحدد من عدد الخلايا في كل طبقة.
// السباق: 8 مدخلات ← 6 خلايا ← قرارين (دركسيون، بدال).
(function (root) {
  const AM = (root.AM = root.AM || {});
  AM.genomeSize = (layers) => layers.slice(1).reduce((sum, out, i) => sum + out * (layers[i] + 1), 0);
  AM.LAYERS = [8, 6, 2];
  AM.GENOME_SIZE = AM.genomeSize(AM.LAYERS);

  class Brain {
    constructor(genome, layers = AM.LAYERS) {
      this.genome = genome;
      this.layers = layers;
      this.act = layers.map((n) => new Float32Array(n));
    }

    // بيرجع [الدركسيون، البدال]، كل واحد من -1 لـ 1.
    think(inputs) {
      const { act, genome, layers } = this;
      // المدخلات من 0 لـ 1، بنوسّطها حوالين الصفر عشان "قريب" و"بعيد" يبقوا عكس بعض
      for (let i = 0; i < inputs.length; i++) act[0][i] = inputs[i] * 2 - 1;
      let g = 0;
      for (let l = 1; l < layers.length; l++) {
        const prev = act[l - 1], cur = act[l];
        for (let j = 0; j < cur.length; j++) {
          let sum = genome[g++];
          for (let i = 0; i < prev.length; i++) sum += genome[g++] * prev[i];
          cur[j] = Math.tanh(sum);
        }
      }
      return act[layers.length - 1];
    }

    // وزن الوصلة من الخلية i في الطبقة l-1 للخلية j في الطبقة l.
    weight(l, j, i) {
      const { layers } = this;
      let g = 0;
      for (let k = 1; k < l; k++) g += layers[k] * (layers[k - 1] + 1);
      return this.genome[g + j * (layers[l - 1] + 1) + 1 + i];
    }

    // تفسير القرار: بنستبدل قراية كل حساس بمتوسطها المعتاد ونقيس القرار اتغير قد إيه.
    // موجب = الحساس ده زقّ ناحية اليمين / البنزين، سالب = ناحية الشمال / الفرامل.
    explain(inputs, usual) {
      const probe = (this.probe = this.probe || new Brain(this.genome, this.layers));
      const out = Array.from(probe.think(inputs)), copy = Float32Array.from(inputs), steer = [], pedal = [];
      for (let i = 0; i < inputs.length; i++) {
        copy[i] = usual[i];
        const alt = probe.think(copy);
        steer.push(out[0] - alt[0]);
        pedal.push(out[1] - alt[1]);
        copy[i] = inputs[i];
      }
      return { steer, pedal };
    }
  }

  AM.Brain = Brain;
})(globalThis);
