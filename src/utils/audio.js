// Full Procedural Web Audio API Engine — zero external audio assets
// Strict node/loop cleanup on pause, restart, exit, and mode switch.

class GlassAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.musicVolume = 0.65;
    this.sfxVolume = 0.85;

    this.sfxGain = null;
    this.musicGain = null;

    this.ambientNodes = null;
    this.rhythmTimer = null;
    this.rhythmStep = 0;
    this.bossIntensity = false;
  }

  ensureContext() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.enabled ? this.sfxVolume : 0;
      this.musicGain.gain.value = this.enabled ? this.musicVolume : 0;
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.stopAllLoops();
    }
    this.syncGains();
  }

  setMusicVolume(vol) {
    this.musicVolume = Math.min(1, Math.max(0, Number(vol) || 0));
    this.syncGains();
  }

  setSfxVolume(vol) {
    this.sfxVolume = Math.min(1, Math.max(0, Number(vol) || 0));
    this.syncGains();
  }

  syncGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.enabled ? this.sfxVolume : 0, now, 0.02);
    }
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.enabled ? this.musicVolume : 0, now, 0.04);
    }
  }

  playTone(freq, duration = 0.16, type = 'sine', volume = 0.14, delay = 0, target = 'sfx') {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const dest = target === 'music' ? this.musicGain : this.sfxGain;
    if (!dest) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  playPop() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.032);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.075, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playClick() {
    this.playTone(620, 0.05, 'sine', 0.06, 0);
  }

  playHit(combo = 1, kind = 'crystal', fever = false, timing = 'GOOD') {
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const idx = Math.min(scale.length - 1, Math.max(0, combo % scale.length));
    const timingBoost = timing === 'PERFECT' ? 1.12 : timing === 'GREAT' ? 1.04 : 1;
    const octaveBoost = (combo >= 12 || fever ? 1.25 : 1) * timingBoost;
    const base = scale[idx] * octaveBoost;

    if (kind === 'gold' || kind === 'chrono') {
      this.playTone(base, 0.2, 'triangle', 0.14, 0);
      this.playTone(base * 1.25, 0.22, 'sine', 0.13, 0.045);
      this.playTone(base * 1.5, 0.3, 'sine', 0.12, 0.09);
      return;
    }

    if (kind === 'echo' || kind === 'nova') {
      this.playTone(base, 0.18, 'triangle', 0.13, 0);
      this.playTone(base * 1.5, 0.24, 'sine', 0.12, 0.04);
      return;
    }

    this.playTone(base, 0.16, 'sine', 0.13, 0);
    if (timing === 'PERFECT') {
      this.playTone(base * 2, 0.13, 'triangle', 0.07, 0.015);
    }
  }

  playFusion() {
    [523.25, 659.25, 987.77, 1318.5].forEach((freq, i) => {
      this.playTone(freq, 0.28, 'triangle', 0.12, i * 0.045);
    });
  }

  playEvolution(tier = 1) {
    const base = 392 + tier * 110;
    this.playTone(base, 0.15, 'sine', 0.09, 0);
    this.playTone(base * 1.5, 0.2, 'triangle', 0.09, 0.05);
  }

  playBossHit() {
    this.playTone(140, 0.14, 'sawtooth', 0.11, 0);
    this.playTone(280, 0.12, 'triangle', 0.1, 0.02);
  }

  playBossDefeat() {
    [392.0, 493.88, 587.33, 783.99, 1046.5].forEach((freq, i) => {
      this.playTone(freq, 0.34, 'triangle', 0.13, i * 0.06);
    });
  }

  playEventBanner() {
    this.playTone(440, 0.14, 'sine', 0.09, 0);
    this.playTone(660, 0.22, 'triangle', 0.1, 0.06);
  }

  playAchievement() {
    [587.33, 739.99, 880.0, 1174.66].forEach((freq, i) => {
      this.playTone(freq, 0.26, 'sine', 0.11, i * 0.055);
    });
  }

  playVoid() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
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
    gain.connect(this.sfxGain);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playMiss() {
    this.playTone(190, 0.1, 'triangle', 0.065, 0);
    this.playTone(145, 0.12, 'triangle', 0.055, 0.03);
  }

  playFever() {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      this.playTone(freq, 0.35, 'triangle', 0.11, i * 0.05);
    });
  }

  playStart() {
    [392.0, 523.25, 659.25].forEach((freq, i) => {
      this.playTone(freq, 0.18, 'sine', 0.11, i * 0.055);
    });
  }

  playGameOver(isPB = false) {
    if (isPB) {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
        this.playTone(freq, 0.32, 'triangle', 0.11, i * 0.07);
      });
    } else {
      [392.0, 329.63, 261.63].forEach((freq, i) => {
        this.playTone(freq, 0.25, 'sine', 0.09, i * 0.08);
      });
    }
  }

  // Subtle toggleable ambient synth pad
  startAmbient() {
    if (!this.enabled || this.musicVolume <= 0.01 || this.ambientNodes) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.bossIntensity ? 640 : 420;

    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    padGain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.8);

    const freqs = this.bossIntensity ? [110, 164.81, 220] : [130.81, 196.0, 246.94];
    const oscs = freqs.map((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      osc.connect(filter);
      osc.start();
      return osc;
    });

    filter.connect(padGain);
    padGain.connect(this.musicGain);
    this.ambientNodes = { oscs, filter, padGain };
  }

  setBossIntensity(active) {
    this.bossIntensity = Boolean(active);
    if (!this.ambientNodes || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.ambientNodes.filter.frequency.setTargetAtTime(
      this.bossIntensity ? 720 : 420,
      now,
      0.25
    );
  }

  stopAmbient() {
    if (!this.ambientNodes) return;
    const { oscs, padGain, filter } = this.ambientNodes;
    this.ambientNodes = null;
    try {
      const now = this.ctx?.currentTime || 0;
      padGain.gain.setTargetAtTime(0.0001, now, 0.05);
      setTimeout(() => {
        oscs.forEach((o) => {
          try {
            o.stop();
            o.disconnect();
          } catch {
            // ignore
          }
        });
        try {
          filter.disconnect();
          padGain.disconnect();
        } catch {
          // ignore
        }
      }, 120);
    } catch {
      // ignore
    }
  }

  // Rhythm Rush BPM percussion/metronome pulse
  startRhythmPulse(bpm = 120) {
    this.stopRhythmPulse();
    if (!this.enabled) return;
    const intervalMs = Math.max(220, Math.round(60000 / bpm));
    this.rhythmStep = 0;

    const tick = () => {
      if (!this.enabled) return;
      const step = this.rhythmStep % 4;
      this.rhythmStep += 1;
      if (step === 0) {
        this.playTone(130, 0.09, 'triangle', 0.14, 0, 'music');
        this.playTone(880, 0.05, 'sine', 0.05, 0, 'music');
      } else {
        this.playTone(580, 0.04, 'sine', 0.035, 0, 'music');
      }
    };

    tick();
    this.rhythmTimer = setInterval(tick, intervalMs);
  }

  stopRhythmPulse() {
    if (this.rhythmTimer) {
      clearInterval(this.rhythmTimer);
      this.rhythmTimer = null;
    }
  }

  stopAllLoops() {
    this.bossIntensity = false;
    this.stopAmbient();
    this.stopRhythmPulse();
  }
}

export const sound = new GlassAudioEngine();
