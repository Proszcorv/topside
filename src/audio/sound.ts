/**
 * All sound is synthesized with the Web Audio API: no audio files.
 * Effects are short envelopes on oscillators and noise; the music is a
 * small generative loop (bass, arpeggio, pad) that turns from a minor
 * Zaun mood to a brighter Piltover one as the ship climbs.
 *
 * Browsers only allow audio after a user gesture, so the context is made
 * on the first pointer or key press (`unlock`).
 */
import type { Band } from '../game/types';

const PREFS_KEY = 'leghajo:audio';

export interface AudioPrefs {
  music: boolean;
  sfx: boolean;
}

function loadPrefs(): AudioPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as Partial<AudioPrefs> | null;
    return { music: p?.music ?? true, sfx: p?.sfx ?? true };
  } catch {
    return { music: true, sfx: true };
  }
}

function savePrefs(p: AudioPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    // no storage: the choice lasts until reload
  }
}

/** MIDI note number to Hz. */
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

/**
 * Chord progressions (root MIDI note + chord tones as semitones).
 * Low: a minor, smoky Zaun loop. High: the same pulse, brighter, for Piltover and the sky.
 */
const PROGRESSIONS = {
  low: [
    [45, [0, 3, 7, 10]], // Am7
    [41, [0, 4, 7, 11]], // Fmaj7
    [43, [0, 4, 7, 10]], // G7
    [40, [0, 3, 7, 10]], // Em7
  ],
  high: [
    [48, [0, 4, 7, 11]], // Cmaj7
    [45, [0, 3, 7, 10]], // Am7
    [41, [0, 4, 7, 14]], // Fadd9
    [43, [0, 4, 7, 9]], // G6
  ],
} as const;

const BPM = 92;
const STEP = 60 / BPM / 2; // eighth notes
const STEPS_PER_CHORD = 8;

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private musicFilter!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private prefs = loadPrefs();
  private step = 0;
  private nextTime = 0;
  private timer = 0;
  /** 0: deep in Zaun … 1: above Piltover (sets the progression and brightness). */
  private height = 0;
  private listeners: ((p: AudioPrefs) => void)[] = [];

  get settings(): AudioPrefs {
    return { ...this.prefs };
  }

  onChange(fn: (p: AudioPrefs) => void): void {
    this.listeners.push(fn);
  }

  /** Create the audio context on the first user gesture. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.prefs.sfx ? 0.55 : 0;
    this.sfxBus.connect(this.master);
    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 1400;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0;
    this.musicFilter.connect(this.musicBus);
    this.musicBus.connect(this.master);

    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
    if (this.prefs.music) this.startMusic();
  }

  toggle(which: keyof AudioPrefs): void {
    this.prefs[which] = !this.prefs[which];
    savePrefs(this.prefs);
    if (this.ctx) {
      const t = this.ctx.currentTime;
      if (which === 'sfx') this.sfxBus.gain.setTargetAtTime(this.prefs.sfx ? 0.55 : 0, t, 0.02);
      if (which === 'music') {
        if (this.prefs.music) this.startMusic();
        else this.stopMusic();
      }
    } else {
      this.unlock();
    }
    for (const fn of this.listeners) fn(this.settings);
  }

  /** Altitude in meters; the music follows it. */
  setAltitude(m: number): void {
    this.height = Math.max(0, Math.min(1, (m - 300) / 1200));
    if (this.ctx) this.musicFilter.frequency.setTargetAtTime(900 + 2600 * this.height, this.ctx.currentTime, 0.8);
  }

  // ------------------------------------------------------------ effects

  private tone(freq: number, at: number, dur: number, opts: { type?: OscillatorType; vol?: number; to?: number; bus?: AudioNode; attack?: number } = {}): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = opts.type ?? 'square';
    o.frequency.setValueAtTime(freq, at);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, at + dur);
    const vol = opts.vol ?? 0.2;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + (opts.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(opts.bus ?? this.sfxBus);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  private hiss(at: number, dur: number, opts: { vol?: number; freq?: number; q?: number; type?: BiquadFilterType; to?: number } = {}): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = opts.type ?? 'bandpass';
    f.frequency.setValueAtTime(opts.freq ?? 1200, at);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, at + dur);
    f.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(opts.vol ?? 0.2, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(at, Math.random() * 0.5);
    src.stop(at + dur + 0.05);
  }

  private ready(): boolean {
    return !!this.ctx && this.prefs.sfx;
  }

  /** A soft tick for typing in or moving through suggestions. */
  click(): void {
    if (!this.ready()) return;
    this.tone(1800, this.ctx!.currentTime, 0.03, { type: 'square', vol: 0.05 });
  }

  /** The answer is locked in: a brass valve clunk. */
  submit(): void {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime;
    this.tone(220, t, 0.08, { type: 'square', vol: 0.12, to: 140 });
    this.hiss(t, 0.12, { freq: 3000, vol: 0.08 });
  }

  /** Last seconds on the pressure gauge. */
  tick(urgent: boolean): void {
    if (!this.ready()) return;
    this.tone(urgent ? 1320 : 990, this.ctx!.currentTime, 0.05, { type: 'triangle', vol: 0.12 });
  }

  /** The sound of an answer's result. */
  band(band: Band, combo: number): void {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.02;
    const up = (notes: number[], step: number, type: OscillatorType, vol: number) =>
      notes.forEach((n, i) => this.tone(hz(n), t + i * step, 0.35, { type, vol }));
    // a combo lifts the whole jingle a little
    const k = Math.min(5, Math.max(0, combo - 1));
    switch (band) {
      case 'perfect':
        up([72 + k, 76 + k, 79 + k, 84 + k, 88 + k], 0.07, 'square', 0.12);
        up([84 + k, 88 + k, 91 + k, 96 + k], 0.07, 'triangle', 0.1);
        for (let i = 0; i < 8; i++) this.tone(hz(96 + ((i * 5) % 12)), t + 0.35 + i * 0.05, 0.15, { type: 'sine', vol: 0.06 });
        this.hiss(t, 0.6, { freq: 6000, vol: 0.05, type: 'highpass' });
        break;
      case 'great':
        up([72 + k, 76 + k, 79 + k, 84 + k], 0.06, 'square', 0.11);
        break;
      case 'good':
        up([72 + k, 76 + k, 79 + k], 0.07, 'square', 0.1);
        break;
      case 'ok':
        up([67, 72], 0.08, 'triangle', 0.14);
        break;
      case 'bad':
        this.tone(160, t, 0.25, { type: 'sawtooth', vol: 0.1, to: 90 });
        this.hiss(t, 0.45, { freq: 500, vol: 0.12, to: 200 });
        break;
      case 'miss':
        // the engine coughs: sputters, then a falling whine
        for (let i = 0; i < 3; i++) {
          this.hiss(t + i * 0.13, 0.1, { freq: 300, vol: 0.25, q: 0.7 });
          this.tone(70, t + i * 0.13, 0.09, { type: 'square', vol: 0.12 });
        }
        this.tone(500, t + 0.4, 0.8, { type: 'sawtooth', vol: 0.06, to: 80 });
        break;
    }
  }

  /** Steam whistle as the ship casts off. */
  whistle(): void {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime;
    this.tone(hz(74), t, 0.9, { type: 'triangle', vol: 0.09, attack: 0.08 });
    this.tone(hz(78), t, 0.9, { type: 'triangle', vol: 0.06, attack: 0.08 });
    this.hiss(t, 1, { freq: 2400, vol: 0.06, q: 3 });
  }

  /** The ship goes under in the sludge. */
  sink(): void {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime;
    this.tone(300, t, 1.6, { type: 'sawtooth', vol: 0.08, to: 40 });
    for (let i = 0; i < 6; i++) this.tone(hz(40 + ((i * 7) % 15)), t + 0.8 + i * 0.18, 0.12, { type: 'sine', vol: 0.12, to: hz(52 + ((i * 7) % 15)) });
    this.hiss(t + 0.6, 1.5, { freq: 400, vol: 0.18, type: 'lowpass', to: 120 });
  }

  // ------------------------------------------------------------ music

  private startMusic(): void {
    if (!this.ctx || this.timer) return;
    this.musicBus.gain.setTargetAtTime(0.22, this.ctx.currentTime, 0.6);
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 50);
  }

  private stopMusic(): void {
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
    clearInterval(this.timer);
    this.timer = 0;
  }

  /** Schedule notes a little ahead so timers never make the music stumble. */
  private schedule(): void {
    const ctx = this.ctx!;
    while (this.nextTime < ctx.currentTime + 0.2) {
      this.note(this.step, this.nextTime);
      this.nextTime += STEP;
      this.step++;
    }
  }

  private note(step: number, t: number): void {
    const prog = this.height > 0.5 ? PROGRESSIONS.high : PROGRESSIONS.low;
    const [root, tones] = prog[Math.floor(step / STEPS_PER_CHORD) % prog.length];
    const s = step % STEPS_PER_CHORD;
    const bus = this.musicFilter;

    // bass: root on 1 and the fifth on the off-beat, like a slow piston
    if (s === 0 || s === 4) this.tone(hz(root - 12 + (s === 4 ? 7 : 0)), t, STEP * 3, { type: 'triangle', vol: 0.32, bus });
    // pad: the chord at the start of each bar, soft and long
    if (s === 0) for (const n of tones) this.tone(hz(root + 12 + n), t, STEP * STEPS_PER_CHORD, { type: 'sine', vol: 0.05, attack: 0.4, bus });
    // arpeggio: up and down the chord, brighter (an octave up) as the ship climbs
    const pattern = [0, 1, 2, 3, 2, 1, 2, 3];
    const lift = this.height > 0.75 ? 24 : 12;
    if (step % 32 < 28 || this.height > 0.25) this.tone(hz(root + lift + tones[pattern[s]]), t, STEP * 0.9, { type: 'square', vol: 0.035, bus });
    // a hissing steam "hat" on the off-beats
    if (s % 2 === 1) {
      const src = this.ctx!.createBufferSource();
      src.buffer = this.noise;
      const f = this.ctx!.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 7000;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.03, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      src.connect(f).connect(g).connect(bus);
      src.start(t, Math.random() * 0.5);
      src.stop(t + 0.06);
    }
  }
}

export const sound = new Sound();
