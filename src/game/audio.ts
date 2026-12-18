import type { CarSpec } from "../data/cars";

// Her araç için WebAudio tabanlı motor sesi.
// - Silindir sayısı (V8/I6/I4...) temel ateşleme frekansını belirler
// - Benzin: parlak ve pürüzsüz; Dizel: alçak, vuruntulu (knock) ve kalın
// - Turbo: spool'a bağlı ıslık (bandpass gürültü)
// - Elektrik: yüksek frekanslı vınlama, motor sesi yok
// - Hibrit: düşük yük benzin + elektrik vınlaması

let sharedCtx: AudioContext | null = null;
export function getAudioContext(): AudioContext {
  if (!sharedCtx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedCtx = new AC();
  }
  return sharedCtx;
}

export function unlockAudio() {
  const ctx = getAudioContext();
  if (ctx.state === "suspended") void ctx.resume();
}

function cylindersOf(engine: string, displacement: string, fuel: CarSpec["fuel"]): number {
  if (fuel === "Elektrik") return 0;
  const m = engine.match(/[VI](\d+)/i) ?? displacement.match(/[VI](\d+)/i);
  if (m) return parseInt(m[1], 10);
  if (/Flat-6/i.test(engine)) return 6;
  if (/Tek|Single/i.test(engine)) return 1;
  return 4;
}

export class EngineSound {
  private ctx: AudioContext;
  private out: GainNode;
  private osc: OscillatorNode;
  private osc2: OscillatorNode;
  private oscGain: GainNode;
  private sub: GainNode;
  private lp: BiquadFilterNode;
  private noise: AudioBufferSourceNode;
  private knock: GainNode;
  private knockBp: BiquadFilterNode;
  private turboBp: BiquadFilterNode;
  private turboGain: GainNode;
  private ev: OscillatorNode;
  private evGain: GainNode;
  private cyl: number;
  private fuel: CarSpec["fuel"];
  private turbo: boolean;
  private started = false;

  constructor(ctx: AudioContext, dest: AudioNode, car: CarSpec) {
    this.ctx = ctx;
    this.cyl = cylindersOf(car.engine, car.displacement, car.fuel);
    this.fuel = car.fuel;
    this.turbo = car.turbo;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);

    // Ana motor tonu
    this.osc = ctx.createOscillator();
    this.osc.type = "sawtooth";
    this.osc2 = ctx.createOscillator();
    this.osc2.type = "square";
    this.oscGain = ctx.createGain();
    this.oscGain.gain.value = car.fuel === "Dizel" ? 0.22 : 0.16;
    this.sub = ctx.createGain();
    this.sub.gain.value = car.fuel === "Dizel" ? 0.14 : 0.06;
    this.lp = ctx.createBiquadFilter();
    this.lp.type = "lowpass";
    this.lp.frequency.value = car.fuel === "Dizel" ? 900 : car.cls === "Süper" || car.cls === "Spor" ? 3200 : 2000;
    this.osc.connect(this.oscGain);
    this.osc2.connect(this.sub);
    this.oscGain.connect(this.lp);
    this.sub.connect(this.lp);
    this.lp.connect(this.out);

    // Dizel vuruntusu / gürültü
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = ctx.createBufferSource();
    this.noise.buffer = buf;
    this.noise.loop = true;
    this.knockBp = ctx.createBiquadFilter();
    this.knockBp.type = "bandpass";
    this.knockBp.frequency.value = car.fuel === "Dizel" ? 140 : 900;
    this.knockBp.Q.value = 1.2;
    this.knock = ctx.createGain();
    this.knock.gain.value = car.fuel === "Dizel" ? 0.12 : 0.02;
    this.noise.connect(this.knockBp);
    this.knockBp.connect(this.knock);
    this.knock.connect(this.out);

    // Turbo ıslığı
    this.turboBp = ctx.createBiquadFilter();
    this.turboBp.type = "bandpass";
    this.turboBp.frequency.value = 3000;
    this.turboBp.Q.value = 3;
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0;
    this.noise.connect(this.turboBp);
    this.turboBp.connect(this.turboGain);
    this.turboGain.connect(this.out);

    // Elektrik vınlaması
    this.ev = ctx.createOscillator();
    this.ev.type = "sine";
    this.evGain = ctx.createGain();
    this.evGain.gain.value = 0;
    this.ev.connect(this.evGain);
    this.evGain.connect(this.out);
  }

  start() {
    if (this.started) return;
    this.started = true;
    this.osc.start();
    this.osc2.start();
    this.noise.start();
    this.ev.start();
  }

  stop() {
    if (!this.started) return;
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    const t = this.ctx.currentTime + 0.3;
    try {
      this.osc.stop(t);
      this.osc2.stop(t);
      this.noise.stop(t);
      this.ev.stop(t);
    } catch {
      /* zaten durdurulmuş */
    }
    this.started = false;
  }

  // rpm: motor devri; throttle: gaz (0-1); spool: turbo (0-1); speedKmh; volume: 0-1 (mesafe/ses seviyesi)
  update(rpm: number, throttle: number, spool: number, speedKmh: number, volume: number) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    const smooth = 0.06;
    if (this.fuel === "Elektrik") {
      const f = 260 + speedKmh * 14 + throttle * 300;
      this.ev.frequency.setTargetAtTime(f, t, smooth);
      this.evGain.gain.setTargetAtTime(0.05 + throttle * 0.12, t, smooth);
      this.osc.frequency.setTargetAtTime(40, t, smooth);
      this.oscGain.gain.setTargetAtTime(0, t, smooth);
      this.sub.gain.setTargetAtTime(0, t, smooth);
      this.knock.gain.setTargetAtTime(0, t, smooth);
      this.turboGain.gain.setTargetAtTime(0, t, smooth);
    } else {
      const cyl = this.cyl || 4;
      const firing = Math.max(20, (rpm / 60) * (cyl / 2));
      this.osc.frequency.setTargetAtTime(firing, t, smooth);
      this.osc2.frequency.setTargetAtTime(firing * 0.5, t, smooth);
      this.ev.frequency.setTargetAtTime(200, t, smooth);
      this.evGain.gain.setTargetAtTime(this.fuel === "Hibrit" ? 0.03 + speedKmh * 0.0003 : 0, t, smooth);
      const load = 0.35 + throttle * 0.65;
      this.oscGain.gain.setTargetAtTime(0.16 * load, t, smooth);
      this.lp.frequency.setTargetAtTime((this.fuel === "Dizel" ? 800 : 1800) + throttle * 1800, t, smooth);
      this.knock.gain.setTargetAtTime((this.fuel === "Dizel" ? 0.1 : 0.02) * (0.5 + throttle), t, smooth);
      this.knockBp.frequency.setTargetAtTime(firing * 1.4, t, smooth);
      if (this.turbo) {
        this.turboBp.frequency.setTargetAtTime(2200 + spool * 4000, t, smooth);
        this.turboGain.gain.setTargetAtTime(spool * throttle * 0.09, t, smooth);
      } else this.turboGain.gain.setTargetAtTime(0, t, smooth);
    }
    this.out.gain.setTargetAtTime(Math.max(0, Math.min(1, volume)) * 0.5, t, smooth);
  }
}
