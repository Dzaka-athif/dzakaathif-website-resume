/**
 * The street's sounds, made in code: footsteps, the air of the street, and the speed camera's shutter.
 * Nothing plays until the visitor turns sound on, and nothing on the page depends on hearing it.
 */
export class WalkSound {
  on = false;
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muffle: BiquadFilterNode | null = null;
  private air: AudioBufferSourceNode | null = null;
  private slowed = 0;
  private lastStep = 0;

  /** Turns sound on or off, and says which it now is. Call it from a click, so the browser allows audio. */
  toggle() {
    this.on = !this.on;
    if (this.on) this.start();
    const { ctx, out } = this;
    if (ctx && out) out.gain.setTargetAtTime(this.on ? 0.9 : 0, ctx.currentTime, 0.06);
    return this.on;
  }

  private start() {
    if (!this.ctx) {
      const ctx = new AudioContext();
      const out = ctx.createGain();
      out.gain.value = 0;
      // While time slows at a billboard the street goes muffled and low
      const muffle = ctx.createBiquadFilter();
      muffle.type = "lowpass";
      muffle.frequency.value = 18000;
      out.connect(muffle).connect(ctx.destination);
      this.muffle = muffle;
      const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      // The air of the street: low, soft noise that swells and settles slowly
      const air = ctx.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      const low = ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 420;
      const level = ctx.createGain();
      level.gain.value = 0.05;
      const swell = ctx.createOscillator();
      swell.frequency.value = 0.07;
      const depth = ctx.createGain();
      depth.gain.value = 0.02;
      swell.connect(depth).connect(level.gain);
      air.connect(low).connect(level).connect(out);
      air.start();
      swell.start();
      this.air = air;

      this.ctx = ctx;
      this.out = out;
      this.noise = noise;
    }
    void this.ctx.resume();
  }

  /** How far time has slowed, 0 to 1: the street's sound closes in and drops with it. */
  slow(s: number) {
    const { ctx, muffle, air } = this;
    if (!ctx || !muffle || !air || Math.abs(s - this.slowed) < 0.02) return;
    this.slowed = s;
    muffle.frequency.setTargetAtTime(18000 * Math.pow(700 / 18000, s), ctx.currentTime, 0.08);
    air.playbackRate.setTargetAtTime(1 - 0.55 * s, ctx.currentTime, 0.08);
  }

  /** A short burst of filtered noise. */
  private burst(at: number, length: number, type: BiquadFilterType, freq: number, gain: number) {
    const { ctx, out, noise } = this;
    if (!ctx || !out || !noise) return;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0008, at + length);
    src.connect(filter).connect(env).connect(out);
    src.start(at, Math.random() * 1.5, length + 0.02);
  }

  /** One footfall. Slides slap a little, so each has a soft scuff and a low tap; left and right differ slightly. */
  step(left: boolean, running: boolean) {
    const { ctx, out } = this;
    if (!this.on || !ctx || !out) return;
    const now = ctx.currentTime;
    if (now - this.lastStep < 0.09) return;
    this.lastStep = now;
    this.burst(now, 0.07, "bandpass", left ? 1500 : 1750, running ? 0.2 : 0.13);
    const tap = ctx.createOscillator();
    tap.frequency.setValueAtTime(left ? 105 : 118, now);
    tap.frequency.exponentialRampToValueAtTime(60, now + 0.06);
    const env = ctx.createGain();
    env.gain.setValueAtTime(running ? 0.24 : 0.16, now);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 0.08);
    tap.connect(env).connect(out);
    tap.start(now);
    tap.stop(now + 0.1);
  }

  /** The speed camera's shutter: two quick clicks. */
  click() {
    const { ctx } = this;
    if (!this.on || !ctx) return;
    const now = ctx.currentTime;
    this.burst(now, 0.03, "highpass", 2600, 0.4);
    this.burst(now + 0.085, 0.045, "highpass", 1900, 0.32);
  }

  dispose() {
    void this.ctx?.close();
    this.ctx = this.out = this.noise = null;
  }
}
