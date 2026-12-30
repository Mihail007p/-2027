// Звук двигателя, нитро и ударов — синтез через WebAudio
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ready = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch { return; }
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.68;
    this.master.connect(ctx.destination);

    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 420;
    this.filter.Q.value = 2.0;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.filter.connect(this.engineGain);
    this.engineGain.connect(this.master);

    this.osc1 = ctx.createOscillator(); this.osc1.type = 'sawtooth';
    this.osc2 = ctx.createOscillator(); this.osc2.type = 'sawtooth'; this.osc2.detune.value = 11;
    this.sub = ctx.createOscillator(); this.sub.type = 'triangle';
    const subGain = ctx.createGain(); subGain.gain.value = 0.45;
    this.osc1.connect(this.filter); this.osc2.connect(this.filter);
    this.sub.connect(subGain); subGain.connect(this.filter);
    this.osc1.start(); this.osc2.start(); this.sub.start();

    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;

    this.nitroSrc = ctx.createBufferSource();
    this.nitroSrc.buffer = buf; this.nitroSrc.loop = true;
    this.nitroFilter = ctx.createBiquadFilter();
    this.nitroFilter.type = 'bandpass'; this.nitroFilter.frequency.value = 1300;
    this.nitroGain = ctx.createGain(); this.nitroGain.gain.value = 0;
    this.nitroSrc.connect(this.nitroFilter);
    this.nitroFilter.connect(this.nitroGain);
    this.nitroGain.connect(this.master);
    this.nitroSrc.start();
    this.ready = true;
  }

  update(speedMs, throttle, nitroActive) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    const kmh = speedMs * 3.6;
    const gears = [0, 52, 96, 140, 185, 230, 330];
    let gear = 1;
    while (gear < gears.length - 1 && kmh > gears[gear]) gear++;
    const rpm = Math.max(0.12, Math.min(1, (kmh - gears[gear - 1]) / (gears[gear] - gears[gear - 1])));
    const freq = 46 + rpm * 124 + (nitroActive ? 16 : 0);
    this.osc1.frequency.setTargetAtTime(freq, now, 0.05);
    this.osc2.frequency.setTargetAtTime(freq * 1.006, now, 0.05);
    this.sub.frequency.setTargetAtTime(freq * 0.5, now, 0.05);
    this.filter.frequency.setTargetAtTime(300 + rpm * 1600 + throttle * 340, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.032 + throttle * 0.045 + rpm * 0.018, now, 0.08);
    this.nitroGain.gain.setTargetAtTime(nitroActive ? 0.11 : 0, now, 0.08);
  }

  crash() {
    if (!this.ready) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(1000, now);
    f.frequency.exponentialRampToValueAtTime(110, now + 0.38);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + 0.42);
  }

  beep(freq = 720, duration = 0.1) {
    if (!this.ready) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const osc = ctx.createOscillator(); osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.3, now + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g); g.connect(this.master);
    osc.start(now); osc.stop(now + duration + 0.02);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.68, this.ctx.currentTime, 0.05);
  }
  pause() { if (this.ready && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ready && this.ctx.state === 'suspended') this.ctx.resume(); }
}
