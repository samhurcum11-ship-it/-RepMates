class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    volume = 0.22,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + delaySec);

    gain.gain.setValueAtTime(0.0001, ctx.currentTime + delaySec);
    gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + delaySec + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delaySec + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + delaySec);
    osc.stop(ctx.currentTime + delaySec + durationSec + 0.02);
  }

  public beepCountdown(isGo = false): void {
    if (isGo) {
      this.playTone(988, 0.22, 'triangle', 0.28, 0);
      this.playTone(1318, 0.26, 'triangle', 0.22, 0.12);
    } else {
      this.playTone(520, 0.11, 'sine', 0.22, 0);
    }
  }

  public beepRep(): void {
    // Crisp high-clarity gym beep
    this.playTone(880, 0.09, 'triangle', 0.26, 0);
    this.playTone(1174, 0.06, 'sine', 0.14, 0.045);
  }

  public beepBadRep(): void {
    // Distinct low double-buzz warning tone (never sounds like a good rep)
    this.playTone(195, 0.14, 'sawtooth', 0.22, 0);
    this.playTone(155, 0.22, 'sawtooth', 0.24, 0.16);
  }

  public beepChannelComplete(): void {
    this.playTone(659, 0.12, 'triangle', 0.24, 0);
    this.playTone(880, 0.12, 'triangle', 0.24, 0.11);
    this.playTone(1318, 0.28, 'triangle', 0.26, 0.22);
  }

  public beepCelebration(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.2, 'triangle', 0.24, idx * 0.09);
    });
  }
}

export const soundEngine = new SoundEngine();
