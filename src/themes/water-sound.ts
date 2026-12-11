/**
 * ウォーターテーマの効果音（プリセット）。短い水滴・泡・軽い水の音の「ポチャン」「プクッ」「チャプッ」。爽やかで心地よく。
 * 見せ場の音は lumina-sfx（water.ts の samples）: 層の破壊には軽い水しぶきの shallow-water-footstep、クリアは shallow-water-burst の水しぶき、
 * 購入は potion-bottle-fizz。
 *
 * 音響コンセプト「水滴と泡」。水滴の「プクッ」は、水に入った空気の泡が縮みながら鳴る音で、音程が素早く上がる澄んだ音になる。
 * これをゲーム的に、音階に乗せたサイン波の上昇（チャープ）で作る。リアルな水の録音らしさより、気持ちよさを優先する
 *
 * 作り方は仕様書「効果音の作り方」のルールに合わせる
 * - 単純なビープ音にしない: 上がるサイン波に、オクターブ上の小さな上昇・水面に触れる「チャ」のノイズ・あとから続く小さな泡を重ねる
 * - 低い衝撃（「ポチャン」の「ポ」）は3段の音程（sound-kit の thump）
 * - 音量・余韻・ノイズ量・フィルターの周波数・音の間隔に、数%のランダムなばらつき
 * - 層の破壊・クリア・失敗・バックドアでは衝突音を一時的に下げる（ダッキング）
 * - 音量の目安は 衝突音（連打）＜ 購入・破壊・失敗 ＜ クリア
 * - 明るい音は D メジャーペンタトニック、暗い音は D マイナー
 *
 * 連続再生で濁らないように
 * - どの音も短く（衝突は 40ms 前後）、残響は少なめ。頻度（density）が高いほど、さらに短く小さく
 * - 高い音はローパスで 5〜6kHz より上を丸める
 */
import { duckHits, noteHz, partial, PENTA, release, rushStep, vary, type SynthOut } from '../sfx-synth';
import { swish, thump, voice } from './sound-kit';

/** 衝突音から残響への送り（スタンダードの 0.6 より少なく。水の音は残響が多いと濁る） */
const HIT_VERB = 0.15;

/**
 * 泡の「プクッ」。from 倍の低さから hz まで、rise 秒で音程が上がるサイン波（水滴の音）に、
 * オクターブ上の小さな上昇を重ねる。戻り値は鳴り終わる時刻
 */
function bubble(o: SynthOut, out: AudioNode, t: number, hz: number, level: number, decay: number, from = 0.6, rise = 0.03): number {
  const d = vary(decay, 0.08);
  const r = vary(rise, 0.1);
  const f = vary(from, 0.04);
  const end = partial(o, out, t, { type: 'sine', hz, level: vary(level, 0.06), decay: d, attack: 0.002, pitchFrom: f, glide: r });
  partial(o, out, t, { type: 'sine', hz: hz * 2, level: vary(level * 0.12, 0.15), decay: d * 0.5, attack: 0.002, pitchFrom: f, glide: r * 0.8 });
  return end;
}

/** 水面に触れる「チャ」（帯域を下げていく、ごく短いノイズ） */
function splash(o: SynthOut, out: AudioNode, t: number, level: number, length = 0.02): number {
  return swish(o, out, t, { from: 4500, to: 1200, length, level, q: 0.9 });
}

/** あとから続く小さな泡（「プクプク」）。音程は base のまわりで、少しずつ高く・小さく */
function trailingBubbles(o: SynthOut, out: AudioNode, t: number, count: number, base: number, level: number, spread: number): number {
  let end = t;
  for (let i = 0; i < count; i++) {
    const bt = t + vary((spread * (i + 1)) / count, 0.25);
    const hz = base * vary(1 + i * 0.18, 0.08);
    end = Math.max(end, bubble(o, out, bt, hz, level * (1 - i / (count + 2)), 0.035, 0.55, 0.02));
  }
  return end;
}

/**
 * 衝突音（もっとも頻繁）。小さく短い水滴の「プクッ」。
 * 今の層の削れ具合で D5〜D6 を上る。数が多いほど少しだけ大きく、頻度が高いほど短く・小さく
 */
export function waterHit(o: SynthOut, count: number, progress: number, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const p = Math.max(0, Math.min(1, progress));
  const d = Math.max(0, Math.min(1, density));
  o.hitVerb.gain.setTargetAtTime(HIT_VERB * (1 - 0.8 * d), t, 0.25);
  const hz = vary(noteHz(PENTA[Math.min(5, Math.round(p * 5))] + 12), 0.015);
  const amount = Math.min(1, 0.55 + Math.log10(count + 1) * 0.15);
  const v = voice(o, o.hit, 5000, 0.2 * amount * (1 - 0.6 * d));
  const end = bubble(o, v.input, t, hz, 0.8, 0.045 * (1 - 0.4 * d));
  splash(o, v.input, t, 0.12 * (1 + 0.3 * d), 0.012);
  release(o, v.out, end);
}

/**
 * 層の破壊。さわやかで軽い「チャプッ・ポロン」（lumina-sfx の軽い水しぶきの WAV に重ねる）。
 * - 重さは控えめ: 小さく高めの「トッ」（3段の音程）だけ
 * - 水面がはねる「チャ」（明るい帯域のノイズ）
 * - 音階を上る泡（下の層ほど高い）と、そのオクターブ上の小さな泡、あとから続く高い小さな泡
 * - 最後の1枚（big）: 泡が D・A・D と順に上がる
 * 連続して壊れるほど（density）、泡の数と音量を控えめにする
 */
export function waterBreak(o: SynthOut, index: number, big: boolean, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const d = big ? 0 : Math.max(0, Math.min(1, density));
  const tail = 1 - 0.45 * d;
  duckHits(o, big ? 0.5 : 0.3, big ? 0.3 : 0.12, t);
  const v = voice(o, o.fx, 6000, (big ? 0.34 : 0.3) * (1 - 0.45 * d), (big ? 0.2 : 0.1) * (1 - 0.7 * d));
  let end = thump(o, v.input, t, { hz: big ? 240 : 280, endHz: big ? 110 : 130, len: (big ? 0.12 : 0.08) * tail, level: big ? 0.25 : 0.18, edgeLp: 1800, airHz: 2000 });
  end = Math.max(end, splash(o, v.input, t, 0.3 * (1 - 0.3 * d), 0.03));
  const step = PENTA[Math.min(7, Math.floor(Math.min(index, 18) / 2.5))];
  const notes = big ? [step, step + 7, step + 12] : [step];
  notes.forEach((semi, i) => {
    const nt = t + vary(0.01 + i * 0.05, 0.1);
    end = Math.max(end, bubble(o, v.input, nt, noteHz(semi + 12), 0.6, (big ? 0.1 : 0.07) * tail, 0.6, 0.03));
    end = Math.max(end, bubble(o, v.input, nt + 0.025, noteHz(semi + 24), 0.22, 0.04 * tail, 0.7, 0.02));
  });
  end = Math.max(end, trailingBubbles(o, v.input, t + 0.05, big ? 5 : d > 0.5 ? 1 : 3, noteHz(step + 19), 0.2, (big ? 0.22 : 0.1) * tail));
  release(o, v.out, end);
}

/**
 * ステージクリア（weight 0〜1）。lumina-sfx の水しぶきの WAV（audio/water-clear.wav）に重ねる。
 * 低い「ドッ」（3段の音程）と、上へ流れる空気、泡が D・F#・A・D・F#・A と駆け上がり、最後に小さな泡がはじける
 */
export function waterImpact(o: SynthOut, weight: number, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const w = Math.max(0, Math.min(1, weight));
  duckHits(o, 0.3 + 0.2 * w, 0.4 + 0.2 * w, t);
  const v = voice(o, o.fx, 6000, 0.36 * (0.6 + 0.4 * w), 0.3);
  let end = thump(o, v.input, t, { hz: 135 - 10 * w, endHz: 42, len: 0.35 + 0.15 * w, level: 0.75, edgeLp: 900, airHz: 900 });
  end = Math.max(end, swish(o, v.input, t, { from: 600, to: 4000, length: 0.3, level: 0.07, q: 1.5, attack: 0.2 }));
  let nt = t + 0.06;
  [0, 4, 7, 12, 16, 19].forEach((semi, i) => {
    end = Math.max(end, bubble(o, v.input, nt, noteHz(semi + 12), 0.4 - i * 0.02, 0.1 + i * 0.015, 0.6, 0.03));
    nt += vary(0.055, 0.1);
  });
  end = Math.max(end, trailingBubbles(o, v.input, nt, 4, noteHz(24), 0.2, 0.2));
  release(o, v.out, end);
}

/**
 * 失敗。水に沈んでいく「ゴボッ…」。D マイナー（A・F・D）で、低くなっていく泡（音程が下がりながら鳴る）と、低い「ドッ」（3段の音程）
 */
export function waterFail(o: SynthOut, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  duckHits(o, 0.6, 0.9, t);
  const v = voice(o, o.fx, 3000, 0.42, 0.2);
  let end = thump(o, v.input, t, { hz: 115, endHz: 38, len: 0.55, level: 0.75, edgeLp: 800, airHz: 700 });
  let nt = t + 0.03;
  [-3, -7, -12].forEach((semi) => {
    // 上から落ちる音程（沈む泡）
    end = Math.max(end, bubble(o, v.input, nt, noteHz(semi), 0.5, 0.18, 1.5, 0.08));
    nt += vary(0.15, 0.08);
  });
  end = Math.max(end, trailingBubbles(o, v.input, t + 0.1, 4, noteHz(-12), 0.18, 0.5));
  release(o, v.out, end);
}

/** DOPA RUSH の連鎖音。スタンダードと同じ音階の流れの泡と、小さな「チャ」 */
export function waterRushNote(o: SynthOut, combo: number, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const d = Math.max(0, Math.min(1, density));
  const v = voice(o, o.fx, 5500, 0.26 * (1 - 0.45 * d), 0.15 * (1 - 0.7 * d));
  const end = bubble(o, v.input, t, noteHz(rushStep(combo)), 0.65, 0.09 * (1 - 0.4 * d), 0.6, 0.03);
  splash(o, v.input, t, 0.1, 0.015);
  release(o, v.out, end);
}

/**
 * バックドア。現れたら「プクッ」と小さく2回（衝突音を少しだけ下げる）。
 * 開いたら、上へ流れる空気の中を泡が昇り、頂点で低い「ドッ」と、泡の和音（D・A・D・F#）がはじける
 */
export function waterBackdoor(o: SynthOut, open: boolean, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const v = voice(o, o.fx, open ? 6000 : 5000, open ? 0.38 : 0.26, open ? 0.3 : 0.2);
  let end: number;
  if (!open) {
    duckHits(o, 0.25, 0.3, t);
    end = bubble(o, v.input, t, noteHz(12), 0.55, 0.08);
    end = Math.max(end, bubble(o, v.input, t + vary(0.11, 0.08), noteHz(19), 0.5, 0.09));
  } else {
    duckHits(o, 0.55, 0.6, t);
    end = swish(o, v.input, t, { from: 500, to: 4500, length: 0.35, level: 0.09, q: 1.5, attack: 0.25 });
    let nt = t;
    [0, 4, 7, 12, 16, 19, 24].forEach((semi) => {
      end = Math.max(end, bubble(o, v.input, nt, noteHz(semi), 0.32, 0.07));
      nt += vary(0.045, 0.08);
    });
    const peak = t + 0.34;
    end = Math.max(end, thump(o, v.input, peak, { hz: 150, endHz: 50, len: 0.3, level: 0.6, edgeLp: 900, airHz: 900 }));
    [0, 7, 12, 16].forEach((semi, i) => {
      end = Math.max(end, bubble(o, v.input, peak + i * 0.03, noteHz(semi + 12), 0.3, 0.15, 0.6, 0.03));
    });
    splash(o, v.input, peak, 0.2, 0.04);
  }
  release(o, v.out, end);
}
