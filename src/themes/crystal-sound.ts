/**
 * クリスタルテーマの効果音（プリセット）。透き通ったベル・ガラス・チャイムの「チリン」「キラン」。高級感と爽快感。
 * 見せ場の音は lumina-sfx（crystal.ts の samples）: クリアは rune-puzzle-solved、購入は crystal-pickup-tick、
 * 層の破壊には arcade-glass-cluster-scattering を重ねる。
 *
 * 音響コンセプト「宝石のベル」。スタンダード（「データの結晶」: ガラスを指ではじく三角波）と区別するため、
 * 鳴りは FM 合成のベル（打った瞬間だけ倍音が多く明るい「チ」、すぐに澄んだサイン波の「リーン」へ落ち着く）にし、
 * ほんの少しずらした2本目で、ゆっくりうなる「揺らぎ」（チリーン）を足す。
 *
 * 作り方は仕様書「効果音の作り方」のルールに合わせる
 * - 単純なビープ音にしない: FM のベル・ずらした2本目・高い部分音・ノイズの粒を重ねる
 * - 低い衝撃は3段の音程（sound-kit の thump）
 * - 音量・余韻・ノイズ量・フィルターの周波数・音の間隔に、数%のランダムなばらつき
 * - 層の破壊・クリア・失敗・バックドアでは衝突音を一時的に下げる（ダッキング）
 * - 音量の目安は 衝突音（連打）＜ 購入・破壊・失敗 ＜ クリア
 * - 明るい音は D メジャーペンタトニック、暗い音は D マイナー
 *
 * 連続ヒットでうるさくしない
 * - 衝突は小さく短い「チン」。頻度（density）が高いほど、余韻・FM の明るさ・残響を下げる
 * - 高い音はローパスで 6〜7kHz より上を丸める
 */
import { duckHits, grain, noteHz, PENTA, release, rushStep, setHitVerb, TAIL_TAUS, vary, type SynthOut } from '../sfx-synth';
import { swish, thump, voice } from './sound-kit';

/**
 * FM 合成のベルの1音。サイン波（hz）の周波数を、ratio 倍の周波数のサイン波で揺らす。
 * 揺らす深さ（index）は打った瞬間だけ大きく、bright 秒ほどで消えるので、「チ」と明るく鳴ってから澄んだ「リーン」になる。
 * shimmer（セント）だけずらした2本目を重ねて、ゆっくりうなる揺らぎを出す。戻り値は鳴り終わる時刻
 */
function fmBell(
  o: SynthOut, out: AudioNode, t: number, hz: number, level: number, decay: number,
  opts: { ratio?: number; index?: number; bright?: number; shimmer?: number } = {},
): number {
  const { ctx } = o;
  const d = vary(decay, 0.06);
  const lv = vary(level, 0.05);
  const ratio = opts.ratio ?? 3.5;
  const index = vary(opts.index ?? 1.4, 0.1);
  const bright = vary(opts.bright ?? 0.04, 0.1);
  const attack = 0.002;
  const fall = t + attack + d * 0.2;
  const tau = d * 0.3;
  const end = fall + tau * TAIL_TAUS;
  const shimmer = opts.shimmer ?? 4;
  [0, shimmer].forEach((cents, k) => {
    const car = ctx.createOscillator();
    car.type = 'sine';
    car.frequency.value = hz;
    car.detune.value = cents + (Math.random() - 0.5) * 4;
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.value = hz * ratio;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(index * hz * ratio * (k ? 0.5 : 1), t);
    depth.gain.setTargetAtTime(0, t + 0.001, bright / 3);
    mod.connect(depth).connect(car.frequency);
    const g = ctx.createGain();
    const l = k ? lv * 0.45 : lv;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(l, t + attack);
    g.gain.setTargetAtTime(l * 0.5, t + attack, d * 0.1);
    g.gain.setTargetAtTime(0, fall, tau);
    car.connect(g).connect(out);
    car.start(t);
    mod.start(t);
    car.stop(end);
    mod.stop(t + 0.001 + bright * TAIL_TAUS);
  });
  return end;
}

/** 高いきらめき（「シャラ」）。高い帯域のノイズの粒を、少しずつ下へ散らす */
function glitter(o: SynthOut, out: AudioNode, t: number, count: number, level: number, spread: number): void {
  for (let i = 0; i < count; i++) {
    const gt = t + (i / count) * spread + Math.random() * 0.015;
    grain(o, out, gt, { hz: vary(6200 - (2400 * i) / count, 0.12), q: 6, level: vary(level * (1 - i / (count + 3)), 0.2), length: vary(0.02, 0.2) });
  }
}

/**
 * 衝突音（もっとも頻繁）。小さく短い、澄んだ「チン」。
 * 今の層の削れ具合で A5〜A6 を上る。数が多いほど少しだけ大きく、頻度が高いほど短く・小さく・明るさ控えめ
 */
export function crystalHit(o: SynthOut, count: number, progress: number, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const p = Math.max(0, Math.min(1, progress));
  const d = Math.max(0, Math.min(1, density));
  setHitVerb(o, d, t);
  const hz = noteHz(PENTA[3 + Math.min(5, Math.round(p * 5))] + 12);
  const amount = Math.min(1, 0.55 + Math.log10(count + 1) * 0.15);
  const v = voice(o, o.hit, 5200, 0.14 * amount * (1 - 0.6 * d));
  const end = fmBell(o, v.input, t, hz, 0.8, 0.14 * (1 - 0.5 * d), { index: 1.1 * (1 - 0.4 * d), bright: 0.025, shimmer: 5 });
  // ガラスに触れた瞬間のごく小さな粒
  grain(o, v.input, t, { hz: vary(4200, 0.1), q: 2, level: vary(0.12, 0.2), length: 0.006 });
  release(o, v.out, end);
}

/**
 * 層の破壊。結晶が弾ける「キラン…シャラ」（lumina-sfx のガラスが散る WAV に重ねる）。
 * - 小さな低い「ドッ」（3段の音程）で重さを出す
 * - ベルの和音（今の音と5度上）で「キラン」。下の層ほど音階を上る。最後の1枚は D・A・D・F# が順に開く
 * - 高いきらめきの粒
 * 連続して壊れるほど（density）、余韻と音量を控えめにする
 */
export function crystalBreak(o: SynthOut, index: number, big: boolean, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const d = big ? 0 : Math.max(0, Math.min(1, density));
  const tail = 1 - 0.45 * d;
  duckHits(o, big ? 0.5 : 0.3, big ? 0.3 : 0.12, t);
  const v = voice(o, o.fx, big ? 7000 : 6500, (big ? 0.32 : 0.28) * (1 - 0.5 * d), (big ? 0.5 : 0.3) * (1 - 0.7 * d));
  let end = thump(o, v.input, t, { hz: big ? 160 : 180, endHz: big ? 55 : 70, len: (big ? 0.26 : 0.15) * tail, level: big ? 0.5 : 0.38, edgeLp: 1500, airHz: 2000 });
  const step = PENTA[Math.min(7, Math.floor(Math.min(index, 18) / 2.5))] + 12;
  const notes = big ? [step, step + 7, step + 12, step + 16] : [step, step + 7];
  notes.forEach((semi, i) => {
    const nt = t + 0.004 + vary(i * (big ? 0.05 : 0.025), 0.1);
    end = Math.max(end, fmBell(o, v.input, nt, noteHz(semi), (big ? 0.42 : 0.45) * (i ? 0.7 : 1), (big ? 0.9 : 0.4) * tail, { index: 1.6, bright: 0.05 }));
  });
  glitter(o, v.input, t + 0.01, big ? 10 : 5, big ? 0.3 : 0.24, (big ? 0.35 : 0.15) * tail);
  release(o, v.out, end);
}

/**
 * ステージクリア（weight 0〜1）。lumina-sfx の WAV（audio/crystal-clear.wav）に重ねる。
 * 低い「ドッ」（3段の音程）と、上へ駆け上がる空気、ハープのように駆け上がるベル（D・F#・A・B・D・F#・A）と、
 * 頂点で長く響く和音（D・A・D・F#）
 */
export function crystalImpact(o: SynthOut, weight: number, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const w = Math.max(0, Math.min(1, weight));
  duckHits(o, 0.3 + 0.2 * w, 0.4 + 0.2 * w, t);
  const v = voice(o, o.fx, 7000, 0.34 * (0.6 + 0.4 * w), 0.45);
  let end = thump(o, v.input, t, { hz: 135 - 10 * w, endHz: 42, len: 0.35 + 0.15 * w, level: 0.75, edgeLp: 1000, airHz: 1500 });
  end = Math.max(end, swish(o, v.input, t, { from: 1500, to: 7000, length: 0.3, level: 0.08, q: 2.5, attack: 0.2 }));
  let nt = t + 0.03;
  [0, 4, 7, 9, 12, 16, 19].forEach((semi) => {
    end = Math.max(end, fmBell(o, v.input, nt, noteHz(semi + 12), 0.24, 0.35, { index: 1.3 }));
    nt += vary(0.04, 0.1);
  });
  [0, 7, 12, 16].forEach((semi, i) => {
    end = Math.max(end, fmBell(o, v.input, nt + i * 0.012, noteHz(semi + 12), 0.2, 1.1 + 0.3 * w, { index: 1, shimmer: 6 }));
  });
  glitter(o, v.input, nt, 8, 0.2, 0.4);
  release(o, v.out, end);
}

/**
 * 失敗。曇ったベルが D マイナー（A・F・D）で下りる。少しずつ音程が下がって濁り、低い「ドッ」（3段の音程）を重ねる
 */
export function crystalFail(o: SynthOut, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  duckHits(o, 0.6, 0.9, t);
  const v = voice(o, o.fx, 3500, 0.4, 0.4);
  let end = thump(o, v.input, t, { hz: 115, endHz: 38, len: 0.55, level: 0.75, edgeLp: 800, airHz: 900 });
  let nt = t + 0.02;
  [-3, -7, -12].forEach((semi) => {
    // 揺らぎを大きく（濁り）、FM の明るさは控えめに
    end = Math.max(end, fmBell(o, v.input, nt, noteHz(semi), 0.42, 0.7, { ratio: 2.4, index: 0.9, shimmer: 18 }));
    nt += vary(0.14, 0.08);
  });
  release(o, v.out, end);
}

/** DOPA RUSH の連鎖音。スタンダードと同じ音階の流れの、短いベルと小さなきらめき */
export function crystalRushNote(o: SynthOut, combo: number, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const d = Math.max(0, Math.min(1, density));
  const v = voice(o, o.fx, 6500, 0.24 * (1 - 0.45 * d), 0.3 * (1 - 0.7 * d));
  const end = fmBell(o, v.input, t, noteHz(rushStep(combo)), 0.6, 0.3 * (1 - 0.5 * d), { index: 1.3 });
  glitter(o, v.input, t + 0.01, 2, 0.15, 0.04);
  release(o, v.out, end);
}

/**
 * バックドア。現れたら「チリン」と小さく2音（衝突音を少しだけ下げる）。
 * 開いたら、上へ駆け上がる空気の中をベルが昇り、頂点で低い「ドッ」と和音（D・A・D・F#）が開く
 */
export function crystalBackdoor(o: SynthOut, open: boolean, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const v = voice(o, o.fx, open ? 7000 : 6000, open ? 0.36 : 0.22, open ? 0.45 : 0.35);
  let end: number;
  if (!open) {
    duckHits(o, 0.25, 0.3, t);
    end = fmBell(o, v.input, t, noteHz(19), 0.5, 0.35);
    end = Math.max(end, fmBell(o, v.input, t + vary(0.11, 0.08), noteHz(24), 0.45, 0.45));
  } else {
    duckHits(o, 0.55, 0.6, t);
    end = swish(o, v.input, t, { from: 800, to: 7000, length: 0.35, level: 0.1, q: 2.5, attack: 0.25 });
    let nt = t;
    [0, 4, 7, 12, 16, 19, 24].forEach((semi) => {
      end = Math.max(end, fmBell(o, v.input, nt, noteHz(semi + 7), 0.22, 0.25, { index: 1.2 }));
      nt += vary(0.045, 0.08);
    });
    const peak = t + 0.34;
    end = Math.max(end, thump(o, v.input, peak, { hz: 150, endHz: 50, len: 0.3, level: 0.6, edgeLp: 1000, airHz: 1500 }));
    [0, 7, 12, 16].forEach((semi, i) => {
      end = Math.max(end, fmBell(o, v.input, peak + i * 0.012, noteHz(semi + 12), 0.2, 0.9, { index: 1, shimmer: 6 }));
    });
    glitter(o, v.input, peak, 6, 0.2, 0.3);
  }
  release(o, v.out, end);
}
