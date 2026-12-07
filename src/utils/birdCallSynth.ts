import type { SpeciesAcoustic } from '../types/species';

interface ScheduledTone {
  delay: number;
  duration: number;
  freqStart: number;
  freqEnd: number;
  type: OscillatorType;
  gain: number;
  vibratoHz?: number;
}

const PRESET_PATTERNS: Record<SpeciesAcoustic['synthPreset'], ScheduledTone[]> = {
  aguila: [
    { delay: 0.05, duration: 0.72, freqStart: 3650, freqEnd: 2450, type: 'sine', gain: 0.22, vibratoHz: 9 },
    { delay: 0.95, duration: 0.65, freqStart: 3500, freqEnd: 2300, type: 'sine', gain: 0.2, vibratoHz: 8 },
    { delay: 1.9, duration: 0.85, freqStart: 3750, freqEnd: 2180, type: 'triangle', gain: 0.16, vibratoHz: 7 },
    { delay: 3.1, duration: 0.7, freqStart: 3420, freqEnd: 2280, type: 'sine', gain: 0.18 },
  ],
  chincol: [
    { delay: 0.08, duration: 0.36, freqStart: 3250, freqEnd: 3550, type: 'sine', gain: 0.2 },
    { delay: 0.56, duration: 0.42, freqStart: 4200, freqEnd: 3980, type: 'sine', gain: 0.22 },
    { delay: 1.15, duration: 0.11, freqStart: 5100, freqEnd: 4600, type: 'sine', gain: 0.18 },
    { delay: 1.3, duration: 0.11, freqStart: 5250, freqEnd: 4650, type: 'sine', gain: 0.18 },
    { delay: 1.45, duration: 0.11, freqStart: 5150, freqEnd: 4580, type: 'sine', gain: 0.18 },
    { delay: 1.6, duration: 0.14, freqStart: 4950, freqEnd: 4400, type: 'sine', gain: 0.16 },
    { delay: 2.35, duration: 0.35, freqStart: 3280, freqEnd: 3580, type: 'sine', gain: 0.2 },
    { delay: 2.82, duration: 0.42, freqStart: 4250, freqEnd: 3960, type: 'sine', gain: 0.21 },
    { delay: 3.38, duration: 0.12, freqStart: 5180, freqEnd: 4600, type: 'sine', gain: 0.17 },
    { delay: 3.54, duration: 0.14, freqStart: 5050, freqEnd: 4520, type: 'sine', gain: 0.16 },
  ],
  chucao: [
    { delay: 0.1, duration: 0.18, freqStart: 1950, freqEnd: 1750, type: 'triangle', gain: 0.24 },
    { delay: 0.32, duration: 0.18, freqStart: 1780, freqEnd: 1580, type: 'triangle', gain: 0.24 },
    { delay: 0.54, duration: 0.2, freqStart: 1600, freqEnd: 1380, type: 'triangle', gain: 0.23 },
    { delay: 0.79, duration: 0.24, freqStart: 1420, freqEnd: 1180, type: 'triangle', gain: 0.22 },
    { delay: 1.08, duration: 0.32, freqStart: 1200, freqEnd: 980, type: 'sine', gain: 0.24 },
    { delay: 2.05, duration: 0.17, freqStart: 1920, freqEnd: 1720, type: 'triangle', gain: 0.22 },
    { delay: 2.27, duration: 0.18, freqStart: 1720, freqEnd: 1500, type: 'triangle', gain: 0.22 },
    { delay: 2.5, duration: 0.22, freqStart: 1500, freqEnd: 1260, type: 'triangle', gain: 0.22 },
    { delay: 2.78, duration: 0.36, freqStart: 1260, freqEnd: 960, type: 'sine', gain: 0.24 },
  ],
  cisne: [
    { delay: 0.15, duration: 0.68, freqStart: 920, freqEnd: 1140, type: 'sine', gain: 0.22, vibratoHz: 5 },
    { delay: 1.25, duration: 0.72, freqStart: 1080, freqEnd: 880, type: 'triangle', gain: 0.18, vibratoHz: 4 },
    { delay: 2.5, duration: 0.85, freqStart: 940, freqEnd: 1180, type: 'sine', gain: 0.2, vibratoHz: 5 },
  ],
  loica: [
    { delay: 0.1, duration: 0.55, freqStart: 2750, freqEnd: 3450, type: 'sine', gain: 0.22, vibratoHz: 6 },
    { delay: 0.78, duration: 0.42, freqStart: 3500, freqEnd: 2950, type: 'sine', gain: 0.2 },
    { delay: 1.4, duration: 0.65, freqStart: 2900, freqEnd: 3850, type: 'sine', gain: 0.22, vibratoHz: 7 },
    { delay: 2.45, duration: 0.58, freqStart: 3650, freqEnd: 2800, type: 'sine', gain: 0.2 },
    { delay: 3.18, duration: 0.52, freqStart: 3100, freqEnd: 3680, type: 'sine', gain: 0.2 },
  ],
  gaviota: [
    { delay: 0.08, duration: 0.28, freqStart: 2550, freqEnd: 2050, type: 'sawtooth', gain: 0.09 },
    { delay: 0.48, duration: 0.28, freqStart: 2680, freqEnd: 2120, type: 'sawtooth', gain: 0.09 },
    { delay: 0.92, duration: 0.36, freqStart: 2450, freqEnd: 1890, type: 'triangle', gain: 0.18 },
    { delay: 1.95, duration: 0.26, freqStart: 2620, freqEnd: 2080, type: 'sawtooth', gain: 0.08 },
    { delay: 2.38, duration: 0.4, freqStart: 2520, freqEnd: 1920, type: 'triangle', gain: 0.18 },
  ],
  queltehue: [
    { delay: 0.06, duration: 0.16, freqStart: 3200, freqEnd: 2750, type: 'triangle', gain: 0.22 },
    { delay: 0.28, duration: 0.16, freqStart: 3300, freqEnd: 2800, type: 'triangle', gain: 0.22 },
    { delay: 0.52, duration: 0.16, freqStart: 3250, freqEnd: 2750, type: 'triangle', gain: 0.22 },
    { delay: 1.15, duration: 0.18, freqStart: 3350, freqEnd: 2820, type: 'triangle', gain: 0.22 },
    { delay: 1.4, duration: 0.18, freqStart: 3280, freqEnd: 2760, type: 'triangle', gain: 0.22 },
    { delay: 2.35, duration: 0.2, freqStart: 3220, freqEnd: 2700, type: 'triangle', gain: 0.2 },
  ],
  tiuque: [
    { delay: 0.1, duration: 0.56, freqStart: 2450, freqEnd: 1580, type: 'sawtooth', gain: 0.08 },
    { delay: 1.15, duration: 0.62, freqStart: 2380, freqEnd: 1500, type: 'sawtooth', gain: 0.08 },
    { delay: 2.35, duration: 0.58, freqStart: 2420, freqEnd: 1540, type: 'triangle', gain: 0.16 },
  ],
  piden: [
    { delay: 0.1, duration: 0.22, freqStart: 1350, freqEnd: 1750, type: 'triangle', gain: 0.22 },
    { delay: 0.38, duration: 0.22, freqStart: 1550, freqEnd: 2050, type: 'triangle', gain: 0.22 },
    { delay: 0.66, duration: 0.25, freqStart: 1750, freqEnd: 2280, type: 'triangle', gain: 0.22 },
    { delay: 1.5, duration: 0.28, freqStart: 1880, freqEnd: 1450, type: 'sine', gain: 0.2 },
    { delay: 2.4, duration: 0.24, freqStart: 1520, freqEnd: 2020, type: 'triangle', gain: 0.22 },
  ],
  sietecolores: [
    { delay: 0.12, duration: 0.08, freqStart: 5400, freqEnd: 6200, type: 'sine', gain: 0.16 },
    { delay: 0.32, duration: 0.1, freqStart: 5800, freqEnd: 5100, type: 'sine', gain: 0.16 },
    { delay: 0.54, duration: 0.26, freqStart: 4800, freqEnd: 6350, type: 'sine', gain: 0.18, vibratoHz: 14 },
    { delay: 1.45, duration: 0.1, freqStart: 5500, freqEnd: 6150, type: 'sine', gain: 0.16 },
    { delay: 1.75, duration: 0.32, freqStart: 4900, freqEnd: 6250, type: 'sine', gain: 0.18, vibratoHz: 14 },
  ],
  pilpilen: [
    { delay: 0.08, duration: 0.26, freqStart: 3100, freqEnd: 3500, type: 'sine', gain: 0.22 },
    { delay: 0.44, duration: 0.24, freqStart: 3250, freqEnd: 3600, type: 'sine', gain: 0.22 },
    { delay: 0.82, duration: 0.16, freqStart: 3450, freqEnd: 3300, type: 'sine', gain: 0.2 },
    { delay: 1.04, duration: 0.16, freqStart: 3420, freqEnd: 3280, type: 'sine', gain: 0.2 },
    { delay: 1.85, duration: 0.32, freqStart: 3180, freqEnd: 3680, type: 'sine', gain: 0.22 },
  ],
  tagua: [
    { delay: 0.12, duration: 0.14, freqStart: 1580, freqEnd: 1180, type: 'triangle', gain: 0.22 },
    { delay: 0.62, duration: 0.15, freqStart: 1620, freqEnd: 1200, type: 'triangle', gain: 0.22 },
    { delay: 1.45, duration: 0.14, freqStart: 1520, freqEnd: 1150, type: 'triangle', gain: 0.22 },
    { delay: 2.25, duration: 0.18, freqStart: 1600, freqEnd: 1160, type: 'triangle', gain: 0.22 },
  ],
};

class BirdCallPlayer {
  private ctx: AudioContext | null = null;
  private activeNodes: AudioNode[] = [];
  private htmlAudio: HTMLAudioElement | null = null;
  private timerId: number | null = null;
  private rafId: number | null = null;
  private onStopCallback: (() => void) | null = null;
  private onProgressCallback: ((progress: number, durationSec?: number) => void) | null = null;
  private activeDurationSec = 4.0;
  private synthStartMs = 0;

  stop() {
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.htmlAudio) {
      try {
        this.htmlAudio.pause();
        this.htmlAudio.currentTime = 0;
      } catch {
        // Ignore audio reset errors
      }
      this.htmlAudio = null;
    }
    this.activeNodes.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already stopped audio nodes
      }
    });
    this.activeNodes = [];
    this.onProgressCallback = null;
    if (this.onStopCallback) {
      const cb = this.onStopCallback;
      this.onStopCallback = null;
      cb();
    }
  }

  seek(ratio: number) {
    const clamped = Math.max(0, Math.min(0.995, ratio));
    if (this.htmlAudio) {
      const dur =
        this.htmlAudio.duration && Number.isFinite(this.htmlAudio.duration)
          ? this.htmlAudio.duration
          : this.activeDurationSec;
      this.htmlAudio.currentTime = clamped * dur;
      this.onProgressCallback?.(clamped, dur);
      return;
    }
    if (this.ctx && this.timerId !== null) {
      this.synthStartMs = performance.now() - clamped * this.activeDurationSec * 1000;
      this.onProgressCallback?.(clamped, this.activeDurationSec);
    }
  }

  play(
    preset: SpeciesAcoustic['synthPreset'],
    durationSec: number,
    onProgress: (progress: number, durationSec?: number) => void,
    onEnded: () => void,
    audioUrl?: string
  ) {
    this.stop();
    this.onStopCallback = onEnded;
    this.onProgressCallback = onProgress;
    this.activeDurationSec = durationSec;

    if (audioUrl) {
      const audio = new Audio(audioUrl);
      this.htmlAudio = audio;
      const updateAudioProgress = () => {
        if (!this.htmlAudio) return;
        const dur = audio.duration && Number.isFinite(audio.duration) ? audio.duration : durationSec;
        onProgress(Math.min(1, audio.currentTime / dur), dur);
        if (!audio.paused && !audio.ended) {
          this.rafId = window.requestAnimationFrame(updateAudioProgress);
        }
      };
      audio.addEventListener('loadedmetadata', () => {
        if (audio.duration && Number.isFinite(audio.duration)) {
          this.activeDurationSec = audio.duration;
          onProgress(0, audio.duration);
        }
      });
      audio.addEventListener('ended', () => {
        onProgress(0);
        this.stop();
      });
      audio.addEventListener('error', () => {
        this.htmlAudio = null;
        this.playSynth(preset, durationSec, onProgress);
      });
      void audio.play().then(() => {
        this.rafId = window.requestAnimationFrame(updateAudioProgress);
      }).catch(() => {
        this.htmlAudio = null;
        this.playSynth(preset, durationSec, onProgress);
      });
      return;
    }

    this.playSynth(preset, durationSec, onProgress);
  }

  private playSynth(
    preset: SpeciesAcoustic['synthPreset'],
    durationSec: number,
    onProgress: (progress: number, durationSec?: number) => void
  ) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.stop();
      return;
    }

    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.8, now);
    master.connect(ctx.destination);
    this.activeNodes.push(master);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(6800, now);
    filter.connect(master);
    this.activeNodes.push(filter);

    const tones = PRESET_PATTERNS[preset] ?? PRESET_PATTERNS.chincol;
    for (const tone of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + tone.delay;
      const end = start + tone.duration;

      osc.type = tone.type;
      osc.frequency.setValueAtTime(tone.freqStart, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(80, tone.freqEnd), end);

      if (tone.vibratoHz) {
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.setValueAtTime(tone.vibratoHz, start);
        lfoGain.gain.setValueAtTime(36, start);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        lfo.start(start);
        lfo.stop(end);
        this.activeNodes.push(lfo, lfoGain);
      }

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(tone.gain, start + Math.min(0.04, tone.duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gain);
      gain.connect(filter);
      osc.start(start);
      osc.stop(end + 0.02);
      this.activeNodes.push(osc, gain);
    }

    this.synthStartMs = performance.now();
    const totalMs = durationSec * 1000;

    const tick = () => {
      const elapsed = performance.now() - this.synthStartMs;
      const pct = Math.min(1, elapsed / totalMs);
      onProgress(pct, durationSec);
      if (pct < 1) {
        this.rafId = window.requestAnimationFrame(tick);
      } else {
        onProgress(0, durationSec);
        this.stop();
      }
    };
    this.rafId = window.requestAnimationFrame(tick);

    this.timerId = window.setTimeout(() => {
      onProgress(0, durationSec);
      this.stop();
    }, totalMs + 120);
  }
}

export const birdCallPlayer = new BirdCallPlayer();
