/**
 * 効果音。
 * - 頻繁に鳴る衝突音は Web Audio API で合成する（軽く、音程を細かく変えられる）
 * - 見せ場の音（層の破壊、クリア、警報など）は lumina-sfx で作った WAV を使う
 * ブラウザの制限により、最初のタップ（クリック）の後から鳴らせる。
 */

type SampleName = 'breach' | 'clear' | 'alarm' | 'coin' | 'buy';

const SAMPLES: Record<SampleName, string> = {
  breach: 'audio/breach.wav',
  clear: 'audio/clear.wav',
  alarm: 'audio/alarm.wav',
  coin: 'audio/coin.wav',
  buy: 'audio/buy.wav',
};

/** 衝突音を鳴らす最短の間隔（秒）。大量のボールでも音が飽和しないようにまとめる */
const HIT_INTERVAL = 0.045;

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private buffers = new Map<SampleName, AudioBuffer>();
  private alarmSrc: AudioBufferSourceNode | null = null;
  private alarmGain: GainNode | null = null;
  private pendingHits = 0;
  private pendingPitch = 0;
  private sinceHit = 0;
  private noise: AudioBuffer | null = null;
  private volume = 0.7;

  get ready(): boolean {
    return this.ctx !== null;
  }

  /** 最初のユーザー操作のときに呼ぶ */
  async unlock(): Promise<void> {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    // 音割れを防ぐため、最後にコンプレッサーを通す
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(comp);

    const len = Math.floor(ctx.sampleRate * 0.4);
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    await Promise.all(
      (Object.keys(SAMPLES) as SampleName[]).map(async (name) => {
        try {
          const res = await fetch(SAMPLES[name]);
          const buf = await ctx.decodeAudioData(await res.arrayBuffer());
          this.buffers.set(name, buf);
        } catch {
          // 読み込めない音は鳴らさないだけ
        }
      }),
    );
    if (ctx.state === 'suspended') await ctx.resume();
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  /** 衝突をためておき、update でまとめて鳴らす。progress は今の層の削れ具合（0〜1） */
  addHits(count: number, progress: number): void {
    this.pendingHits += count;
    this.pendingPitch = progress;
  }

  update(dt: number): void {
    this.sinceHit += dt;
    if (this.pendingHits > 0 && this.sinceHit >= HIT_INTERVAL) {
      this.hitTick(this.pendingHits, this.pendingPitch);
      this.pendingHits = 0;
      this.sinceHit = 0;
    }
  }

  /** 衝突音。層が削れるほど音程が上がる（連鎖の高揚感） */
  private hitTick(count: number, progress: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    const base = 330 * Math.pow(2, progress * 1.5);
    const freq = base * (1 + (Math.random() - 0.5) * 0.04);
    const vol = Math.min(0.32, 0.1 + Math.log10(count + 1) * 0.1);

    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq * 1.6, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.03);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2400 + progress * 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(filter).connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  /** 層の破壊: lumina-sfx の崩壊音＋合成のデジタルノイズ（グリッチ） */
  breach(index: number, big: boolean): void {
    this.sample('breach', 0.8, 1 + Math.min(index, 18) * 0.025);
    this.glitch(big ? 0.35 : 0.22);
    if (big) this.sub(0.5);
  }

  clear(): void {
    this.sample('clear', 0.9, 1);
    this.sample('coin', 0.6, 1.25, 0.25);
    this.sub(0.7);
  }

  fail(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.9);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1);
    osc.connect(filter).connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 1.05);
    this.glitch(0.4);
  }

  buy(): void {
    this.sample('buy', 0.55, 1.15);
  }

  /** 逆探知が残り少ないときの警報（ループ）。intensity 0 で止める */
  alarm(intensity: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const buf = this.buffers.get('alarm');
    if (!buf) return;
    if (intensity > 0 && !this.alarmSrc) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(g).connect(this.master);
      src.start();
      this.alarmSrc = src;
      this.alarmGain = g;
    }
    if (this.alarmGain) this.alarmGain.gain.setTargetAtTime(intensity * 0.45, ctx.currentTime, 0.1);
    if (intensity <= 0 && this.alarmSrc) {
      const src = this.alarmSrc;
      this.alarmSrc = null;
      this.alarmGain = null;
      src.stop(ctx.currentTime + 0.3);
    }
  }

  private sample(name: SampleName, vol: number, rate: number, delay = 0): void {
    const ctx = this.ctx;
    const buf = this.buffers.get(name);
    if (!ctx || !this.master || !buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(g).connect(this.master);
    src.start(ctx.currentTime + delay);
  }

  /** 短く刻んだノイズで「グリッチ」音を作る */
  private glitch(vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noise) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 800 + Math.random() * 5000;
      bp.Q.value = 6;
      const g = ctx.createGain();
      const start = t + i * 0.035 + Math.random() * 0.01;
      g.gain.setValueAtTime(vol, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.03);
      src.connect(bp).connect(g).connect(this.master);
      src.start(start, Math.random() * 0.3, 0.04);
    }
  }

  /** 低音の「ドン」 */
  private sub(vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.5);
  }
}
