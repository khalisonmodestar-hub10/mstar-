import type { AmbienceKind } from '../shared/types.ts';

class NightAmbiencePlayer {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private activeKind: AmbienceKind | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  public start(kind: AmbienceKind): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    if (this.activeKind === kind && this.sourceNode) {
      return;
    }

    this.stop();

    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Gentle brown/pink-ish noise texture
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      if (kind === 'rain') {
        data[i] = (lastOut + 0.08 * white) / 1.08;
        lastOut = data[i];
      } else if (kind === 'campfire') {
        const crackle = Math.random() > 0.9992 ? (Math.random() - 0.5) * 0.85 : 0;
        data[i] = (lastOut + 0.03 * white) / 1.03 + crackle;
        lastOut = data[i] * 0.98;
      } else if (kind === 'train') {
        const pulse = 0.7 + 0.3 * Math.sin((i / ctx.sampleRate) * Math.PI * 2.2);
        data[i] = ((lastOut + 0.02 * white) / 1.02) * pulse;
        lastOut = data[i];
      } else {
        // ocean
        const wave = 0.55 + 0.45 * Math.sin((i / ctx.sampleRate) * Math.PI * 0.25);
        data[i] = ((lastOut + 0.025 * white) / 1.025) * wave;
        lastOut = data[i];
      }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value =
      kind === 'rain' ? 1400 : kind === 'campfire' ? 950 : kind === 'train' ? 420 : 520;

    const gain = ctx.createGain();
    gain.gain.value = 0.001;
    gain.gain.exponentialRampToValueAtTime(
      kind === 'rain' ? 0.14 : 0.18,
      ctx.currentTime + 0.6,
    );

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.sourceNode = source;
    this.filterNode = filter;
    this.gainNode = gain;
    this.activeKind = kind;
  }

  public stop(): void {
    try {
      if (this.gainNode && this.ctx) {
        this.gainNode.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
      if (this.sourceNode) {
        this.sourceNode.stop();
        this.sourceNode.disconnect();
      }
      if (this.filterNode) this.filterNode.disconnect();
      if (this.gainNode) this.gainNode.disconnect();
    } catch {
      // Ignore already-stopped nodes
    }
    this.sourceNode = null;
    this.filterNode = null;
    this.gainNode = null;
    this.activeKind = null;
  }
}

export const nightAmbience = new NightAmbiencePlayer();
