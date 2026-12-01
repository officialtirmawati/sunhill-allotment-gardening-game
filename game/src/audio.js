// All sound in Sunhill Allotment is made with WebAudio — no audio files.
// Little blips and swooshes for planting, watering, harvesting and coins,
// plus a soft pentatonic garden tune while you play.

export class GardenAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = null;
    this.musicNote = 0;
  }

  ensure() {
    if (!this.ctx) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioContext();
      } catch (err) {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone(freq, dur, type = 'sine', vol = 0.08, delay = 0) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      const start = ctx.currentTime + delay;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(vol, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.05);
    } catch (err) {
      // Sound is garnish; a failed blip must never break the game.
    }
  }

  noise(dur = 0.35, vol = 0.05) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const length = Math.floor(ctx.sampleRate * dur);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = vol;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1800;
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
    } catch (err) {
      // Sound is garnish; a failed swoosh must never break the game.
    }
  }

  click() { this.tone(620, 0.06, 'sine', 0.04); }
  plant() { this.tone(180, 0.12, 'triangle', 0.09); this.tone(120, 0.16, 'sine', 0.06, 0.05); }
  water() { this.noise(0.4, 0.05); this.tone(880, 0.2, 'sine', 0.02, 0.1); }
  harvest() { [523, 659, 784].forEach((freq, i) => this.tone(freq, 0.16, 'sine', 0.07, i * 0.07)); }
  coin() { this.tone(988, 0.1, 'square', 0.035); this.tone(1319, 0.2, 'square', 0.035, 0.08); }
  chime() { [392, 523, 659, 784].forEach((freq, i) => this.tone(freq, 0.25, 'sine', 0.06, i * 0.09)); }
  error() { this.tone(140, 0.2, 'sawtooth', 0.045); }
  weed() { this.tone(300, 0.1, 'triangle', 0.06); this.tone(220, 0.12, 'triangle', 0.06, 0.07); }

  startMusic() {
    if (this.musicTimer || this.muted) return;
    const scale = [262, 294, 330, 392, 440, 523, 587, 659];
    const pattern = [0, 2, 4, 7, 4, 2, 5, 3, 0, 2, 4, 5, 7, 5, 4, 2];
    this.musicTimer = setInterval(() => {
      if (this.muted) return;
      const freq = scale[pattern[this.musicNote % pattern.length]];
      this.tone(freq, 0.5, 'sine', 0.022);
      this.musicNote += 1;
    }, 460);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.stopMusic();
    return this.muted;
  }
}
