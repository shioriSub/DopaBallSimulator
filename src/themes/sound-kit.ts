/**
 * テーマの効果音（プリセット）で共通に使う部品。sfx-synth.ts の部品（partial・grain・thumpPitch など）の上に組み立てる。
 * どの部品も、仕様書「効果音の作り方」のルール（数%のばらつき・低い衝撃は3段の音程・0.25% 以下で止める）に合わせてある。
 */
import { grain, TAIL_TAUS, thumpPitch, vary, type SynthOut } from '../sfx-synth';

/** ローパス → 音量 の出口を作る（周波数と音量は数%ばらつかせる）。verb は残響への送り */
export function voice(o: SynthOut, dest: AudioNode, lpHz: number, gain: number, verb = 0, q = 0.5): { input: AudioNode; out: GainNode } {
  const { ctx } = o;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = vary(lpHz, 0.06);
  lp.Q.value = q;
  const out = ctx.createGain();
  out.gain.value = vary(gain, 0.05);
  lp.connect(out).connect(dest);
  if (verb > 0) {
    const send = ctx.createGain();
    send.gain.value = verb;
    out.connect(send).connect(o.verb);
  }
  return { input: lp, out };
}

/**
 * 低い衝撃（「ドッ」「コトン」）。音程は3段（thumpPitch: 一瞬高い芯 → 素早く沈む胴 → ゆっくり落ち着く余韻）。
 * - 本体: サイン波。立ち上がりは 5ms で、刺さらないようにする
 * - 輪郭: 1オクターブ上の三角波を edgeLp のローパスでこもらせる（小さなスピーカーでも聞こえるように）
 * - 当たった瞬間の空気（airHz の帯域のノイズ）
 * 戻り値は鳴り終わる時刻
 */
export function thump(
  o: SynthOut, out: AudioNode, t: number,
  opts: { hz: number; endHz: number; len: number; level: number; edgeLp?: number; airHz?: number },
): number {
  const { ctx } = o;
  const l = vary(opts.len, 0.06);
  const lv = vary(opts.level, 0.05);
  const body = ctx.createOscillator();
  body.type = 'sine';
  thumpPitch(body.frequency, t, vary(opts.hz, 0.03), opts.endHz, l);
  const bodyG = ctx.createGain();
  const bodyTau = l * 0.3;
  bodyG.gain.setValueAtTime(0, t);
  bodyG.gain.linearRampToValueAtTime(lv, t + 0.005);
  bodyG.gain.setTargetAtTime(lv * 0.55, t + 0.006, 0.03);
  bodyG.gain.setTargetAtTime(0, t + 0.06, bodyTau);
  body.connect(bodyG).connect(out);
  const end = t + 0.06 + bodyTau * TAIL_TAUS;
  body.start(t);
  body.stop(end);

  const edge = ctx.createOscillator();
  edge.type = 'triangle';
  thumpPitch(edge.frequency, t, vary(opts.hz * 2, 0.03), opts.endHz * 2, l * 0.7);
  const edgeLp = ctx.createBiquadFilter();
  edgeLp.type = 'lowpass';
  edgeLp.frequency.value = vary(opts.edgeLp ?? 900, 0.08);
  const edgeG = ctx.createGain();
  const edgeTau = 0.05;
  edgeG.gain.setValueAtTime(0, t);
  edgeG.gain.linearRampToValueAtTime(vary(lv * 0.3, 0.1), t + 0.004);
  edgeG.gain.setTargetAtTime(0, t + 0.01, edgeTau);
  edge.connect(edgeLp).connect(edgeG).connect(out);
  edge.start(t);
  edge.stop(t + 0.01 + edgeTau * TAIL_TAUS);

  grain(o, out, t, { hz: vary(opts.airHz ?? 700, 0.1), q: 0.8, level: vary(lv * 0.3, 0.15), length: vary(0.02, 0.15) });
  return end;
}

/**
 * 細かい粒を不規則に並べる（木の繊維がちぎれる「パキパキ」、電気の放電の「チチッ」など）。
 * 帯域 lo〜hi のノイズの粒を count 個、gap 秒の範囲の間隔で、少しずつ小さく。戻り値は鳴り終わる時刻
 */
export function crackle(
  o: SynthOut, out: AudioNode, t: number,
  opts: { count: number; level: number; lo: number; hi: number; q: number; gap: [number, number]; length?: number },
): number {
  let ct = t;
  for (let i = 0; i < opts.count; i++) {
    grain(o, out, ct, {
      hz: vary(opts.lo + Math.random() * (opts.hi - opts.lo), 0.1), q: opts.q,
      level: vary(opts.level * (1 - i / (opts.count + 2)), 0.2), length: vary(opts.length ?? 0.005, 0.2),
    });
    ct += opts.gap[0] + Math.random() * (opts.gap[1] - opts.gap[0]);
  }
  return ct + 0.03;
}

/**
 * 帯域を from から to へ動かすノイズ（「シュッ」「ピュイーン」の空気）。
 * length 秒で動かし、音量は素早く立ち上がってなめらかに消える。戻り値は鳴り終わる時刻
 */
export function swish(o: SynthOut, out: AudioNode, t: number, opts: { from: number; to: number; length: number; level: number; q: number; attack?: number }): number {
  const { ctx } = o;
  const src = ctx.createBufferSource();
  src.buffer = o.noise;
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = opts.q;
  bp.frequency.setValueAtTime(vary(opts.from, 0.06), t);
  bp.frequency.exponentialRampToValueAtTime(vary(opts.to, 0.06), t + opts.length);
  const g = ctx.createGain();
  const attack = opts.attack ?? 0.001;
  const tau = opts.length / 3;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vary(opts.level, 0.1), t + attack);
  g.gain.setTargetAtTime(0, t + attack, tau);
  src.connect(bp).connect(g).connect(out);
  const end = t + attack + tau * TAIL_TAUS;
  src.start(t, Math.random() * 0.4);
  src.stop(end);
  return end;
}
