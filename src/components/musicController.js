import { gsap } from 'gsap';

/**
 * Persistent background music & delicate Web Audio bloom chimes.
 * - Automatically checks `audio.src` (`public/audio/background-music.mp3`) first
 *   so dropping a custom MP3 works without touching JS.
 * - Gracefully falls back to `audio.fallbackSrc` (`background-music.m4a`).
 * - Never autoplays before user gesture; fades smoothly across scene changes.
 */

export class MusicController {
  constructor(config) {
    this.config = config;
    this.volume = config.defaultVolume ?? 0.42;
    this.isPlaying = false;
    this.isMuted = false;
    this.hasStarted = false;
    this.audio = null;
    this.audioCtx = null;
    this.usingSynthFallback = false;
    this.synthGain = null;
    this.synthTimer = null;
    this.fadeTween = null;
    this.listeners = new Set();
    this._currentGain = 0;

    this._initElement();
  }

  _resolveUrl(relPath) {
    const base = import.meta.env.BASE_URL || './';
    const cleanBase = base.endsWith('/') ? base : `${base}/`;
    const cleanRel = relPath.startsWith('/') ? relPath.slice(1) : relPath;
    return `${cleanBase}${cleanRel}`;
  }

  _initElement() {
    const audio = new Audio();
    audio.loop = true;
    audio.preload = 'metadata';
    audio.volume = 0;
    audio.crossOrigin = 'anonymous';
    this.audio = audio;

    const primaryUrl = this._resolveUrl(this.config.src);
    const fallbackUrl = this.config.fallbackSrc
      ? this._resolveUrl(this.config.fallbackSrc)
      : null;

    let triedFallback = false;
    audio.addEventListener('error', () => {
      if (!triedFallback && fallbackUrl) {
        triedFallback = true;
        audio.src = fallbackUrl;
        audio.load();
      } else {
        this.usingSynthFallback = true;
      }
    });

    // Check primary file lightly without throwing errors if user hasn't replaced mp3 yet
    fetch(primaryUrl, { method: 'HEAD' })
      .then((res) => {
        if (res.ok) {
          audio.src = primaryUrl;
        } else if (fallbackUrl) {
          triedFallback = true;
          audio.src = fallbackUrl;
        } else {
          this.usingSynthFallback = true;
        }
      })
      .catch(() => {
        if (fallbackUrl) {
          triedFallback = true;
          audio.src = fallbackUrl;
        } else {
          this.usingSynthFallback = true;
        }
      });
  }

  _ensureAudioContext() {
    if (!this.audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.audioCtx = new AC();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  _startSynthFallback() {
    const ctx = this._ensureAudioContext();
    if (!ctx || this.synthTimer) return;
    this.synthGain = ctx.createGain();
    this.synthGain.gain.value = 0;
    this.synthGain.connect(ctx.destination);

    const chords = [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [233.08, 293.66, 349.23, 440.0], // Bbmaj7
      [196.0, 246.94, 293.66, 392.0],  // G/C soft
    ];
    let idx = 0;
    const playChord = () => {
      if (!this.isPlaying) return;
      const chord = chords[idx % chords.length];
      idx++;
      const now = ctx.currentTime;
      chord.forEach((freq, j) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(0.032 / (j * 0.25 + 1), now + 1.8);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 6.4);
        osc.connect(g);
        g.connect(this.synthGain);
        osc.start(now);
        osc.stop(now + 6.5);
      });
    };
    playChord();
    this.synthTimer = setInterval(playChord, 5200);
  }

  async play(fadeDuration = this.config.fadeInDuration ?? 2.6) {
    this._ensureAudioContext();
    this.hasStarted = true;
    this.isPlaying = true;
    this._emit();

    const targetVol = this.isMuted ? 0 : this.volume;

    if (this.usingSynthFallback) {
      this._startSynthFallback();
      this._fadeTo(targetVol, fadeDuration);
      return;
    }

    try {
      if (!this.audio.src && this.config.fallbackSrc) {
        this.audio.src = this._resolveUrl(this.config.fallbackSrc);
      }
      await this.audio.play();
      this._fadeTo(targetVol, fadeDuration);
    } catch {
      this.usingSynthFallback = true;
      this._startSynthFallback();
      this._fadeTo(targetVol, fadeDuration);
    }
  }

  pause(fadeDuration = this.config.fadeOutDuration ?? 1.2) {
    this.isPlaying = false;
    this._emit();
    this._fadeTo(0, fadeDuration, () => {
      if (!this.isPlaying && this.audio) {
        this.audio.pause();
      }
    });
  }

  toggle() {
    if (this.isPlaying) {
      this.pause(0.9);
    } else {
      this.play(1.6);
    }
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.volume > 0.01) this.isMuted = false;
    if (this.isPlaying) {
      this._fadeTo(this.isMuted ? 0 : this.volume, 0.25);
    }
    this._emit();
  }

  _fadeTo(target, duration, onComplete) {
    if (this.fadeTween) this.fadeTween.kill();
    const proxy = { v: this._currentGain };
    this.fadeTween = gsap.to(proxy, {
      v: target,
      duration,
      ease: 'sine.inOut',
      onUpdate: () => {
        this._currentGain = proxy.v;
        if (this.audio && !this.usingSynthFallback) {
          this.audio.volume = Math.max(0, Math.min(1, proxy.v));
        }
        if (this.synthGain && this.audioCtx) {
          this.synthGain.gain.setTargetAtTime(proxy.v, this.audioCtx.currentTime, 0.08);
        }
      },
      onComplete,
    });
  }

  /** Delicate bell-like harmonic chime when clicking a special memory flower */
  playBloomChime(pitchIndex = 0) {
    if (!this.hasStarted || this.isMuted) return;
    const ctx = this._ensureAudioContext();
    if (!ctx) return;

    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const baseFreq = pentatonic[pitchIndex % pentatonic.length];
    const now = ctx.currentTime;

    [baseFreq, baseFreq * 1.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const peak = (i === 0 ? 0.065 : 0.028) * Math.max(0.25, this.volume);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.03 + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4 - i * 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.04);
      osc.stop(now + 2.6);
    });
  }

  onChange(fn) {
    this.listeners.add(fn);
    fn({ isPlaying: this.isPlaying, volume: this.volume });
    return () => this.listeners.delete(fn);
  }

  _emit() {
    this.listeners.forEach((fn) =>
      fn({ isPlaying: this.isPlaying, volume: this.volume })
    );
  }

  dispose() {
    if (this.fadeTween) this.fadeTween.kill();
    if (this.synthTimer) clearInterval(this.synthTimer);
    if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
    }
  }
}
