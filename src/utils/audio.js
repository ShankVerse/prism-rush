// Procedural Web Audio API crystalline sound engine (no external audio files needed)
class GlassAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  // Pentatonic frequencies for silky harmonic chimes
  playTone(freq, duration = 0.16, type = 'sine', volume = 0.14, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playHit(combo = 1, kind = 'crystal', fever = false) {
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const idx = Math.min(scale.length - 1, Math.max(0, combo % scale.length));
    const octaveBoost = combo >= 12 || fever ? 1.25 : 1;
    const base = scale[idx] * octaveBoost;

    if (kind === 'gold') {
      this.playTone(base, 0.2, 'triangle', 0.13, 0);
      this.playTone(base * 1.25, 0.22, 'sine', 0.13, 0.045);
      this.playTone(base * 1.5, 0.3, 'sine', 0.12, 0.09);
      return;
    }

    if (kind === 'echo') {
      this.playTone(base, 0.18, 'triangle', 0.12, 0);
      this.playTone(base * 1.5, 0.24, 'sine', 0.11, 0.04);
      return;
    }

    this.playTone(base, 0.16, 'sine', 0.13, 0);
    this.playTone(base * 2, 0.1, 'triangle', 0.05, 0.01);
  }

  playVoid() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.22);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playMiss() {
    this.playTone(190, 0.1, 'triangle', 0.06, 0);
    this.playTone(145, 0.12, 'triangle', 0.05, 0.03);
  }

  playFever() {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      this.playTone(freq, 0.35, 'triangle', 0.1, i * 0.05);
    });
  }

  playStart() {
    [392.0, 523.25, 659.25].forEach((freq, i) => {
      this.playTone(freq, 0.18, 'sine', 0.1, i * 0.055);
    });
  }

  playGameOver(isPB = false) {
    if (isPB) {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
        this.playTone(freq, 0.32, 'triangle', 0.1, i * 0.07);
      });
    } else {
      [392.0, 329.63, 261.63].forEach((freq, i) => {
        this.playTone(freq, 0.25, 'sine', 0.09, i * 0.08);
      });
    }
  }

  playClick() {
    this.playTone(620, 0.05, 'sine', 0.05, 0);
  }

  // Crisp iOS liquid-glass button pop
  playPop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.032);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.065, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }
}

export const sound = new GlassAudioEngine();
