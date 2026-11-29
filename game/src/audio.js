// TumbleYard — audio: tiny synthesized sounds via WebAudio. No audio files,
// nothing loaded over the network; every sound is an oscillator or noise.

class AudioFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  blip(freq, dur, type = 'sine', vol = 0.12) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  }

  noise(dur, vol = 0.15, freq = 800) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start();
  }

  thock() { this.blip(180, 0.08, 'triangle', 0.14); }
  pop() { this.blip(520, 0.07, 'sine', 0.1); }
  whoosh() { this.noise(0.25, 0.12, 1200); }
  snap() { this.noise(0.12, 0.2, 500); this.blip(90, 0.12, 'square', 0.08); }
  thud() { this.noise(0.1, 0.1, 300); }
  win() {
    this.blip(523, 0.15, 'sine', 0.14);
    setTimeout(() => this.blip(659, 0.15, 'sine', 0.14), 120);
    setTimeout(() => this.blip(784, 0.3, 'sine', 0.16), 240);
  }
  lose() {
    this.blip(330, 0.2, 'sawtooth', 0.07);
    setTimeout(() => this.blip(220, 0.35, 'sawtooth', 0.07), 160);
  }
}
