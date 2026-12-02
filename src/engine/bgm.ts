export type BGMTrackId = 'LOBBY' | 'YOUR_TURN' | 'OPPONENT_TURN';

const ASSET_BASE = (import.meta.env && import.meta.env.BASE_URL) || './';

const TRACK_URLS: Record<BGMTrackId, [string, string]> = {
  LOBBY: [
    `${ASSET_BASE}assets/aistudio/BGM/01-lobby-loop.mp3`,
    `${ASSET_BASE}assets/aistudio/BGM/01-lobby-loop.wav`,
  ],
  YOUR_TURN: [
    `${ASSET_BASE}assets/aistudio/BGM/02-your-move-loop.mp3`,
    `${ASSET_BASE}assets/aistudio/BGM/02-your-move-loop.wav`,
  ],
  OPPONENT_TURN: [
    `${ASSET_BASE}assets/aistudio/BGM/03-opponent-turn-loop.mp3`,
    `${ASSET_BASE}assets/aistudio/BGM/03-opponent-turn-loop.wav`,
  ],
};

const ALL_TRACKS: BGMTrackId[] = ['LOBBY', 'YOUR_TURN', 'OPPONENT_TURN'];
const CROSSFADE_SEC = 0.3;

interface ActiveVoice {
  track: BGMTrackId;
  source: AudioBufferSourceNode;
  gain: GainNode;
  stopped: boolean;
}

/**
 * Web Audio AudioBuffer-based seamless BGM engine:
 * - Preloads lightweight MP3 tracks (with WAV fallback) into in-memory AudioBuffers at boot.
 * - Uses a single unlocked AudioContext + masterGain + per-voice GainNodes, eliminating HTMLAudio
 *   play()/pause() AbortError races, network re-buffering gaps, and post-setTimeout autoplay blocks.
 * - Never stops or fades out the currently playing track until the incoming track buffer is decoded & ready.
 */
class BGMEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rawBytes = new Map<BGMTrackId, ArrayBuffer>();
  private rawFetches = new Map<BGMTrackId, Promise<ArrayBuffer | null>>();
  private buffers = new Map<BGMTrackId, AudioBuffer>();
  private decodes = new Map<BGMTrackId, Promise<AudioBuffer | null>>();

  private activeVoice: ActiveVoice | null = null;
  private fadingVoices = new Set<ActiveVoice>();
  private desiredTrack: BGMTrackId = 'LOBBY';
  private enabled = true;
  private volume = 0.45;
  private unlocked = false;
  private preloadStarted = false;
  private visibilityBound = false;

  private bindVisibilityRecovery() {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.enabled && this.unlocked && this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        if (!this.activeVoice || this.activeVoice.stopped) {
          this.switchToTrack(this.desiredTrack);
        }
      }
    });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(
          this.enabled ? this.volume : 0,
          this.ctx.currentTime
        );
        this.masterGain.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
        this.masterGain = null;
      }
    }
    this.bindVisibilityRecovery();
    return this.ctx;
  }

  private fetchRawTrack(track: BGMTrackId): Promise<ArrayBuffer | null> {
    if (typeof window === 'undefined') return Promise.resolve(null);
    const cached = this.rawBytes.get(track);
    if (cached) return Promise.resolve(cached);

    const inflight = this.rawFetches.get(track);
    if (inflight) return inflight;

    const urls = TRACK_URLS[track];
    const task = (async () => {
      for (const url of urls) {
        try {
          const res = await fetch(url, { cache: 'force-cache', credentials: 'same-origin' });
          if (!res.ok) continue;
          const bytes = await res.arrayBuffer();
          if (bytes.byteLength > 0) {
            this.rawBytes.set(track, bytes);
            return bytes;
          }
        } catch {
          // Try next fallback URL
        }
      }
      return null;
    })().finally(() => {
      this.rawFetches.delete(track);
    });

    this.rawFetches.set(track, task);
    return task;
  }

  private ensureDecoded(track: BGMTrackId): Promise<AudioBuffer | null> {
    const existing = this.buffers.get(track);
    if (existing) return Promise.resolve(existing);

    const inflight = this.decodes.get(track);
    if (inflight) return inflight;

    const ctx = this.ensureContext();
    if (!ctx) return Promise.resolve(null);

    const task = (async () => {
      const raw = await this.fetchRawTrack(track);
      if (!raw) return null;
      try {
        // Clone ArrayBuffer because decodeAudioData detaches its input buffer
        const decoded = await ctx.decodeAudioData(raw.slice(0));
        this.buffers.set(track, decoded);
        return decoded;
      } catch {
        return null;
      }
    })().finally(() => {
      this.decodes.delete(track);
    });

    this.decodes.set(track, task);
    return task;
  }

  public preloadAll() {
    if (typeof window === 'undefined' || this.preloadStarted) return;
    this.preloadStarted = true;
    for (const track of ALL_TRACKS) {
      void this.fetchRawTrack(track);
    }
  }

  private warmupAllDecodes() {
    for (const track of ALL_TRACKS) {
      void this.ensureDecoded(track);
    }
  }

  private fadeOutVoice(voice: ActiveVoice, durationSec: number) {
    if (voice.stopped) return;
    voice.stopped = true;
    this.fadingVoices.add(voice);

    const ctx = this.ctx;
    if (!ctx) {
      try {
        voice.source.stop();
        voice.source.disconnect();
        voice.gain.disconnect();
      } catch {
        // ignore
      }
      this.fadingVoices.delete(voice);
      return;
    }

    const now = ctx.currentTime;
    const currentGain = Math.max(0, Math.min(1, voice.gain.gain.value));
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(currentGain, now);
    voice.gain.gain.linearRampToValueAtTime(0, now + durationSec);

    try {
      voice.source.stop(now + durationSec + 0.04);
    } catch {
      // already stopped
    }

    voice.source.onended = () => {
      try {
        voice.source.disconnect();
        voice.gain.disconnect();
      } catch {
        // ignore
      }
      this.fadingVoices.delete(voice);
    };
  }

  private startBufferCrossfade(track: BGMTrackId, buffer: AudioBuffer) {
    if (!this.enabled || !this.unlocked) return;
    if (this.desiredTrack !== track) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    // Already cleanly playing this exact track
    if (this.activeVoice && !this.activeVoice.stopped && this.activeVoice.track === track) {
      return;
    }

    const now = ctx.currentTime;
    const prevVoice = this.activeVoice;

    // Ensure masterGain reflects current target volume
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.volume, now);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + CROSSFADE_SEC);

    source.connect(gain);
    gain.connect(this.masterGain);

    const voice: ActiveVoice = {
      track,
      source,
      gain,
      stopped: false,
    };

    source.onended = () => {
      try {
        source.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
      if (this.activeVoice === voice) {
        this.activeVoice = null;
      }
    };

    this.activeVoice = voice;

    try {
      source.start(now, 0);
    } catch {
      this.activeVoice = null;
      return;
    }

    if (prevVoice && !prevVoice.stopped) {
      this.fadeOutVoice(prevVoice, CROSSFADE_SEC);
    }
  }

  private switchToTrack(track: BGMTrackId) {
    if (!this.enabled || !this.unlocked) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    // Already playing this exact track
    if (this.activeVoice && !this.activeVoice.stopped && this.activeVoice.track === track) {
      return;
    }

    const readyBuffer = this.buffers.get(track);
    if (readyBuffer) {
      this.startBufferCrossfade(track, readyBuffer);
      return;
    }

    // Keep current track playing seamlessly while incoming track decodes; zero silence gap!
    void this.ensureDecoded(track).then((buf) => {
      if (!buf) return;
      if (!this.enabled || !this.unlocked || this.desiredTrack !== track) return;
      this.startBufferCrossfade(track, buf);
    });
  }

  public unlock() {
    if (
      this.unlocked &&
      this.ctx &&
      this.ctx.state === 'running' &&
      (!this.enabled ||
        (this.activeVoice && !this.activeVoice.stopped && this.activeVoice.track === this.desiredTrack))
    ) {
      return;
    }

    this.unlocked = true;
    this.preloadAll();

    const ctx = this.ensureContext();
    if (!ctx) return;

    const resumeAndStart = () => {
      this.warmupAllDecodes();
      if (this.enabled) {
        if (this.masterGain && this.ctx) {
          const now = this.ctx.currentTime;
          this.masterGain.gain.cancelScheduledValues(now);
          this.masterGain.gain.setValueAtTime(this.volume, now);
        }
        this.switchToTrack(this.desiredTrack);
      }
    };

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(resumeAndStart)
        .catch(() => {});
    } else {
      resumeAndStart();
    }
  }

  public setEnabled(next: boolean) {
    const prev = this.enabled;
    this.enabled = next;

    if (!next) {
      if (this.activeVoice && !this.activeVoice.stopped) {
        this.fadeOutVoice(this.activeVoice, 0.24);
        this.activeVoice = null;
      }
      if (this.masterGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0, now, 0.06);
      }
      return;
    }

    // Idempotent when already enabled and already playing desired track
    if (
      prev &&
      this.activeVoice &&
      !this.activeVoice.stopped &&
      this.activeVoice.track === this.desiredTrack
    ) {
      return;
    }

    if (this.unlocked) {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      if (this.masterGain && ctx) {
        const now = ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.volume, now);
      }
      this.switchToTrack(this.desiredTrack);
    }
  }

  public setVolume(next: number) {
    this.volume = Math.max(0, Math.min(1, next));
    if (!this.enabled || !this.masterGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.volume, now, 0.02);
  }

  public setTrack(track: BGMTrackId) {
    this.desiredTrack = track;
    if (!this.enabled || !this.unlocked) return;
    this.switchToTrack(track);
  }
}

export const bgm = new BGMEngine();
