/**
 * music.js
 * Royalty-free audio playback, BPM beat-sync scheduler, Web Audio API
 * metronome & shutter sound effects, and graceful synth fallback.
 */
(function (global) {
  'use strict';

  class MusicEngine {
    constructor() {
      this.audioEl = null;
      this.audioCtx = null;
      this.currentSong = null;
      this.isPlaying = false;
      this.usingFallbackSynth = false;
      this.beatTimer = null;
      this.beatIndex = 0;
      this.onBeatCallback = null;
      this.onStateChangeCallback = null;
    }

    ensureAudioContext() {
      const AudioContextClass = global.AudioContext || global.webkitAudioContext;
      if (!AudioContextClass) return null;
      if (!this.audioCtx) {
        this.audioCtx = new AudioContextClass();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    }

    setSong(song) {
      if (!song) return;
      const wasPlaying = this.isPlaying;
      if (this.currentSong && this.currentSong.id === song.id && this.audioEl) {
        return;
      }
      this.stop();
      this.currentSong = song;
      this.usingFallbackSynth = false;

      const audio = new Audio();
      audio.src = song.audioSrc;
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0.65;
      audio.addEventListener('error', () => {
        this.usingFallbackSynth = true;
      });
      this.audioEl = audio;

      if (wasPlaying) {
        this.play();
      }
    }

    async play(restartFromZero) {
      if (!this.currentSong) return false;
      this.ensureAudioContext();

      if (!this.audioEl) {
        this.setSong(this.currentSong);
      }

      if (restartFromZero && this.audioEl) {
        try {
          this.audioEl.currentTime = 0;
        } catch (err) {
          // Ignore seek errors before metadata loads
        }
      }

      let startedFile = false;
      if (this.audioEl && !this.usingFallbackSynth) {
        try {
          await this.audioEl.play();
          startedFile = true;
        } catch (err) {
          // Fallback to Web Audio beat synth if file playback is blocked/unavailable
          this.usingFallbackSynth = true;
        }
      }

      this.isPlaying = true;
      this.beatIndex = 0;
      this.startBeatClock();
      this.notifyStateChange();
      return startedFile || this.usingFallbackSynth;
    }

    pause() {
      if (this.audioEl) {
        try {
          this.audioEl.pause();
        } catch (err) {
          // Ignore
        }
      }
      this.isPlaying = false;
      this.stopBeatClock();
      this.notifyStateChange();
    }

    stop() {
      this.pause();
      if (this.audioEl) {
        try {
          this.audioEl.currentTime = 0;
        } catch (err) {
          // Ignore
        }
      }
      this.beatIndex = 0;
    }

    toggle() {
      if (this.isPlaying) {
        this.pause();
        return Promise.resolve(false);
      }
      return this.play(false);
    }

    getBeatMs() {
      const bpm = this.currentSong && this.currentSong.bpm ? this.currentSong.bpm : 108;
      return Math.round(60000 / bpm);
    }

    startBeatClock() {
      this.stopBeatClock();
      const intervalMs = this.getBeatMs();
      const fire = () => {
        if (!this.isPlaying) return;
        const beatInBar = this.beatIndex % 4;
        if (this.usingFallbackSynth) {
          this.playSynthBeatNote(this.beatIndex);
        }
        if (typeof this.onBeatCallback === 'function') {
          this.onBeatCallback(beatInBar, this.beatIndex);
        }
        this.beatIndex += 1;
      };
      fire();
      this.beatTimer = global.setInterval(fire, intervalMs);
    }

    stopBeatClock() {
      if (this.beatTimer) {
        global.clearInterval(this.beatTimer);
        this.beatTimer = null;
      }
    }

    notifyStateChange() {
      if (typeof this.onStateChangeCallback === 'function') {
        this.onStateChangeCallback(this.isPlaying, this.currentSong);
      }
    }

    // Warm Web Audio API fallback chord pulse if WAV cannot load
    playSynthBeatNote(step) {
      const ctx = this.ensureAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const roots = [261.63, 220.0, 174.61, 196.0];
      const bar = Math.floor(step / 4) % roots.length;
      const beatInBar = step % 4;

      if (beatInBar === 0 || beatInBar === 2) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(roots[bar], now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.48);
      }
    }

    // Soft woodblock countdown tick synced to beat
    playCountdownTick(accent) {
      const ctx = this.ensureAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(accent ? 980 : 660, now);
      osc.frequency.exponentialRampToValueAtTime(accent ? 520 : 380, now + 0.06);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(accent ? 0.16 : 0.11, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    // Realistic mechanical camera shutter sound
    playShutter() {
      const ctx = this.ensureAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Short filtered noise burst
      const bufferSize = Math.floor(ctx.sampleRate * 0.09);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i += 1) {
        const env = Math.exp(-i / (bufferSize * 0.25));
        data[i] = (Math.random() * 2 - 1) * env;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2100, now);
      filter.Q.setValueAtTime(0.9, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
    }
  }

  global.OtherHalf = global.OtherHalf || {};
  global.OtherHalf.Music = new MusicEngine();
})(window);
