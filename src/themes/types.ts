/**
 * テーマパック（スキン + 効果音）の型。
 *
 * テーマは見た目・衝突の演出・効果音・演出の文字だけを変える。生産力や進み方には一切かかわらない。
 * - テーマを読むのは描画（render.ts）・音（audio.ts）・画面（ui.ts）・つなぎ役（main.ts）だけ。
 *   計算（sim.ts など）からは import しない（themes.test.ts で調べる）
 * - 遊ぶのに必要な情報（逆探知の赤い警告・耐久値の数字・ボールの大きさ）はテーマで変えない
 * - 画面の揺れ・光・破片のオン/オフは、これまでどおり描画側で判定する（テーマは量や色を渡すだけ）
 */
import type { BLEND_MODES, Sprite } from 'pixi.js';
import type { playBackdoor, playBreak, playFail, playHit, playImpact, playRushNote } from '../sfx-synth';

/** WAV で鳴らす音の名前（audio.ts） */
export type SampleName = 'breach' | 'clear' | 'alarm' | 'coin' | 'buy';

export interface VisualSkin {
  /** ボールのエリアの背景色 */
  bg: number;
  /** 深度ごとの差し色（標準は zoneColor）。ボールのエリアと画面の --accent に使う */
  accent(depth: number): number;
  /** 背景の模様（白で描き、差し色で色を付ける）と、その濃さ */
  grid(): HTMLCanvasElement;
  gridAlpha: number;
  /** 層の地の色と、斜めの模様の色 */
  layerBase: number;
  layerStripe: number;
  /** ボール。大きさは当たり判定（BALL_R）に合わせて描画側で決める */
  ball(): HTMLCanvasElement;
  ballBlend: BLEND_MODES;
  ballTint(accent: number): number;
  /** ボールを毎フレーム動かしたいとき（コインの回転など）。i はボールの番号、time は経過秒 */
  animateBall?(s: Sprite, i: number, time: number): void;
  /** 火花などの粒 */
  particle(): HTMLCanvasElement;
  particleBlend: BLEND_MODES;
  /** 層を壊したときに広がる輪 */
  ring(): HTMLCanvasElement;
  /** 層を壊したときの破片（何種類か） */
  shards(): HTMLCanvasElement[];
  /** 破片の色（差し色から作る。白も混ぜる） */
  shardTint(accent: number): number;
  /** 演出の文字の光の色 */
  popupGlow: number;
  /**
   * 演出の量と強さ（スタンダードはすべて 1、light は白）。
   * 画面の揺れ・光・破片がオプションでオフなら、ここの値にかかわらず出さない
   */
  fx: {
    /** 衝突1回あたりの粒の数の倍率 */
    hitCount: number;
    /** 層の破壊・クリアで飛び散る粒の数の倍率 */
    burst: number;
    /** 粒の速さ・重力・大きさの倍率 */
    speed: number;
    gravity: number;
    particleSize: number;
    /** 画面の揺れ・光の強さの倍率 */
    shake: number;
    flash: number;
    /** 破壊で広がる輪の大きさの倍率（0 なら出さない） */
    ring: number;
    /** 破片の数の倍率と、きらめき（回転に合わせて明るさが揺れる。ガラスは 1、木は 0） */
    shardCount: number;
    shardGlint: number;
    /** 白い粒・破片・当たった層の縁の色（スタンダードは白） */
    light: number;
    /** 衝突の粒のうち light の色にする割合（二色のテーマで使う。スタンダードは 0） */
    hitLightRatio: number;
    /** 粒の横の長さの倍率（1 で正方形。火花のような細長い粒は 2〜4） */
    particleAspect: number;
    /** 粒を飛んでいく向きに回すか（火花の筋） */
    particleAlign: boolean;
  };
  /** ボールの軌跡。書かなければ描かない */
  trail?: {
    /** 形: 細い線（'line'。書かなければこれ）か、通った場所に残る光の粒（'sparkle'）か、浮かんで消える泡（'bubble'） */
    style?: 'line' | 'sparkle' | 'bubble';
    /** 何フレーム前までの位置をつなぐか（光の粒は、何フレームで消えるか） */
    length: number;
    /** 光の粒・泡の数（ボール1つあたり。'sparkle'・'bubble' のときだけ） */
    dots?: number;
    /** 線: 芯の太さ（外側の光は3倍）。光の粒: いちばん新しい粒の大きさ。芯・外側の光の色（光の粒は2色を交互に）、濃さ */
    width: number;
    core: number;
    glow: number;
    alpha: number;
  };
  /** 演出の文字（英語のまま出す） */
  labels: { breach: string; clear: string; rush: string; rushSub: string };
  /**
   * 最後のファイアウォールの下にある、データの保管庫の見た目（クリアするとボールが吸い込まれる）。
   * db: データベース（標準）、chest: 宝箱、safe: 金庫、gem: 結晶
   */
  vault?: VaultKind;
}

export type VaultKind = 'db' | 'chest' | 'safe' | 'gem';

/** 合成音。sfx-synth.ts の関数と同じ形（まとめる処理や頻度の計算は audio.ts で共通に行う） */
export interface SoundSkin {
  hit: typeof playHit;
  breakLayer: typeof playBreak;
  impact: typeof playImpact;
  fail: typeof playFail;
  rushNote: typeof playRushNote;
  backdoor: typeof playBackdoor;
  /** 層の破壊で、合成音に WAV（samples.breach）を重ねるか */
  breakSample?: boolean;
  /** WAV を差し替えるとき（書かなかった音は標準の WAV、null なら鳴らさない）。見せ場の音は lumina-sfx から選ぶ */
  samples?: Partial<Record<SampleName, string | null>>;
  /** 差し替えた WAV の音量の倍率（WAV ごとに大きさが違うので、音量の目安に合わせる） */
  sampleGain?: Partial<Record<SampleName, number>>;
}

export interface ThemePack<Id extends string = string> {
  id: Id;
  /** 画面に出す名前と説明（tr を通した文を返す） */
  name(): string;
  desc(): string;
  /** オプションのボタンに出す見本の色 */
  swatch: number;
  visual: VisualSkin;
  sound: SoundSkin;
}
