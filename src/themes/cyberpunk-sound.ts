/**
 * サイバーパンクテーマの効果音（プリセット）。高めで鋭い電子音の「ピシュッ」「バチッ」。
 * 見せ場の音（クリア）は lumina-sfx の hologram-scan-ping（cyberpunk.ts の samples で差し替え）に、ここの合成音を重ねる。
 *
 * 作り方は仕様書「効果音の作り方」のルールに合わせる（音響コンセプトだけが「ネオンと電気」に変わる）
 * - 単純なビープ音・レトロゲーム風の電子音にしない: 音程が素早く落ちるサイン波（チャープ）に、5度上の三角波・
 *   オクターブ上のサイン波・帯域を動かすノイズ（「シュッ」）・放電の粒（「チチッ」）を重ねる。矩形波は使わない
 * - 低い衝撃は3段の音程（sound-kit の thump）
 * - 音量・余韻・ノイズ量・フィルターの周波数・音の間隔に、数%のランダムなばらつき
 * - 層の破壊・クリア・失敗・バックドアでは衝突音を一時的に下げる（ダッキング）
 * - 音量の目安は 衝突音（連打）＜ 購入・破壊・失敗 ＜ クリア
 * - 明るい音は D メジャーペンタトニック、暗い音は D マイナー
 *
 * 気持ちよさ重視だが耳に痛すぎないように
 * - 鋭さは 1〜5kHz に置き、ローパスで 6〜7kHz より上を丸める（全体の出口でも高域を少し下げている）
 * - どの音も短く（衝突は 50ms 前後）。連打・連続破壊では、頻度（density）で余韻と音量をさらに下げる
 * - 残響は少なめ（乾いたデジタルの空間）
 */
import { duckHits, grain, noteHz, partial, PENTA, release, rushStep, TAIL_TAUS, vary, type SynthOut } from '../sfx-synth';
import { crackle, swish, thump, voice } from './sound-kit';

/** 衝突音から残響への送り（スタンダードの 0.6 より少なく） */
const HIT_VERB = 0.2;

/**
 * 鋭い電子音の「ピッ」。音程が from 倍の高さから hz へ素早く落ちる（チャープ）。
 * 5度上の三角波とオクターブ上のサイン波を、同じように落として重ね、デジタルな色を足す。戻り値は鳴り終わる時刻
 */
function chirp(o: SynthOut, out: AudioNode, t: number, hz: number, level: number, decay: number, from = 1.8): number {
  const f = vary(from, 0.03);
  const glide = vary(0.018, 0.1);
  const d = vary(decay, 0.08);
  const end = partial(o, out, t, { type: 'sine', hz, level: vary(level, 0.05), decay: d, attack: 0.001, pitchFrom: f, glide });
  partial(o, out, t, { type: 'triangle', hz: hz * 1.5, level: vary(level * 0.22, 0.1), decay: d * 0.6, attack: 0.001, pitchFrom: f, glide, detuneCents: 8 });
  partial(o, out, t, { type: 'sine', hz: hz * 2, level: vary(level * 0.18, 0.1), decay: d * 0.4, attack: 0.001, pitchFrom: f, glide: glide * 0.7, detuneCents: -6 });
  return end;
}

/** 電気の放電の「チチッ」（2〜5kHz の細かい粒） */
function sparks(o: SynthOut, out: AudioNode, t: number, count: number, level: number): number {
  return crackle(o, out, t, { count, level, lo: 2000, hi: 5000, q: 4, gap: [0.003, 0.011], length: 0.004 });
}

/**
 * 放電の「ジッ」。少しずらした2本ののこぎり波を帯域で絞り、速く細かく途切れさせる（電気のうなり）。
 * len 秒で消える。戻り値は鳴り終わる時刻
 */
function buzz(o: SynthOut, out: AudioNode, t: number, hz: number, level: number, len: number): number {
  const { ctx } = o;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = vary(1800, 0.08);
  bp.Q.value = 1.1;
  const chop = ctx.createGain();
  chop.gain.value = 0.5;
  // 途切れ: 矩形の揺れで音量を 0〜1 の間で速く切り替える
  const lfo = ctx.createOscillator();
  lfo.type = 'square';
  lfo.frequency.value = vary(70, 0.1);
  const depth = ctx.createGain();
  depth.gain.value = 0.5;
  lfo.connect(depth).connect(chop.gain);
  const g = ctx.createGain();
  const tau = len / 3;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vary(level, 0.08), t + 0.002);
  g.gain.setTargetAtTime(0, t + 0.002, tau);
  const end = t + 0.002 + tau * TAIL_TAUS;
  for (const cents of [-12, 12]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = vary(hz, 0.01);
    osc.detune.value = cents;
    osc.connect(bp);
    osc.start(t);
    osc.stop(end);
  }
  bp.connect(chop).connect(g).connect(out);
  lfo.start(t);
  lfo.stop(end);
  return end;
}

/**
 * 衝突音（もっとも頻繁）。短く鋭い「ピシュッ」。
 * チャープの「ピッ」と、帯域が上から下へ動くノイズの「シュッ」。今の層の削れ具合で D5〜D6 を上る。
 * 数が多いほど少しだけ大きく、頻度が高いほど短く小さく
 */
export function cyberHit(o: SynthOut, count: number, progress: number, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const p = Math.max(0, Math.min(1, progress));
  const d = Math.max(0, Math.min(1, density));
  o.hitVerb.gain.setTargetAtTime(HIT_VERB * (1 - 0.8 * d), t, 0.25);
  const hz = vary(noteHz(PENTA[Math.min(5, Math.round(p * 5))] + 12), 0.012);
  const amount = Math.min(1, 0.55 + Math.log10(count + 1) * 0.15);
  const v = voice(o, o.hit, 4600 + p * 800, 0.17 * amount * (1 - 0.6 * d));
  const tail = 1 - 0.4 * d;
  let end = chirp(o, v.input, t, hz, 0.7, 0.045 * tail);
  end = Math.max(end, swish(o, v.input, t, { from: 7000, to: 2500, length: 0.02 * tail, level: 0.35 * (1 + 0.25 * d), q: 1.2 }));
  release(o, v.out, end);
}

/**
 * 層の破壊。電気が弾ける「バチッ」。
 * - ごく短い「パチッ」（帯域を素早く下げるノイズ）と、放電の粒「チチッ」
 * - 放電のうなり「ジッ」と、低い「ドッ」（3段の音程）
 * - チャープで、下の層ほど音階を上る（最後の1枚は D・A・D をすばやく）
 * 連続して壊れるほど（density）、余韻と音量を控えめにする
 */
export function cyberBreak(o: SynthOut, index: number, big: boolean, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const d = big ? 0 : Math.max(0, Math.min(1, density));
  const tail = 1 - 0.45 * d;
  duckHits(o, big ? 0.5 : 0.3, big ? 0.3 : 0.12, t);
  const v = voice(o, o.fx, big ? 6000 : 6200, (big ? 0.4 : 0.5) * (1 - 0.4 * d), (big ? 0.25 : 0.12) * (1 - 0.7 * d));

  let end = swish(o, v.input, t, { from: 5500, to: 1500, length: 0.012, level: 0.55 * (1 - 0.3 * d), q: 1.4 });
  end = Math.max(end, sparks(o, v.input, t + 0.004, big ? 9 : 6, 0.5 * (1 - 0.3 * d)));
  end = Math.max(end, buzz(o, v.input, t, noteHz(-24), big ? 0.32 : 0.24, (big ? 0.13 : 0.07) * tail));
  end = Math.max(end, thump(o, v.input, t, { hz: big ? 170 : 200, endHz: big ? 55 : 70, len: (big ? 0.24 : 0.14) * tail, level: big ? 0.6 : 0.45, edgeLp: 1400, airHz: 1500 }));
  const step = PENTA[Math.min(7, Math.floor(Math.min(index, 18) / 2.5))];
  const notes = big ? [step, step + 7, step + 12] : [step];
  notes.forEach((semi, i) => {
    end = Math.max(end, chirp(o, v.input, t + vary(0.008 + i * 0.035, 0.08), noteHz(semi + 12), big ? 0.42 : 0.4, (big ? 0.16 : 0.09) * tail, 1.6));
  });
  release(o, v.out, end);
}

/**
 * ステージクリア（weight 0〜1）。lumina-sfx の WAV（audio/cyber-clear.wav）に重ねる。
 * 低い「ドッ」（3段の音程）から、上へ駆け上がる「ピュイーン」と、上るチャープ（D・F#・A・D・F#）
 */
export function cyberImpact(o: SynthOut, weight: number, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const w = Math.max(0, Math.min(1, weight));
  duckHits(o, 0.3 + 0.2 * w, 0.4 + 0.2 * w, t);
  const v = voice(o, o.fx, 6500, 0.5 * (0.6 + 0.4 * w), 0.3);
  let end = thump(o, v.input, t, { hz: 140 - 10 * w, endHz: 45, len: 0.35 + 0.15 * w, level: 0.7, edgeLp: 1200, airHz: 1200 });
  end = Math.max(end, swish(o, v.input, t, { from: 700, to: 6000, length: 0.28, level: 0.16, q: 2, attack: 0.18 }));
  let nt = t + 0.05;
  [0, 4, 7, 12, 16].forEach((semi, i) => {
    end = Math.max(end, chirp(o, v.input, nt, noteHz(semi + 12), 0.32 - i * 0.02, 0.12 + i * 0.03, 1.4));
    nt += vary(0.055, 0.08);
  });
  release(o, v.out, end);
}

/**
 * 失敗。データが崩れる「ジジ…ズゥン」。
 * D マイナーの和音（D3・F3・A3）ののこぎり波を、ローパスを閉じながら速く途切れさせ（グリッチ）、
 * 低い「ドッ」（3段の音程）と、間をあけて落ちる放電の粒を重ねる
 */
export function cyberFail(o: SynthOut, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  duckHits(o, 0.6, 0.9, t);
  const v = voice(o, o.fx, 5000, 0.4, 0.2);
  let end = thump(o, v.input, t, { hz: 115, endHz: 38, len: 0.55, level: 0.75, edgeLp: 900, airHz: 900 });

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 2;
  lp.frequency.setValueAtTime(vary(3000, 0.06), t);
  lp.frequency.exponentialRampToValueAtTime(300, t + 0.7);
  const gate = ctx.createGain();
  gate.gain.value = 0.5;
  const lfo = ctx.createOscillator();
  lfo.type = 'square';
  lfo.frequency.setValueAtTime(vary(16, 0.1), t);
  lfo.frequency.linearRampToValueAtTime(7, t + 0.7);
  const depth = ctx.createGain();
  depth.gain.value = 0.5;
  lfo.connect(depth).connect(gate.gain);
  const g = ctx.createGain();
  const tau = 0.22;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vary(0.3, 0.05), t + 0.01);
  g.gain.setTargetAtTime(0, t + 0.15, tau);
  const chordEnd = t + 0.15 + tau * TAIL_TAUS;
  for (const semi of [-12, -9, -5]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(noteHz(semi), t);
    // 全体の音程を少し沈める（崩れていく）
    osc.frequency.exponentialRampToValueAtTime(noteHz(semi - 2), t + 0.7);
    osc.detune.value = (Math.random() - 0.5) * 14;
    osc.connect(lp);
    osc.start(t);
    osc.stop(chordEnd);
  }
  lp.connect(gate).connect(g).connect(v.input);
  lfo.start(t);
  lfo.stop(chordEnd);
  end = Math.max(end, chordEnd);
  end = Math.max(end, crackle(o, v.input, t + 0.08, { count: 6, level: 0.3, lo: 900, hi: 3500, q: 3, gap: [0.04, 0.09], length: 0.006 }));
  release(o, v.out, end);
}

/** DOPA RUSH の連鎖音。スタンダードと同じ音階の流れのチャープと、小さな放電の粒 */
export function cyberRushNote(o: SynthOut, combo: number, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const d = Math.max(0, Math.min(1, density));
  const v = voice(o, o.fx, 4800 + Math.min(combo, 20) * 40, 0.28 * (1 - 0.45 * d), 0.15 * (1 - 0.7 * d));
  let end = chirp(o, v.input, t, noteHz(rushStep(combo)), 0.5, 0.1 * (1 - 0.5 * d), 1.3);
  end = Math.max(end, sparks(o, v.input, t + 0.01, 2, 0.25));
  release(o, v.out, end);
}

/**
 * バックドア。現れたら「ピピッ」と小さく2回（衝突音を少しだけ下げる）。
 * 開いたら、上へ駆け上がるノイズの中をチャープのアルペジオが昇り、頂点で低い「ドッ」と和音（D・A・D・F#）が開く
 */
export function cyberBackdoor(o: SynthOut, open: boolean, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const v = voice(o, o.fx, open ? 6800 : 5500, open ? 0.42 : 0.24, open ? 0.3 : 0.2);
  let end: number;
  if (!open) {
    duckHits(o, 0.25, 0.3, t);
    end = chirp(o, v.input, t, noteHz(12), 0.5, 0.06, 1.3);
    end = Math.max(end, chirp(o, v.input, t + vary(0.1, 0.08), noteHz(19), 0.45, 0.07, 1.3));
  } else {
    duckHits(o, 0.55, 0.6, t);
    end = swish(o, v.input, t, { from: 600, to: 7000, length: 0.35, level: 0.18, q: 2, attack: 0.25 });
    let nt = t;
    [0, 4, 7, 12, 16, 19, 24].forEach((semi) => {
      end = Math.max(end, chirp(o, v.input, nt, noteHz(semi), 0.26, 0.07, 1.3));
      nt += vary(0.045, 0.08);
    });
    const peak = t + 0.34;
    end = Math.max(end, thump(o, v.input, peak, { hz: 150, endHz: 50, len: 0.3, level: 0.6, edgeLp: 1200, airHz: 1200 }));
    [0, 7, 12, 16].forEach((semi, i) => {
      end = Math.max(end, chirp(o, v.input, peak + i * 0.012, noteHz(semi + 12), 0.22, 0.35, 1.15));
    });
    grain(o, v.input, peak, { hz: vary(3000, 0.1), q: 1, level: 0.3, length: 0.01 });
  }
  release(o, v.out, end);
}
