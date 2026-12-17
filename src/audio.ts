/**
 * 効果音。
 * - 合成音（衝突・層の破壊・低い衝撃・失敗）は sfx-synth.ts で Web Audio API から作る
 *   （音響コンセプト「データの結晶」。sfx-lab.html で試聴できる）
 * - クリア・コイン・購入・警報の音は lumina-sfx で作った WAV を使う（層の破壊の WAV は、戻せるように読み込みだけ残す）
 * - 合成音の作り方と WAV の差し替えはテーマ（themes/）が決める。まとめる処理・頻度の計算・リミッターは、どのテーマでも共通
 * ブラウザの制限により、最初のタップ（クリック）の後から鳴らせる。
 */
import { createMaster, createSynthOut, HitDensity, type SynthOut } from './sfx-synth';
import type { SampleName, SoundSkin, ThemePack } from './themes/types';
import { COSMIC_ENABLED } from './features';
import { playCalamity, playCalamityPick, playMeteor, playPulsar } from './sfx-cosmic';

/** 標準の WAV（テーマが差し替えなかった音） */
const SAMPLES: Record<SampleName, string> = {
  breach: 'audio/breach.wav',
  clear: 'audio/clear.wav',
  alarm: 'audio/alarm.wav',
  coin: 'audio/coin.wav',
  buy: 'audio/buy.wav',
};

/** 衝突音を鳴らす最短の間隔（秒）。大量のボールでも音が飽和しないようにまとめる */
const HIT_INTERVAL = 0.045;
/** DOPA RUSH の連鎖音を鳴らす最短の間隔（秒）。1フレームに何枚壊れても、まとめて1回にする */
const RUSH_INTERVAL = 0.07;

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private synth: SynthOut | null = null;
  private buffers = new Map<SampleName, AudioBuffer>();
  private alarmSrc: AudioBufferSourceNode | null = null;
  private alarmGain: GainNode | null = null;
  private pendingHits = 0;
  private pendingRush = 0;
  private sinceRush = 0;
  private readonly rushDensity = new HitDensity();
  private pendingPitch = 0;
  private sinceHit = 0;
  private density = new HitDensity();
  /** 層が壊れる頻度（終盤の連続破壊で余韻と残響を短くする） */
  private breakDensity = new HitDensity();
  private volume = 0.7;
  /** 大型DLC: 最後に隕石の音を鳴らした時刻 */
  private lastMeteor = 0;
  /** 今のテーマの合成音 */
  private sound: SoundSkin;
  /** 読み込んだ WAV（パスごと。テーマを切り替えて戻ったときに読み直さない） */
  private loaded = new Map<string, Promise<AudioBuffer | null>>();
  /** テーマを切り替えた回数（読み込み中に切り替わったら、古い読み込みの結果を使わない） */
  private themeGen = 0;

  constructor(theme: ThemePack) {
    this.sound = theme.sound;
  }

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
    // 音量 → まとめ役のコンプレッサー → リミッター（WAV と合成音で共通）
    this.master = createMaster(ctx, this.silenced ? 0 : this.volume);
    // 合成音の出口（種類ごとの音量の上限・共通の残響）
    this.synth = createSynthOut(ctx, this.master);

    await this.loadSamples();
    if (ctx.state === 'suspended') await ctx.resume();
  }

  /** テーマを切り替える（合成音はすぐ、WAV は読み込めたものから替わる） */
  setTheme(theme: ThemePack): void {
    this.sound = theme.sound;
    this.themeGen++;
    if (this.ctx) void this.loadSamples();
  }

  /** 今のテーマの WAV を読み込む（読み込めない音は鳴らさないだけ） */
  private async loadSamples(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    const gen = this.themeGen;
    const urls: Record<SampleName, string | null> = { ...SAMPLES, ...this.sound.samples };
    const entries = await Promise.all(
      (Object.keys(urls) as SampleName[]).map(async (name) => {
        const url = urls[name];
        return [name, url ? await this.loadBuffer(ctx, url) : null] as const;
      }),
    );
    if (gen !== this.themeGen) return;
    for (const [name, buf] of entries) {
      if (buf) this.buffers.set(name, buf);
      else this.buffers.delete(name);
    }
  }

  private loadBuffer(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
    let p = this.loaded.get(url);
    if (!p) {
      p = fetch(url)
        .then((res) => res.arrayBuffer())
        .then((data) => ctx.decodeAudioData(data))
        .catch(() => null);
      this.loaded.set(url, p);
    }
    return p;
  }

  /**
   * オプションでテーマを選んだときの試し聞き。衝突音を4回だけ鳴らす
   * （層の破壊の音は、ゲームの中で壊したように聞こえて紛らわしいので鳴らさない）
   */
  preview(): void {
    const ctx = this.ctx;
    if (!this.synth || !ctx || this.volume <= 0.001) return;
    const t = ctx.currentTime + 0.02;
    for (let i = 0; i < 4; i++) this.sound.hit(this.synth, 1, i / 4, 0, t + i * 0.09);
  }

  setVolume(v: number): void {
    this.volume = v;
    this.applyGain();
  }

  /** 暗転ストーリー・アポカリプスの画面が出ている間は効果音を鳴らさない */
  private silenced = false;

  setSilenced(on: boolean): void {
    if (this.silenced === on) return;
    this.silenced = on;
    this.applyGain();
  }

  private applyGain(): void {
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.silenced ? 0 : this.volume, this.ctx.currentTime, 0.02);
  }

  /** 衝突をためておき、update でまとめて鳴らす。progress は今の層の削れ具合（0〜1） */
  addHits(count: number, progress: number): void {
    this.pendingHits += count;
    this.pendingPitch = progress;
  }

  update(dt: number): void {
    // DOPA RUSH の連鎖音: ためておいた最新の連鎖の数で、RUSH_INTERVAL ごとに1回だけ鳴らす
    this.sinceRush += dt;
    if (this.pendingRush > 0 && this.sinceRush >= RUSH_INTERVAL) {
      if (this.synth && this.ctx && this.volume > 0.001) {
        this.sound.rushNote(this.synth, this.pendingRush, this.rushDensity.next(this.ctx.currentTime));
      }
      this.pendingRush = 0;
      this.sinceRush = 0;
    }
    this.sinceHit += dt;
    if (this.pendingHits > 0 && this.sinceHit >= HIT_INTERVAL) {
      // 衝突音。層が削れるほど音程が上がる（連鎖の高揚感）。
      // 0.045 秒ごとに1回へまとめているので、同時に鳴る衝突音は最大でも7〜8個。
      // 鳴る頻度が高いほど、余韻と残響を短くする（音量 0 のときは作らない）
      if (this.synth && this.ctx && this.volume > 0.001) {
        this.sound.hit(this.synth, this.pendingHits, this.pendingPitch, this.density.next(this.ctx.currentTime));
      }
      this.pendingHits = 0;
      this.sinceHit = 0;
    }
  }

  /**
   * 層の破壊: 合成音（sfx-synth.ts の playBreak。2026-12-10 に WAV から試しに変更）。
   * 衝突音を一瞬だけ下げて、破壊の音を前に出すところも playBreak の中で行う。
   * WAV（audio/breach.wav）に戻すときは、ここを this.sample('breach', 0.8, 1 + Math.min(index, 18) * 0.025) と
   * duckHits(this.synth, 0.3, 0.12) に戻す
   */
  breach(index: number, big: boolean): void {
    if (this.synth && this.ctx && this.volume > 0.001) {
      const density = this.breakDensity.next(this.ctx.currentTime);
      this.sound.breakLayer(this.synth, index, big, density);
      // テーマが層の破壊に WAV を重ねるとき（ASMR の「バキッ」など）。
      // 連続して壊れるほど小さく、再生の速さを数%ばらつかせる（最後の1枚は少し低く重く）
      if (this.sound.breakSample) {
        const d = big ? 0 : density;
        this.sample('breach', 0.8 * (1 - 0.45 * d), (big ? 0.9 : 1) * (1 + (Math.random() * 2 - 1) * 0.04));
      }
    }
  }

  clear(): void {
    this.sample('clear', 0.9, 1);
    this.sample('coin', 0.6, 1.25, 0.25);
    if (this.synth) this.sound.impact(this.synth, 1);
  }

  fail(): void {
    if (this.synth) this.sound.fail(this.synth);
  }

  /** DOPA RUSH 中に層を壊したとき（連鎖が増えるほど高く） */
  rushNote(combo: number): void {
    this.pendingRush = Math.max(this.pendingRush, combo);
  }

  /** バックドアが現れた（open=false）・押した（open=true） */
  backdoor(open: boolean): void {
    if (this.synth && this.volume > 0.001) this.sound.backdoor(this.synth, open);
  }

  /** 大型DLC: CALAMITY のピック画面が出た（pick=true）・発動した（pick=false） */
  calamity(pick: boolean): void {
    if (!COSMIC_ENABLED || !this.synth || this.volume <= 0.001) return;
    if (pick) playCalamityPick(this.synth);
    else playCalamity(this.synth);
  }

  /** 大型DLC: 隕石が当たった（pierce: 壊して貫いた）。続けて当たっても 0.12 秒に1回だけ鳴らす */
  meteor(pierce: boolean): void {
    if (!COSMIC_ENABLED || !this.synth || !this.ctx || this.volume <= 0.001) return;
    const now = this.ctx.currentTime;
    if (now - this.lastMeteor < 0.12) return;
    this.lastMeteor = now;
    playMeteor(this.synth, pierce);
  }

  /** 大型DLC: パルサーが撃った（laser: 弾が多くてレーザーにまとめた） */
  pulsar(laser: boolean): void {
    if (!COSMIC_ENABLED || !this.synth || this.volume <= 0.001) return;
    playPulsar(this.synth, laser);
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
    g.gain.value = vol * (this.sound.sampleGain?.[name] ?? 1);
    src.connect(g).connect(this.master);
    src.start(ctx.currentTime + delay);
  }
}
