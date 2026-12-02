class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  public volume = 0.75;

  private getCtx(): AudioContext | null {
    if (this.muted || this.volume <= 0.001) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    baseVolume = 0.08,
    delay = 0
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;

    const scaledVol = Math.max(0.0005, baseVolume * this.volume * 1.25);
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(scaledVol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  place() {
    this.playTone(520, 0.09, 'triangle', 0.09);
  }

  step() {
    this.playTone(660, 0.05, 'sine', 0.05);
  }

  pairLinked() {
    this.playTone(587.33, 0.14, 'triangle', 0.08, 0);
    this.playTone(880, 0.18, 'triangle', 0.08, 0.07);
  }

  challenge() {
    this.playTone(196, 0.24, 'sawtooth', 0.07, 0);
    this.playTone(146.83, 0.35, 'sawtooth', 0.08, 0.12);
  }

  win() {
    this.playTone(523.25, 0.16, 'triangle', 0.09, 0);
    this.playTone(659.25, 0.16, 'triangle', 0.09, 0.1);
    this.playTone(783.99, 0.28, 'triangle', 0.1, 0.2);
  }

  lose() {
    this.playTone(311.13, 0.22, 'sine', 0.08, 0);
    this.playTone(233.08, 0.35, 'sine', 0.09, 0.15);
  }
}

export const sound = new SoundEngine();
