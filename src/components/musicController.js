import { gsap } from 'gsap';

/**
 * Persistent background music & delicate Web Audio bloom chimes.
 * - Resolves `audio.src` (`public/audio/background-music.mp3`) first and falls
 *   back cleanly to `audio.fallbackSrc` (`public/audio/background-music.m4a`),
 *   detecting SPA HTML fallback responses on static hosts like Vercel.
 * - Preloads the chosen audio file via `prepare()` before the welcome screen
 *   unlocks, without ever attempting autoplay prior to user interaction.
 * - Triggers playback directly inside the user's click handler (e.g. "Next"),
 *   resumes suspended AudioContexts, prevents duplicate playback attempts,
 *   and never permanently abandons the real song on transient rejections.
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
    this.activeSrc = null;
    this.audioReady = false;
    this.audioFailed = false;
    this.usingSynthFallback = false;
    this.synthGain = null;
    this.synthTimer = null;
    this.fadeTween = null;
    this.listeners = new Set();
    this._currentGain = 0;
    this._preparePromise = null;
    this._playPromise = null;
    this._sourceCandidates = [];
    this._candidateIndex = 0;
    this._disposed = false;

    this._initElement();
  }

  _resolveUrl(relPath) {
    const base = import.meta.env.BASE_URL || './';
    const cleanBase = base.endsWith('/') ? base : `${base}/`;
    const cleanRel = relPath.startsWith('/') ? relPath.slice(1) : relPath;
    return `${cleanBase}${cleanRel}`;
  }

  _initElement() {
    const primaryUrl = this.config.src ? this._resolveUrl(this.config.src) : null;
    const fallbackUrl = this.config.fallbackSrc
      ? this._resolveUrl(this.config.fallbackSrc)
      : null;

    this._sourceCandidates = [primaryUrl, fallbackUrl].filter(Boolean);

    const audio = new Audio();
    audio.loop = true;
    audio.preload = 'auto';
    audio.playsInline = true;
    audio.volume = 0;
    this.audio = audio;

    audio.addEventListener('ended', () => {
      if (this.isPlaying && audio.loop) {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      }
    });

    audio.addEventListener('error', () => {
      // Only switch to the next candidate if we haven't already exhausted them
      if (this._disposed) return;
      if (this._candidateIndex + 1 < this._sourceCandidates.length) {
        this._candidateIndex += 1;
        this._assignSource(this._sourceCandidates[this._candidateIndex]);
        // If user already pressed play, retry on the valid fallback source
        if (this.isPlaying && !this.usingSynthFallback) {
          this._attemptElementPlay(this.config.fadeInDuration ?? 2.6);
        }
      } else {
        this.audioFailed = true;
        if (this.isPlaying && !this.usingSynthFallback) {
          this.usingSynthFallback = true;
          this._startSynthFallback();
          this._fadeTo(this.isMuted ? 0 : this.volume, 1.8);
        }
      }
    });
  }

  _assignSource(url) {
    if (!this.audio || !url || this.activeSrc === url) return;
    this.activeSrc = url;
    this.audioReady = false;
    this.audio.src = url;
    this.audio.load();
  }

  async _isPlayableUrl(url) {
    try {
      const res = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
      if (!res.ok) return false;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      // Guard against SPA hosts returning index.html with 200 OK for missing files
      if (contentType.includes('text/html')) return false;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Resolves the first valid soundtrack file and preloads it so clicking "Next"
   * can start playback instantaneously. Never throws and respects `timeoutMs`.
   */
  prepare(timeoutMs = 5000) {
    if (this._preparePromise) return this._preparePromise;

    this._preparePromise = (async () => {
      if (!this._sourceCandidates.length) {
        this.audioFailed = true;
        return false;
      }

      // If user somehow interacted before prepare resolved, keep their active source
      if (!this.activeSrc) {
        let chosenIndex = -1;
        for (let i = 0; i < this._sourceCandidates.length; i++) {
          const ok = await this._isPlayableUrl(this._sourceCandidates[i]);
          if (ok) {
            chosenIndex = i;
            break;
          }
        }
        if (this._disposed) return false;
        if (chosenIndex === -1) {
          // Last resort: try the fallback (or primary) directly in the <audio> element
          chosenIndex = Math.min(1, this._sourceCandidates.length - 1);
        }
        this._candidateIndex = chosenIndex;
        this._assignSource(this._sourceCandidates[chosenIndex]);
      }

      if (this.audio.readyState >= 2) {
        this.audioReady = true;
        return true;
      }

      return new Promise((resolve) => {
        let settled = false;
        const finish = (ready) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          this.audio.removeEventListener('canplay', onReady);
          this.audio.removeEventListener('canplaythrough', onReady);
          this.audio.removeEventListener('loadeddata', onReady);
          if (ready) this.audioReady = true;
          resolve(ready);
        };

        const onReady = () => finish(true);
        const timer = setTimeout(() => finish(this.audio.readyState >= 1), timeoutMs);

        this.audio.addEventListener('canplay', onReady);
        this.audio.addEventListener('canplaythrough', onReady);
        this.audio.addEventListener('loadeddata', onReady);
      });
    })();

    return this._preparePromise;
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
      if (!this.isPlaying || this._disposed) return;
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

  _attemptElementPlay(fadeDuration) {
    if (!this.audio || this._disposed) return Promise.resolve(false);

    // Avoid overlapping play() calls on the same element
    if (this._playPromise) return this._playPromise;

    if (!this.activeSrc && this._sourceCandidates.length) {
      const idx = Math.min(this._candidateIndex, this._sourceCandidates.length - 1);
      this._assignSource(this._sourceCandidates[idx]);
    }

    const targetVol = this.isMuted ? 0 : this.volume;

    // Call audio.play() synchronously within the user gesture stack
    let playResult;
    try {
      playResult = this.audio.play();
    } catch (err) {
      playResult = Promise.reject(err);
    }

    const tracked = Promise.resolve(playResult)
      .then(() => {
        if (this._disposed) return false;
        if (!this.isPlaying) {
          this.audio.pause();
          return false;
        }
        this.audioReady = true;
        this.usingSynthFallback = false;
        this._fadeTo(targetVol, fadeDuration);
        this._emit();
        return true;
      })
      .catch((err) => {
        const name = err?.name || '';
        // AbortError happens when pause() or src switch interrupts play() — never kill the track
        if (name === 'AbortError') {
          return false;
        }
        // Autoplay policy blocked playback — keep UI honest so next click can retry cleanly
        if (name === 'NotAllowedError') {
          this.isPlaying = false;
          this._emit();
          return false;
        }
        // If no source could load at all, gently fall back to ambient chords
        if (this.audioFailed) {
          this.usingSynthFallback = true;
          this._startSynthFallback();
          this._fadeTo(targetVol, fadeDuration);
          return true;
        }
        // Otherwise try the next fallback source if one exists
        if (this._candidateIndex + 1 < this._sourceCandidates.length) {
          this._candidateIndex += 1;
          this._assignSource(this._sourceCandidates[this._candidateIndex]);
          this._playPromise = null;
          return this._attemptElementPlay(fadeDuration);
        }
        this.audioFailed = true;
        this.usingSynthFallback = true;
        this._startSynthFallback();
        this._fadeTo(targetVol, fadeDuration);
        return true;
      })
      .finally(() => {
        if (this._playPromise === tracked) {
          this._playPromise = null;
        }
      });

    this._playPromise = tracked;
    return tracked;
  }

  play(fadeDuration = this.config.fadeInDuration ?? 2.6) {
    if (this._disposed) return Promise.resolve(false);

    // Resume Web Audio synchronously within the user interaction
    this._ensureAudioContext();
    this.hasStarted = true;

    // If already actively playing the real track (or synth), don't restart or duplicate
    if (this.isPlaying) {
      if (this.usingSynthFallback || (this.audio && !this.audio.paused)) {
        return Promise.resolve(true);
      }
      if (this._playPromise) return this._playPromise;
    }

    this.isPlaying = true;
    this._emit();

    const targetVol = this.isMuted ? 0 : this.volume;

    if (this.audioFailed || this.usingSynthFallback) {
      this.usingSynthFallback = true;
      this._startSynthFallback();
      this._fadeTo(targetVol, fadeDuration);
      return Promise.resolve(true);
    }

    return this._attemptElementPlay(fadeDuration);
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
    this._disposed = true;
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
