/**
 * Web Audio API で合成する効果音（WAV の音はそのまま audio.ts で鳴らす）。
 *
 * 音響コンセプト「データの結晶」
 * - 澄んだガラスや金属のような響き（ややずらしたサイン波・三角波と、倍音からずれた高い部分音）と、
 *   柔らかいデジタルの粒（帯域を絞ったノイズ）を重ねる
 * - すべて D を中心にした和音の上に置く（明るい音は D メジャーペンタトニック、暗い音は D マイナー）
 * - どの音もローパスで高い音を丸め、短い残響で同じ空間に置く
 * - 種類ごとのバスで音量の上限をかけ、最後に全体のリミッターを通す
 * - 重要度が上がるほど、音の層・音域の広さ・余韻の長さを増やす
 *
 * 大量の衝突への対策
 * - 衝突は audio.ts で 0.045 秒ごとに1回へまとめる（同時に鳴る衝突音は最大でも7〜8個）
 * - 衝突の頻度（HitDensity）が上がるほど、1回ごとの余韻を短く・小さくし、残響への送りも減らす
 * - 衝突音の残響は、衝突音のコンプレッサーを通ったあとから1本だけ送る（重なっても残響が膨らまない）
 * - クリアや失敗のときは衝突音を少し下げ（ダッキング）、大事な音を聞こえやすくする
 *
 * ここの play〜 は「スタンダード」テーマの音。partial・grain・bell などの部品は、
 * ほかのテーマ（src/themes/）の音を組み立てるためにも export している
 */

/** D4 */
export const ROOT_HZ = 293.66;
/** D メジャーペンタトニック（半音）。2オクターブ分 */
export const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
/**
 * 音量のエンベロープを 0 へ向かわせたあと、この時定数ぶん待ってから止める
 * （e^-6 ≈ 0.25%。止める瞬間の段差でプツッと鳴らないように）
 */
export const TAIL_TAUS = 6;

export function noteHz(semitones: number): number {
  return ROOT_HZ * Math.pow(2, semitones / 12);
}

/** x を ±pct の範囲でわずかにばらつかせる（同じ音のくり返しで機械的に聞こえないように） */
export function vary(x: number, pct: number): number {
  return x * (1 + (Math.random() * 2 - 1) * pct);
}

export interface SynthOut {
  ctx: BaseAudioContext;
  /** 衝突音のバス（頻繁に重なるので、コンプレッサーで上限をかける） */
  hit: AudioNode;
  /** 衝突音を一時的に下げるためのつまみ（ダッキング） */
  hitDuck: GainNode;
  /** 衝突音から残響への送り（頻度に応じて下げる） */
  hitVerb: GainNode;
  /** そのほかの合成音のバス */
  fx: AudioNode;
  /** 短い残響への送り */
  verb: AudioNode;
  /** 0.5秒のホワイトノイズ */
  noise: AudioBuffer;
}

/** 衝突音から残響への送りの基本量（頻度 0 のとき） */
const HIT_VERB = 0.6;

/**
 * 全体の出口（ゲームと試聴ページで共通）。
 * 音量 → 軽いまとめ役のコンプレッサー → 音割れを防ぐリミッター → スピーカー。
 * 戻り値の master に、WAV と合成音の両方をつなぐ。
 */
export function createMaster(ctx: BaseAudioContext, volume: number): GainNode {
  // まとめ役: 大きな音が重なったときだけ、ゆるやかに抑える（ポンプのように揺れない設定）
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -20;
  glue.knee.value = 8;
  glue.ratio.value = 2.5;
  glue.attack.value = 0.006;
  glue.release.value = 0.2;
  // リミッター: ここを超える音だけを素早く止める
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.08;
  const master = ctx.createGain();
  master.gain.value = volume;
  master.connect(glue).connect(limiter).connect(ctx.destination);
  return master;
}

/** 合成音の出口を作る。dest は createMaster の master */
export function createSynthOut(ctx: BaseAudioContext, dest: AudioNode): SynthOut {
  // 全体: 耳に刺さる帯域を少し下げてから出す
  const tone = ctx.createBiquadFilter();
  tone.type = 'highshelf';
  tone.frequency.value = 6500;
  tone.gain.value = -6;
  tone.connect(dest);

  // 短い残響（小さな金属の部屋）。高い音は返さない
  const verbIn = ctx.createGain();
  const conv = ctx.createConvolver();
  conv.buffer = impulse(ctx, 0.9, 3.2);
  const verbLp = ctx.createBiquadFilter();
  verbLp.type = 'lowpass';
  verbLp.frequency.value = 4200;
  const verbOut = ctx.createGain();
  verbOut.gain.value = 0.35;
  verbIn.connect(conv).connect(verbLp).connect(verbOut).connect(tone);

  // 衝突音のバス: 数が増えても音量が上がりすぎないように、強めに抑える。
  // アタックを少しだけ遅くして、1回ごとの打撃感（頭の部分）は通す
  const hitIn = ctx.createGain();
  hitIn.gain.value = 0.7;
  const hitComp = ctx.createDynamicsCompressor();
  hitComp.threshold.value = -24;
  hitComp.knee.value = 6;
  hitComp.ratio.value = 8;
  hitComp.attack.value = 0.004;
  hitComp.release.value = 0.1;
  const hitOut = ctx.createGain();
  // WAV（破壊・クリア）より一段下に置く。連打しても報酬の音が埋もれないように
  hitOut.gain.value = 0.4;
  const hitDuck = ctx.createGain();
  hitIn.connect(hitComp).connect(hitOut).connect(hitDuck).connect(tone);
  // 残響へは、コンプレッサーを通ったあとから1本だけ送る（何百回重なっても残響の入り口は上限つき）
  const hitVerb = ctx.createGain();
  hitVerb.gain.value = HIT_VERB;
  hitDuck.connect(hitVerb).connect(verbIn);

  const fx = ctx.createGain();
  fx.gain.value = 0.9;
  fx.connect(tone);

  const len = Math.floor(ctx.sampleRate * 0.5);
  const noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

  return { ctx, hit: hitIn, hitDuck, hitVerb, fx, verb: verbIn, noise };
}

/** 残響のインパルス応答（左右で少し違うノイズを、なめらかに減衰させる） */
function impulse(ctx: BaseAudioContext, seconds: number, decay: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let prev = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // 軽くならして、ザラつきを抑える
      prev = prev * 0.55 + (Math.random() * 2 - 1) * 0.45;
      // 最初の数ミリ秒は立ち上がりをなめらかに
      const fadeIn = Math.min(1, i / (ctx.sampleRate * 0.004));
      d[i] = prev * Math.pow(1 - t, decay) * fadeIn;
    }
  }
  return buf;
}

/**
 * 衝突の頻度を 0〜1 で返す。0.045 秒ごとに鳴り続けると 1、ときどきなら 0 に近い。
 * 最近鳴った回数を、0.5 秒で薄れていく「熱」としてためる。
 */
export class HitDensity {
  private heat = 0;
  private last = -Infinity;

  next(now: number): number {
    this.heat = this.heat * Math.exp(-(now - this.last) / 0.5) + 1;
    this.last = now;
    // 0.045 秒ごとだと熱は約 11.6、0.2 秒ごとだと約 3
    return Math.max(0, Math.min(1, (this.heat - 1.5) / 9.5));
  }
}

/** 衝突音の残響への送りを、頻度に合わせてなめらかに変える */
export function setHitVerb(o: SynthOut, density: number, t: number): void {
  o.hitVerb.gain.setTargetAtTime(HIT_VERB * (1 - 0.8 * density), t, 0.25);
}

/**
 * 衝突音を一時的に下げる（クリアや失敗など、大事な音を聞こえやすくする）。
 * depth は下げる割合（0.5 で半分）、hold 秒そのままにしてから戻す。
 */
export function duckHits(o: SynthOut, depth: number, hold: number, at?: number): void {
  const t = at ?? o.ctx.currentTime;
  const g = o.hitDuck.gain;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(1 - depth, t, 0.015);
  g.setTargetAtTime(1, t + hold, 0.25);
}

/**
 * 1つの部分音（オシレーター）を、決めたエンベロープで鳴らす。
 * 2段の減衰: 最初に素早く落ちて（打撃感）、そのあと自然に消える。止めるのは十分に小さくなってから
 */
export function partial(
  o: SynthOut, out: AudioNode, t: number, opts: {
    type: OscillatorType; hz: number; level: number; decay: number;
    /** 鳴り始めの音程の倍率（そこから hz へ glide 秒で落ちる） */
    pitchFrom?: number; glide?: number; detuneCents?: number; attack?: number;
  },
): number {
  const { ctx } = o;
  const osc = ctx.createOscillator();
  osc.type = opts.type;
  const glide = opts.glide ?? 0.015;
  osc.frequency.setValueAtTime(opts.hz * (opts.pitchFrom ?? 1), t);
  if (opts.pitchFrom && opts.pitchFrom !== 1) osc.frequency.exponentialRampToValueAtTime(opts.hz, t + glide);
  if (opts.detuneCents) osc.detune.value = opts.detuneCents;
  const g = ctx.createGain();
  const attack = opts.attack ?? 0.002;
  const fall = t + attack + opts.decay * 0.25;
  const tau = opts.decay * 0.3;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(opts.level, t + attack);
  g.gain.setTargetAtTime(opts.level * 0.4, t + attack, opts.decay * 0.12);
  g.gain.setTargetAtTime(0, fall, tau);
  osc.connect(g).connect(out);
  const end = fall + tau * TAIL_TAUS;
  osc.start(t);
  osc.stop(end);
  return end;
}

/** 帯域を絞ったノイズの粒 */
export function grain(o: SynthOut, out: AudioNode, t: number, opts: { hz: number; q: number; level: number; length: number }): void {
  const { ctx } = o;
  const src = ctx.createBufferSource();
  src.buffer = o.noise;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = opts.hz;
  bp.Q.value = opts.q;
  const g = ctx.createGain();
  const tau = opts.length / 4;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(opts.level, t + 0.001);
  g.gain.setTargetAtTime(0, t + 0.001, tau);
  src.connect(bp).connect(g).connect(out);
  src.start(t, Math.random() * 0.4, 0.001 + tau * TAIL_TAUS);
}

/**
 * 「ドン」の音程の動き（3段）。単純に下がるだけの電子音にしないため:
 * 1. 一瞬だけ高いところから素早く本来の音程へ（叩いた瞬間の芯）
 * 2. そこから素早く沈む（胴の鳴り）
 * 3. 最後はゆっくり低い音程に落ち着く（余韻）
 */
export function thumpPitch(f: AudioParam, t: number, hz: number, endHz: number, len: number): void {
  f.setValueAtTime(hz * 1.7, t);
  f.exponentialRampToValueAtTime(hz, t + 0.012);
  f.exponentialRampToValueAtTime(endHz * 1.35, t + 0.012 + len * 0.22);
  f.setTargetAtTime(endHz, t + 0.012 + len * 0.22, len * 0.35);
}

/** 鳴り終わったら出口のつなぎを外す（OfflineAudioContext では何もしない） */
export function release(o: SynthOut, node: AudioNode, end: number): void {
  const { ctx } = o;
  if (ctx instanceof AudioContext) setTimeout(() => node.disconnect(), (end - ctx.currentTime + 0.2) * 1000);
}

/**
 * 失敗音（暗い系統）。データが崩れ落ちていくような「ズゥン…」。
 * - D マイナーの和音（D3・F3・A3）を、少しずらしたのこぎり波2本ずつで鳴らし、
 *   ローパスを閉じながら全体の音程を2半音ほど沈める（こもって遠ざかる）
 * - 鳴り始めに低い「ドン」と、こもったノイズの衝撃
 * - 粒（ノイズ）が高い帯域から低い帯域へ、間をあけて崩れ落ちる
 */
export function playFail(o: SynthOut, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  duckHits(o, 0.6, 0.9, t);
  const out = ctx.createGain();
  out.gain.value = vary(0.35, 0.04);
  out.connect(o.fx);
  const send = ctx.createGain();
  send.gain.value = 0.45;
  out.connect(send).connect(o.verb);

  // 衝撃: 低い「ドン」
  const sub = ctx.createOscillator();
  sub.type = 'sine';
  thumpPitch(sub.frequency, t, vary(115, 0.03), 42, 0.5);
  const subG = ctx.createGain();
  subG.gain.setValueAtTime(0, t);
  subG.gain.linearRampToValueAtTime(0.7, t + 0.006);
  subG.gain.setTargetAtTime(0, t + 0.05, 0.14);
  sub.connect(subG).connect(out);
  sub.start(t);
  sub.stop(t + 0.05 + 0.14 * TAIL_TAUS);

  // 衝撃: こもったノイズ
  const hitNoise = ctx.createBufferSource();
  hitNoise.buffer = o.noise;
  const hitLp = ctx.createBiquadFilter();
  hitLp.type = 'lowpass';
  hitLp.frequency.setValueAtTime(vary(2200, 0.08), t);
  hitLp.frequency.exponentialRampToValueAtTime(250, t + 0.3);
  const hitG = ctx.createGain();
  hitG.gain.setValueAtTime(0, t);
  hitG.gain.linearRampToValueAtTime(vary(0.45, 0.1), t + 0.004);
  hitG.gain.setTargetAtTime(0, t + 0.01, 0.07);
  hitNoise.connect(hitLp).connect(hitG).connect(out);
  hitNoise.start(t, Math.random() * 0.05, 0.01 + 0.07 * TAIL_TAUS);

  // 和音: D マイナー。ローパスを閉じながら音程を沈める
  const padLp = ctx.createBiquadFilter();
  padLp.type = 'lowpass';
  padLp.Q.value = 1.2;
  padLp.frequency.setValueAtTime(vary(2400, 0.06), t);
  padLp.frequency.exponentialRampToValueAtTime(260, t + 1.2);
  const padG = ctx.createGain();
  const padFall = t + 0.45;
  padG.gain.setValueAtTime(0, t);
  padG.gain.linearRampToValueAtTime(1, t + 0.015);
  padG.gain.setTargetAtTime(0.55, t + 0.02, 0.12);
  padG.gain.setTargetAtTime(0, padFall, 0.3);
  padLp.connect(padG).connect(out);
  const end = padFall + 0.3 * TAIL_TAUS;
  for (const semi of [-12, -9, -5]) {
    for (const cents of [-11, 9]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const hz = noteHz(semi);
      osc.frequency.setValueAtTime(hz, t);
      // 2半音ほど沈む（はじめは速く、あとはゆっくり）
      osc.frequency.setTargetAtTime(hz * 0.89, t + 0.05, 0.35);
      osc.detune.value = cents + (Math.random() - 0.5) * 4;
      const g = ctx.createGain();
      g.gain.value = semi === -12 ? 0.11 : 0.08;
      osc.connect(g).connect(padLp);
      osc.start(t);
      osc.stop(end);
    }
  }

  // 崩れ落ちる粒: 高い帯域から低い帯域へ、少しずつ間をあけて
  const grains = [3400, 2500, 1800, 1250, 850, 560];
  grains.forEach((hz, i) => {
    const gt = t + 0.04 + i * 0.065 + Math.random() * 0.02;
    grain(o, out, gt, { hz: vary(hz, 0.1), q: 5, level: vary(0.32 * (1 - i * 0.12), 0.12), length: vary(0.035, 0.1) });
  });

  release(o, out, end);
}

/**
 * 低い衝撃「ドン」（クリアで WAV に重ねる）。
 * weight（0〜1）が大きいほど、低く・長く・厚くなる。
 * - サイン波の本体が3段の音程で沈み込み、1オクターブ上の三角波で小さなスピーカーでも聞こえる輪郭を足す
 * - 当たった瞬間に、こもったノイズの「空気」を少しだけ
 */
export function playImpact(o: SynthOut, weight: number, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const w = Math.max(0, Math.min(1, weight));
  duckHits(o, 0.3 + 0.2 * w, 0.35 + 0.25 * w, t);
  const out = ctx.createGain();
  // WAV に重ねるので、今の低音より少し大きいくらいまで
  out.gain.value = vary(0.36 + 0.2 * w, 0.04);
  out.connect(o.fx);
  const len = vary(0.35 + 0.25 * w, 0.06);

  const body = ctx.createOscillator();
  body.type = 'sine';
  thumpPitch(body.frequency, t, vary(130 - 15 * w, 0.03), 40 - 6 * w, len);
  const bodyG = ctx.createGain();
  const bodyTau = len * 0.3;
  bodyG.gain.setValueAtTime(0, t);
  bodyG.gain.linearRampToValueAtTime(0.8, t + 0.005);
  bodyG.gain.setTargetAtTime(0.5, t + 0.006, 0.04);
  bodyG.gain.setTargetAtTime(0, t + 0.08, bodyTau);
  body.connect(bodyG).connect(out);
  const end = t + 0.08 + bodyTau * TAIL_TAUS;
  body.start(t);
  body.stop(end);

  // 輪郭: 1オクターブ上の三角波（ローパスで丸める）
  const edge = ctx.createOscillator();
  edge.type = 'triangle';
  thumpPitch(edge.frequency, t, vary(260 - 30 * w, 0.03), 80, len * 0.8);
  const edgeLp = ctx.createBiquadFilter();
  edgeLp.type = 'lowpass';
  edgeLp.frequency.value = vary(700, 0.08);
  const edgeG = ctx.createGain();
  const edgeTau = 0.06 + 0.04 * w;
  edgeG.gain.setValueAtTime(0, t);
  edgeG.gain.linearRampToValueAtTime(0.25, t + 0.004);
  edgeG.gain.setTargetAtTime(0, t + 0.01, edgeTau);
  edge.connect(edgeLp).connect(edgeG).connect(out);
  edge.start(t);
  edge.stop(t + 0.01 + edgeTau * TAIL_TAUS);

  // 空気: こもったノイズ
  const air = ctx.createBufferSource();
  air.buffer = o.noise;
  const airLp = ctx.createBiquadFilter();
  airLp.type = 'lowpass';
  airLp.frequency.setValueAtTime(vary(1500, 0.1), t);
  airLp.frequency.exponentialRampToValueAtTime(200, t + 0.15);
  const airG = ctx.createGain();
  airG.gain.setValueAtTime(0, t);
  airG.gain.linearRampToValueAtTime(vary(0.18 + 0.12 * w, 0.12), t + 0.003);
  airG.gain.setTargetAtTime(0, t + 0.006, 0.035);
  air.connect(airLp).connect(airG).connect(out);
  air.start(t, Math.random() * 0.2, 0.006 + 0.035 * TAIL_TAUS);

  release(o, out, end);
}

/**
 * 層の破壊（重要度 1〜2。lumina-sfx の WAV の代わりに試している合成音）。
 * 結晶の板が割れて砕け散るような「パキィン…シャラ」。
 * - 割れた瞬間: ごく短い高めのノイズの「パキッ」と、小さな低い衝撃（3段の音程）で重さを出す
 * - 鳴り: D メジャーペンタトニックの澄んだ音。下の層ほど音階を上る（ステージの中で高揚していく）。
 *   ややずらしたサイン波・三角波と、倍音からずれた高い部分音（2.76倍・5.4倍）を重ねる
 * - 破片: 帯域を絞ったノイズの粒が、高い帯域から少しずつ低い帯域へ散っていく
 * - 最後の1枚（big）: 和音（D・A・D）が順に開き、粒が増え、衝撃と余韻が大きくなる
 * - density（破壊の頻度 0〜1）が高いほど、余韻と残響を短く・小さくする（終盤の連続破壊で濁らない）
 */
export function playBreak(o: SynthOut, index: number, big: boolean, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const d = big ? 0 : Math.max(0, Math.min(1, density));
  const tail = 1 - 0.45 * d;
  duckHits(o, big ? 0.5 : 0.3, big ? 0.3 : 0.12, t);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = vary(big ? 6500 : 5500, 0.06);
  lp.Q.value = 0.3;
  const out = ctx.createGain();
  // 連続して壊れるときは1回を少し小さく（重なって大きくなるぶん）
  out.gain.value = vary((big ? 0.5 : 0.42) * (1 - 0.45 * d), 0.05);
  lp.connect(out);
  out.connect(o.fx);
  const send = ctx.createGain();
  send.gain.value = (big ? 0.55 : 0.32) * (1 - 0.7 * d);
  out.connect(send).connect(o.verb);

  // 割れた瞬間の「パキッ」: 高めの帯域のノイズをごく短く
  const crack = ctx.createBufferSource();
  crack.buffer = o.noise;
  const crackHp = ctx.createBiquadFilter();
  crackHp.type = 'highpass';
  crackHp.frequency.value = vary(1800, 0.1);
  const crackG = ctx.createGain();
  const crackTau = 0.006;
  crackG.gain.setValueAtTime(0, t);
  crackG.gain.linearRampToValueAtTime(vary(0.45 * (1 - 0.5 * d), 0.1), t + 0.001);
  crackG.gain.setTargetAtTime(0, t + 0.002, crackTau);
  crack.connect(crackHp).connect(crackG).connect(lp);
  crack.start(t, Math.random() * 0.4, 0.002 + crackTau * TAIL_TAUS);

  // 小さな低い衝撃（重さ）。lowpass の前に入れても低いので影響はない
  const thump = ctx.createOscillator();
  thump.type = 'sine';
  const thumpLen = big ? 0.32 : 0.18;
  thumpPitch(thump.frequency, t, vary(big ? 150 : 170, 0.04), big ? 50 : 70, thumpLen);
  const thumpG = ctx.createGain();
  const thumpTau = thumpLen * 0.3;
  thumpG.gain.setValueAtTime(0, t);
  thumpG.gain.linearRampToValueAtTime(big ? 0.75 : 0.55, t + 0.004);
  thumpG.gain.setTargetAtTime(0, t + 0.02, thumpTau);
  thump.connect(thumpG).connect(lp);
  thump.start(t);
  thump.stop(t + 0.02 + thumpTau * TAIL_TAUS);

  // 鳴り: 下の層ほど音階を上る
  const step = PENTA[Math.min(7, Math.floor(Math.min(index, 18) / 2.5))];
  const notes = big ? [step, step + 7, step + 12] : [step];
  let end = t + 0.02 + thumpTau * TAIL_TAUS;
  notes.forEach((semi, i) => {
    const hz = noteHz(semi);
    const nt = t + 0.004 + i * 0.04;
    const decay = vary(big ? 0.7 : 0.32, 0.08) * tail;
    const lv = big ? 0.42 : 0.5;
    end = Math.max(end, partial(o, lp, nt, { type: 'sine', hz, level: lv, decay, pitchFrom: 1.02, glide: 0.02, detuneCents: -5 }));
    partial(o, lp, nt, { type: 'triangle', hz, level: lv * 0.5, decay: decay * 0.7, detuneCents: 6 });
    partial(o, lp, nt, { type: 'sine', hz: hz * 2, level: lv * 0.3, decay: decay * 0.45, detuneCents: 3 });
    partial(o, lp, nt, { type: 'sine', hz: hz * 2.76, level: lv * 0.28, decay: decay * 0.3 });
    partial(o, lp, nt, { type: 'sine', hz: hz * 5.4, level: lv * 0.12, decay: decay * 0.15 });
  });

  // 破片: 高い帯域から少しずつ低い帯域へ散る
  const n = big ? 10 : 6;
  for (let i = 0; i < n; i++) {
    const gt = t + 0.008 + i * (big ? 0.03 : 0.024) * tail + Math.random() * 0.012;
    const hz = vary(5200 - (3400 * i) / n, 0.15);
    grain(o, lp, gt, { hz, q: 4, level: vary((big ? 0.5 : 0.42) * (1 - i / (n + 2)), 0.15), length: vary(0.028, 0.15) });
  }

  release(o, out, end);
}

/**
 * 衝突音（重要度 0: もっとも頻繁）。ごく短く柔らかい、ガラスを指ではじいたような「コツ」。
 * - 音程は今の層の削れ具合で、D メジャーペンタトニックを上っていく（連鎖の高揚感）
 * - count（まとめた衝突の数）が多いほど少しだけ厚く・大きくするが、上限はバスで抑える
 * - density（HitDensity の頻度 0〜1）が高いほど、余韻を短く・1回を小さくし、残響への送りを減らす。
 *   頭の打撃感（立ち上がりと粒）はそのまま残すので、連打でも1回ずつの粒立ちが聞こえる
 */
export function playHit(o: SynthOut, count: number, progress: number, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const p = Math.max(0, Math.min(1, progress));
  const d = Math.max(0, Math.min(1, density));
  const step = PENTA[Math.min(PENTA.length - 1, Math.round(p * 8))];
  const hz = noteHz(step);
  const jitter = (Math.random() - 0.5) * 14;
  // 数が多いほど少しだけ大きく（10個で約1.4倍、1000個で約2倍まで）
  const amount = Math.min(1, 0.5 + Math.log10(count + 1) * 0.17);
  // 頻度が高いほど余韻を短く（最大で約半分）
  const decay = vary(1 - 0.5 * d, 0.1);
  setHitVerb(o, d, t);

  // 音色: 削れるほど少し明るく
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = vary(2600 + p * 2400, 0.06);
  lp.Q.value = 0.4;
  const voice = ctx.createGain();
  // 頻度が高いほど1回を小さく（重なって大きくなるぶんを打ち消す）
  voice.gain.value = vary(0.21 * amount * (1 - 0.7 * d), 0.08);
  lp.connect(voice);
  voice.connect(o.hit);

  // 本体（三角波）と、少しずらした2本目（サイン波）で厚みを出す
  let end = partial(o, lp, t, { type: 'triangle', hz, level: 0.8, decay: 0.16 * decay, pitchFrom: 1.035, glide: 0.012, detuneCents: jitter });
  end = Math.max(end, partial(o, lp, t, { type: 'sine', hz, level: 0.55, decay: 0.2 * decay, detuneCents: jitter + 7 }));
  // オクターブ上（早く消える）
  partial(o, lp, t, { type: 'sine', hz: hz * 2, level: 0.22 * amount, decay: 0.08 * decay, detuneCents: jitter - 4 });
  // ガラスらしさを出す、倍音からずれた高い部分音（ごく短く）
  partial(o, lp, t, { type: 'sine', hz: hz * 2.76, level: 0.12, decay: 0.045, detuneCents: jitter });
  // 当たった瞬間の粒（ノイズ）。連打では少しだけ強めて、粒立ちを残す
  grain(o, lp, t, { hz: vary(2600 + p * 1200, 0.08), q: 1.4, level: vary(0.35 * (1 + 0.25 * d), 0.15), length: 0.012 });
  // 数が多いときだけ、低い5度を足して厚くする（連打では濁りやすいので控えめに）
  if (count >= 8) {
    partial(o, lp, t, { type: 'sine', hz: hz * 0.75, level: 0.25 * (amount - 0.5) * 2 * (1 - 0.5 * d), decay: 0.14 * decay });
  }

  release(o, voice, end);
}

/**
 * 結晶の鐘の1音（DOPA RUSH の音で共通）。層の破壊の「鳴り」と同じ組み立て:
 * 少し上から滑り込むサイン波の本体、ずらした三角波、オクターブ上、倍音からずれた高い部分音（2.76倍・5.4倍）。
 * 戻り値は鳴り終わる時刻
 */
export function bell(o: SynthOut, out: AudioNode, t: number, hz: number, level: number, decay: number): number {
  const end = partial(o, out, t, { type: 'sine', hz, level, decay, pitchFrom: 1.02, glide: 0.02, detuneCents: -5 + (Math.random() - 0.5) * 6 });
  partial(o, out, t, { type: 'triangle', hz, level: level * 0.45, decay: decay * 0.7, detuneCents: 6 });
  partial(o, out, t, { type: 'sine', hz: hz * 2, level: level * 0.3, decay: decay * 0.45, detuneCents: 3 });
  partial(o, out, t, { type: 'sine', hz: hz * 2.76, level: level * 0.22, decay: decay * 0.3 });
  partial(o, out, t, { type: 'sine', hz: hz * 5.4, level: level * 0.1, decay: decay * 0.15 });
  return end;
}

/** 帯域を上へ（または下へ）動かしながら鳴らすノイズ（扉が開く「ふわっ」とした空気） */
export function sweep(o: SynthOut, out: AudioNode, t: number, opts: { from: number; to: number; length: number; level: number; q: number }): number {
  const { ctx } = o;
  const src = ctx.createBufferSource();
  src.buffer = o.noise;
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = opts.q;
  bp.frequency.setValueAtTime(opts.from, t);
  bp.frequency.exponentialRampToValueAtTime(opts.to, t + opts.length);
  const g = ctx.createGain();
  const tau = 0.06;
  g.gain.setValueAtTime(0, t);
  // ゆっくりふくらみ、最後に素早く消える
  g.gain.linearRampToValueAtTime(opts.level, t + opts.length * 0.85);
  g.gain.setTargetAtTime(0, t + opts.length * 0.85, tau);
  src.connect(bp).connect(g).connect(out);
  const end = t + opts.length * 0.85 + tau * TAIL_TAUS;
  src.start(t, Math.random() * 0.4);
  src.stop(end);
  return end;
}

/**
 * DOPA RUSH の連鎖の音程（D メジャーペンタトニック。1オクターブ上から始める）。
 * 最初の11回は1段ずつ上り、そのあとは高いところの4音（F#・A・B・D）をくり返して、高揚したまま保つ
 */
export function rushStep(combo: number): number {
  const s = Math.max(0, combo - 1);
  const idx = s < PENTA.length ? s : PENTA.length - 4 + ((s - PENTA.length) % 4);
  return PENTA[idx] + 12;
}

/**
 * DOPA RUSH の連鎖音（重要度 0〜1。層の破壊の音に重ねる）。
 * 層の破壊の「鳴り」と同じ結晶の鐘を1オクターブ上で短く鳴らし、5度上の小さな鐘と、上へ昇るきらめきの粒を足す。
 * - 連鎖が増えるほど音階を上り、音色も少し明るくなる
 * - audio.ts で 0.07 秒ごとに1回へまとめて鳴らす（1フレームに何枚壊れても、鳴るのは最新の連鎖の1回だけ）
 * - density（鳴る頻度 0〜1）が高いほど、余韻・残響・音量を控えめにする（終盤の連続で濁らない・大きくなりすぎない）
 */
export function playRushNote(o: SynthOut, combo: number, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const d = Math.max(0, Math.min(1, density));
  const tail = 1 - 0.5 * d;
  const hz = noteHz(rushStep(combo));
  const lift = Math.min(1, combo / 30);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = vary(3800 + 2200 * lift, 0.06);
  lp.Q.value = 0.3;
  const out = ctx.createGain();
  // 層の破壊の音より一段下（破壊の音に重なって鳴るため）
  out.gain.value = vary(0.24 * (1 - 0.45 * d), 0.05);
  lp.connect(out);
  out.connect(o.fx);
  const send = ctx.createGain();
  send.gain.value = 0.4 * (1 - 0.7 * d);
  out.connect(send).connect(o.verb);

  const decay = vary(0.22, 0.08) * tail;
  let end = bell(o, lp, t, hz, 0.55, decay);
  // 5度上の小さな鐘（少し遅れて）
  end = Math.max(end, bell(o, lp, t + vary(0.035, 0.15), hz * 1.5, 0.22, decay * 0.7));
  // きらめきの粒: 低い帯域から高い帯域へ昇る（破壊の破片の粒は逆に下りる）
  const n = 3 + Math.round(2 * lift);
  for (let i = 0; i < n; i++) {
    const gt = t + 0.006 + i * 0.018 * tail + Math.random() * 0.006;
    grain(o, lp, gt, { hz: vary(2800 + (2600 * i) / n, 0.12), q: 5, level: vary(0.3 * (1 - 0.4 * d), 0.15), length: vary(0.02, 0.15) });
  }
  release(o, out, end);
}

/**
 * バックドアの音（重要度 1〜2）。
 * - 現れたとき（open=false）: 「ここにあるよ」と呼ぶ、控えめな3音（D・A・D）の結晶の鐘と、少し昇る空気のノイズ
 * - 押したとき（open=true）: 衝突音を下げ、ノイズが高い帯域へ駆け上がる中をペンタトニックのアルペジオが昇り、
 *   最後に低い衝撃と和音（D・A・D・F#）が開く。クリアに次ぐ大きさ
 */
export function playBackdoor(o: SynthOut, open: boolean, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = vary(open ? 6500 : 5000, 0.05);
  lp.Q.value = 0.3;
  const out = ctx.createGain();
  out.gain.value = vary(open ? 0.5 : 0.2, 0.04);
  lp.connect(out);
  out.connect(o.fx);
  const send = ctx.createGain();
  send.gain.value = open ? 0.55 : 0.45;
  out.connect(send).connect(o.verb);

  let end = t;
  if (!open) {
    duckHits(o, 0.25, 0.3, t);
    [12, 19, 24].forEach((semi, i) => {
      const nt = t + i * vary(0.09, 0.08);
      end = Math.max(end, bell(o, lp, nt, noteHz(semi), 0.5 - i * 0.06, vary(0.45, 0.08)));
    });
    end = Math.max(end, sweep(o, lp, t, { from: vary(1200, 0.1), to: vary(3600, 0.1), length: 0.3, level: vary(0.14, 0.1), q: 3 }));
  } else {
    duckHits(o, 0.55, 0.6, t);
    // 駆け上がるアルペジオ（だんだん短い間隔に）
    const notes = [0, 4, 7, 9, 12, 16, 19, 21];
    let nt = t;
    notes.forEach((semi, i) => {
      end = Math.max(end, bell(o, lp, nt, noteHz(semi + 12), 0.34 + i * 0.015, vary(0.18, 0.08)));
      nt += vary(0.042 - i * 0.002, 0.06);
    });
    end = Math.max(end, sweep(o, lp, t, { from: vary(700, 0.1), to: vary(7000, 0.1), length: nt - t + 0.02, level: vary(0.22, 0.1), q: 2.2 }));
    // 頂点: 低い衝撃と、開く和音
    playImpact(o, 0.7, nt);
    [12, 19, 24, 28].forEach((semi, i) => {
      end = Math.max(end, bell(o, lp, nt + i * 0.025, noteHz(semi), 0.42 - i * 0.05, vary(0.9, 0.06)));
    });
    // 和音のまわりに散る粒
    for (let i = 0; i < 8; i++) {
      grain(o, lp, nt + 0.01 + i * 0.03 + Math.random() * 0.01, { hz: vary(5200 - 380 * i, 0.12), q: 4, level: vary(0.36 * (1 - i / 10), 0.15), length: vary(0.028, 0.15) });
    }
  }
  release(o, out, end);
}
