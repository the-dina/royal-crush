import type { DomainEvent } from '../engine/types';

// C-major pentatonic scale across two octaves for lush cascade shimmer chords
const PENTATONIC: ReadonlyArray<number> = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  392.0,  // G4
  440.0,  // A4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
];

interface NavigatorWithAudioSession extends Navigator {
  audioSession?: { type: string };
}

// 44-byte silent WAV data URI — triggers iOS AVAudioSession Playback so Web Audio
// emits sound even when the hardware Silent switch is ON (zero external assets).
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

/**
 * Zero-asset Web Audio API synthesizer with iOS/iPhone-safe unlocking,
 * `audioSession = 'playback'` routing, recovery from `suspended`/`interrupted`
 * states, master gain + soft compressor, layered harmonic chimes,
 * noise-shaped blocker/frost/rocket SFX, sub-bass bomb booms, harp fanfares,
 * and optional light mobile haptics.
 */
export class SoundSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private primed = false;
  private htmlAudioPrimed = false;
  private enabled = true;
  private batterySaver = false;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public setBatterySaver(enabled: boolean): void {
    this.batterySaver = enabled;
  }

  /**
   * Registers passive first-gesture unlock listeners so iOS WebKit always
   * activates AudioContext on touchstart/pointerdown/click (swipes inside
   * pointermove are not treated as user activation by iOS).
   */
  public attachUnlockListeners(): () => void {
    if (typeof window === 'undefined') return () => undefined;
    const onGesture = (): void => {
      this.unlock();
    };
    window.addEventListener('touchstart', onGesture, { passive: true, capture: true });
    window.addEventListener('pointerdown', onGesture, { passive: true, capture: true });
    window.addEventListener('click', onGesture, { passive: true, capture: true });
    return () => {
      window.removeEventListener('touchstart', onGesture, { capture: true });
      window.removeEventListener('pointerdown', onGesture, { capture: true });
      window.removeEventListener('click', onGesture, { capture: true });
    };
  }

  public unlock(): void {
    if (!this.enabled || typeof window === 'undefined') return;

    // iOS 17+: route Web Audio as playback so audio works even with the side Silent switch ON
    try {
      const nav = navigator as NavigatorWithAudioSession;
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // Ignore unsupported audioSession API gracefully.
    }

    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor) {
        const ctx = new Ctor();
        const master = ctx.createGain();
        master.gain.value = 2.0;

        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -12;
        compressor.knee.value = 18;
        compressor.ratio.value = 6;
        compressor.attack.value = 0.005;
        compressor.release.value = 0.12;

        master.connect(compressor);
        compressor.connect(ctx.destination);

        this.ctx = ctx;
        this.masterGain = master;
        this.noiseBuffer = this.buildNoiseBuffer(ctx);
      }
    }

    const ctx = this.ctx;
    if (!ctx) return;

    // iOS puts AudioContext into 'interrupted' after screen lock or app switch
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => undefined);
    }

    // Trigger AVAudioSession Playback category on iOS even if Silent switch is ON
    if (!this.htmlAudioPrimed) {
      this.htmlAudioPrimed = true;
      try {
        const audio = new Audio(SILENT_WAV_DATA_URI);
        audio.setAttribute('playsinline', '');
        audio.volume = 0.01;
        void audio.play().catch(() => {
          this.htmlAudioPrimed = false;
        });
      } catch {
        this.htmlAudioPrimed = false;
      }
    }

    // Play a 1-sample silent buffer once to satisfy older WebKit unlock requirements
    if (!this.primed) {
      try {
        const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
        this.primed = true;
      } catch {
        // Ignore if context is not yet ready; next gesture will retry.
      }
    }
  }

  public playEvents(events: ReadonlyArray<DomainEvent>): void {
    if (!this.enabled) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;

    if (ctx.state !== 'running') {
      void ctx
        .resume()
        .then(() => {
          this.scheduleEvents(ctx, events);
        })
        .catch(() => undefined);
      return;
    }

    this.scheduleEvents(ctx, events);
  }

  private scheduleEvents(ctx: AudioContext, events: ReadonlyArray<DomainEvent>): void {
    const now = ctx.currentTime;
    let playedMatch = false;
    let playedCrate = false;
    let playedFrost = false;
    let playedChain = false;

    for (const ev of events) {
      if (ev.type === 'Swapped') {
        this.noiseBurst(ctx, 1800, 900, 0.06, 'bandpass', 0.04, now);
      } else if (ev.type === 'InvalidSwap') {
        this.tone(ctx, 170, 125, 0.09, 'triangle', 0.08, now);
        this.tone(ctx, 145, 105, 0.11, 'triangle', 0.07, now + 0.09);
      } else if (ev.type === 'Matched' && !playedMatch) {
        playedMatch = true;
        this.playMatchChord(ctx, ev.cascade, now);
      } else if (ev.type === 'SpecialCreated') {
        const arp = [523.25, 659.25, 987.77];
        arp.forEach((f, i) => {
          this.tone(ctx, f, f * 1.01, 0.22, 'triangle', 0.09, now + 0.03 + i * 0.055);
        });
      } else if (ev.type === 'SpecialActivated') {
        this.playSpecialSfx(ctx, ev.special, now);
        if (ev.special === 'bomb' || ev.special === 'disco') {
          this.haptic(18);
        }
      } else if (ev.type === 'ComboActivated') {
        this.playComboSfx(ctx, ev.combo, now);
        this.haptic([18, 30, 26]);
      } else if (ev.type === 'BlockerDamaged' && !playedCrate) {
        playedCrate = true;
        if (ev.blockerType === 'crate') {
          this.noiseBurst(ctx, 900, 320, 0.11, 'bandpass', 0.085, now + 0.02);
          this.tone(ctx, 190, 90, 0.09, 'triangle', 0.07, now + 0.02);
        } else {
          // Metallic royal shield clang
          this.tone(ctx, 880, 740, 0.14, 'square', 0.04, now + 0.02);
          this.tone(ctx, 1320, 1180, 0.16, 'triangle', 0.055, now + 0.02);
        }
      } else if (ev.type === 'FrostCleared' && !playedFrost) {
        playedFrost = true;
        this.noiseBurst(ctx, 4200, 2200, 0.12, 'highpass', 0.06, now + 0.02);
        this.tone(ctx, 1318, 1760, 0.11, 'sine', 0.06, now + 0.02);
        this.tone(ctx, 1568, 2093, 0.12, 'sine', 0.045, now + 0.05);
      } else if (ev.type === 'ChainBroken' && !playedChain) {
        playedChain = true;
        this.tone(ctx, 1480, 980, 0.08, 'triangle', 0.06, now + 0.01);
        this.tone(ctx, 2093, 1568, 0.14, 'sine', 0.06, now + 0.04);
      } else if (ev.type === 'CrownCollected') {
        const gliss = [587.33, 739.99, 880.0, 1174.66];
        gliss.forEach((f, i) => {
          this.tone(ctx, f, f * 1.015, 0.24, 'triangle', 0.095, now + i * 0.065);
        });
        this.haptic(14);
      } else if (ev.type === 'LevelWon') {
        this.playVictoryFanfare(ctx, now + 0.08);
        this.haptic([20, 40, 20, 40, 40]);
      } else if (ev.type === 'LevelLost') {
        this.tone(ctx, 349.23, 329.63, 0.28, 'triangle', 0.085, now);
        this.tone(ctx, 311.13, 261.63, 0.42, 'triangle', 0.09, now + 0.24);
      }
    }
  }

  public playCastleRestore(): void {
    if (!this.enabled) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    const play = (): void => {
      const now = ctx.currentTime;
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((f, i) => {
        this.tone(ctx, f, f * 1.01, 0.34, 'triangle', 0.085, now + i * 0.075);
        this.tone(ctx, f * 2, f * 2, 0.2, 'sine', 0.03, now + i * 0.075 + 0.01);
      });
    };
    if (ctx.state !== 'running') {
      void ctx.resume().then(play).catch(() => undefined);
    } else {
      play();
    }
    this.haptic(16);
  }

  public playClick(): void {
    if (!this.enabled) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    const play = (): void => {
      this.tone(ctx, 560, 680, 0.055, 'sine', 0.045, ctx.currentTime);
    };
    if (ctx.state !== 'running') {
      void ctx.resume().then(play).catch(() => undefined);
    } else {
      play();
    }
  }

  private getOutput(ctx: AudioContext): AudioNode {
    return this.masterGain ?? ctx.destination;
  }

  private playMatchChord(ctx: AudioContext, cascade: number, now: number): void {
    const idx = Math.min(PENTATONIC.length - 1, Math.max(0, cascade - 1));
    const root = PENTATONIC[idx] ?? 392;
    this.tone(ctx, root, root * 1.02, 0.19, 'sine', 0.1, now);
    this.tone(ctx, root * 1.5, root * 1.51, 0.17, 'triangle', 0.055, now + 0.02);
    if (cascade >= 2) {
      this.tone(ctx, root * 2, root * 2.02, 0.22, 'sine', 0.05, now + 0.04);
    }
  }

  private playSpecialSfx(ctx: AudioContext, special: string, now: number): void {
    if (special === 'rocket_h' || special === 'rocket_v') {
      this.noiseBurst(ctx, 2600, 620, 0.26, 'bandpass', 0.1, now);
      this.tone(ctx, 420, 1280, 0.2, 'sine', 0.075, now);
    } else if (special === 'bomb') {
      this.tone(ctx, 132, 36, 0.3, 'sine', 0.18, now);
      this.noiseBurst(ctx, 680, 140, 0.3, 'lowpass', 0.14, now);
    } else if (special === 'propeller') {
      [0, 0.07, 0.14].forEach((offset, i) => {
        this.tone(ctx, 360 + i * 110, 560 + i * 140, 0.11, 'triangle', 0.07, now + offset);
      });
    } else {
      // Prismatic disco arpeggio
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      notes.forEach((f, i) => {
        this.tone(ctx, f, f * 1.03, 0.22, 'sine', 0.068, now + i * 0.04);
      });
    }
  }

  private playComboSfx(ctx: AudioContext, combo: string, now: number): void {
    this.tone(ctx, 145, 34, 0.38, 'sine', 0.2, now);
    this.noiseBurst(ctx, 1800, 220, 0.34, 'lowpass', 0.15, now);
    if (combo.startsWith('disco_')) {
      const shimmer = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093];
      shimmer.forEach((f, i) => {
        this.tone(ctx, f, f * 1.02, 0.26, 'triangle', 0.065, now + 0.03 + i * 0.04);
      });
    } else {
      this.tone(ctx, 392, 988, 0.26, 'triangle', 0.085, now + 0.04);
    }
  }

  private playVictoryFanfare(ctx: AudioContext, start: number): void {
    const seq: ReadonlyArray<readonly [number, number, number]> = [
      [523.25, 0, 0.18],
      [659.25, 0.11, 0.18],
      [783.99, 0.22, 0.2],
      [1046.5, 0.35, 0.55],
    ];
    for (const [freq, offset, dur] of seq) {
      this.tone(ctx, freq, freq * 1.005, dur, 'triangle', 0.11, start + offset);
      this.tone(ctx, freq * 0.5, freq * 0.5, dur, 'sine', 0.055, start + offset);
    }
    this.tone(ctx, 1318.5, 1318.5, 0.55, 'sine', 0.055, start + 0.35);
    this.tone(ctx, 1567.98, 1567.98, 0.55, 'sine', 0.05, start + 0.38);
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.4);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private noiseBurst(
    ctx: AudioContext,
    startFreq: number,
    endFreq: number,
    duration: number,
    filterType: BiquadFilterType,
    volume: number,
    startTime: number
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(startFreq, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFreq), startTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutput(ctx));
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  private tone(
    ctx: AudioContext,
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTime: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.getOutput(ctx));
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private haptic(pattern: number | number[]): void {
    if (this.batterySaver || !this.enabled || typeof navigator === 'undefined') return;
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // Ignore unsupported vibration APIs gracefully.
    }
  }
}
