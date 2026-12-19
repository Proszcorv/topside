/**
 * All sound is synthesized with the Web Audio API: no audio files.
 * Effects are short envelopes on oscillators and noise. The music is an
 * epic, driving minor theme on a factory floor: an overdriven bass
 * ostinato, anvil and pipe percussion, strings and a brass lead. It is
 * gritty in Zaun, turns brighter with clockwork bells above the border,
 * and drives harder (`setIntensity`) as an endless run speeds up.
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
 * The theme: an epic, driving minor loop in D (i - VI - VII - V), like a
 * game's main theme on a factory floor. Each bar is a chord root (MIDI),
 * its chord tones, and a brass melody of eight eighth notes (null = rest,
 * numbers are MIDI notes). Zaun plays it gritty; above the border it moves
 * to the brighter, hopeful version (VI - III - VII - i).
 */
type Bar = { root: number; chord: readonly number[]; lead: readonly (number | null)[] };

const ZAUN: readonly Bar[] = [
  { root: 38, chord: [0, 3, 7], lead: [74, null, 69, null, 74, 76, 77, null] }, // Dm
  { root: 34, chord: [0, 4, 7], lead: [77, null, 76, 74, 72, null, 74, null] }, // Bb
  { root: 36, chord: [0, 4, 7], lead: [76, null, 72, null, 67, null, 72, 76] }, // C
  { root: 33, chord: [0, 4, 7], lead: [81, null, 79, null, 76, null, 73, null] }, // A
];

const PILTOVER: readonly Bar[] = [
  { root: 34, chord: [0, 4, 7], lead: [77, null, 81, null, 82, null, 81, 77] }, // Bb
  { root: 41, chord: [0, 4, 7], lead: [81, null, 77, null, 72, null, 77, null] }, // F
  { root: 36, chord: [0, 4, 7], lead: [79, null, 76, 79, 84, null, 83, null] }, // C
  { root: 38, chord: [0, 3, 7], lead: [81, null, null, 77, 74, null, null, null] }, // Dm
];

/** Bass ostinato in eighths, as semitones over the root (a piston that never stops). */
const BASS = [0, 0, 12, 0, 7, 0, 12, 10] as const;

const BPM = 112;
const STEP = 60 / BPM / 2; // eighth notes
const STEPS_PER_BAR = 8;

/** Background music level, kept well under the effects. */
const MUSIC_LEVEL = 0.14;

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
  /** 0: calm … 1: frantic (endless sinking fast): adds drums and hats. */
  private intensity = 0;
  private drive!: WaveShaperNode;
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
    this.musicFilter.frequency.value = 2200;
    // a soft overdrive for the bass and brass: Zaun's grit
    this.drive = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 2.5) / Math.tanh(2.5);
    }
    this.drive.curve = curve;
    this.drive.connect(this.musicFilter);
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
    if (this.ctx) this.musicFilter.frequency.setTargetAtTime(1800 + 3200 * this.height, this.ctx.currentTime, 0.8);
  }

  /** 0-1: how hard the music drives (endless raises it as the ship sinks faster). */
  setIntensity(k: number): void {
    this.intensity = Math.max(0, Math.min(1, k));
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

  /** A name with no data for the question: two low buzzes. */
  nope(): void {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime;
    this.tone(150, t, 0.07, { type: 'square', vol: 0.1 });
    this.tone(120, t + 0.09, 0.09, { type: 'square', vol: 0.1 });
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
    this.musicBus.gain.setTargetAtTime(MUSIC_LEVEL, this.ctx.currentTime, 0.6);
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

  /** A noise burst through a filter (drums, steam). */
  private burst(t: number, dur: number, vol: number, freq: number, q: number, type: BiquadFilterType, bus: AudioNode): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(bus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private kick(t: number, vol: number): void {
    this.tone(130, t, 0.22, { type: 'sine', vol, to: 42, bus: this.musicFilter });
  }

  /** An anvil / pipe hit: Zaun's percussion. */
  private clank(t: number, vol: number): void {
    this.burst(t, 0.09, vol, 2600, 9, 'bandpass', this.musicFilter);
    this.tone(hz(88), t, 0.12, { type: 'square', vol: vol * 0.25, bus: this.musicFilter });
    this.tone(hz(95), t, 0.08, { type: 'square', vol: vol * 0.15, bus: this.musicFilter });
  }

  private snare(t: number, vol: number): void {
    this.burst(t, 0.16, vol, 1900, 0.8, 'bandpass', this.musicFilter);
    this.tone(190, t, 0.08, { type: 'triangle', vol: vol * 0.6, to: 140, bus: this.musicFilter });
  }

  private note(step: number, t: number): void {
    const bars = this.height > 0.5 ? PILTOVER : ZAUN;
    const barNo = Math.floor(step / STEPS_PER_BAR);
    const bar = bars[barNo % bars.length];
    const s = step % STEPS_PER_BAR;
    // sections of 8 bars: an intro half (bass + drums), then the theme
    const theme = barNo % 16 >= 4;
    const k = this.intensity;
    const bus = this.musicFilter;

    // bass ostinato, through the overdrive
    this.tone(hz(bar.root + BASS[s]), t, STEP * 0.85, { type: 'sawtooth', vol: 0.13, bus: this.drive });
    this.tone(hz(bar.root - 12 + BASS[s]), t, STEP * 0.85, { type: 'square', vol: 0.06, bus: this.drive });

    // drums: kick on 1 and the "and" of 2, snare on 2 and 4, anvil hits on top
    if (s === 0 || s === 3 || (k > 0.5 && s === 5)) this.kick(t, 0.5);
    if (s === 2 || s === 6) this.snare(t, 0.16 + 0.1 * k);
    if (s === 7 || (barNo % 2 === 1 && s === 5)) this.clank(t, 0.1);
    // steam hats: eighths, sixteenths once things get urgent
    this.burst(t, 0.04, 0.025 + 0.02 * k, 7500, 1, 'highpass', bus);
    if (k > 0.35) this.burst(t + STEP / 2, 0.03, 0.02 + 0.02 * k, 8000, 1, 'highpass', bus);

    // strings: the chord held through the bar, two detuned saws per note
    if (s === 0) {
      for (const n of bar.chord) {
        for (const d of [-6, 6]) {
          const o = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          o.type = 'sawtooth';
          o.frequency.value = hz(bar.root + 24 + n);
          o.detune.value = d;
          const len = STEP * STEPS_PER_BAR;
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.018, t + 0.25);
          g.gain.setValueAtTime(0.018, t + len - 0.15);
          g.gain.linearRampToValueAtTime(0, t + len);
          o.connect(g).connect(bus);
          o.start(t);
          o.stop(t + len + 0.05);
        }
      }
    }

    // brass lead: the theme, a little overdriven
    const n = bar.lead[s];
    if (theme && n !== null) {
      const len = bar.lead[(s + 1) % STEPS_PER_BAR] === null ? STEP * 1.8 : STEP * 0.9;
      this.tone(hz(n - 12), t, len, { type: 'sawtooth', vol: 0.07, attack: 0.03, bus: this.drive });
      this.tone(hz(n), t, len, { type: 'square', vol: 0.03, attack: 0.03, bus });
    }

    // Piltover: clockwork bells answering the theme
    if (this.height > 0.5 && (s === 1 || s === 5)) {
      const bell = bar.root + 48 + bar.chord[(barNo + s) % bar.chord.length];
      this.tone(hz(bell), t, 0.5, { type: 'triangle', vol: 0.045, bus });
      this.tone(hz(bell + 12), t, 0.3, { type: 'sine', vol: 0.02, bus });
    }
  }
}

export const sound = new Sound();
