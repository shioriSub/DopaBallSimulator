/**
 * 大型DLC「COSMIC BREACH」の合成音。今までの「データの結晶」と同じ組み立て（結晶の鐘・ノイズの粒・3段の音程の衝撃）で作る。
 * 災厄の音は暗い系統なので D マイナー（D・F・G・A・C）。
 * 使うところは、必ず `if (COSMIC_ENABLED)` の中に置く。
 */
import { bell, duckHits, grain, noteHz, playImpact, release, sweep, vary, type SynthOut } from './sfx-synth';

/** 出口: ローパスで高域を抑え、共通の残響へ少し送る */
function bus(o: SynthOut, level: number, lpHz: number, verb: number): { lp: BiquadFilterNode; out: GainNode } {
  const { ctx } = o;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = vary(lpHz, 0.05);
  lp.Q.value = 0.3;
  const out = ctx.createGain();
  out.gain.value = vary(level, 0.04);
  lp.connect(out);
  out.connect(o.fx);
  const send = ctx.createGain();
  send.gain.value = verb;
  out.connect(send).connect(o.verb);
  return { lp, out };
}

/**
 * CALAMITY のピック画面が出た（重要度 2）。遠くで災厄が起きる予感:
 * 低い帯域でゆっくりふくらむノイズと、下りていく D マイナーの3つの鐘（A → F → D）
 */
export function playCalamityPick(o: SynthOut, at?: number): void {
  const t = at ?? o.ctx.currentTime + 0.005;
  const { lp, out } = bus(o, 0.42, 4200, 0.6);
  duckHits(o, 0.5, 0.8, t);
  let end = sweep(o, lp, t, { from: vary(180, 0.1), to: vary(900, 0.1), length: 0.7, level: vary(0.2, 0.1), q: 1.6 });
  [7, 3, 0].forEach((semi, i) => {
    end = Math.max(end, bell(o, lp, t + 0.18 + i * vary(0.16, 0.06), noteHz(semi + 12), 0.4 - i * 0.04, vary(0.9, 0.06)));
  });
  release(o, out, end);
}

/**
 * CALAMITY を発動した（重要度 2。クリアに次ぐ大きさ）。災厄が星を襲う:
 * 衝突音を下げ、ノイズが高い帯域から低い帯域へなだれ落ち、低い衝撃と D マイナーの和音（D・A・D・F）が重く開く
 */
export function playCalamity(o: SynthOut, at?: number): void {
  const t = at ?? o.ctx.currentTime + 0.005;
  const { lp, out } = bus(o, 0.5, 5200, 0.55);
  duckHits(o, 0.55, 0.7, t);
  let end = sweep(o, lp, t, { from: vary(6000, 0.1), to: vary(500, 0.1), length: 0.28, level: vary(0.2, 0.1), q: 1.8 });
  const hit = t + 0.22;
  playImpact(o, 0.9, hit);
  [0, 7, 12, 15].forEach((semi, i) => {
    end = Math.max(end, bell(o, lp, hit + i * 0.03, noteHz(semi), 0.42 - i * 0.05, vary(1.1, 0.06)));
  });
  // 和音のまわりで、粒が高い帯域から低い帯域へ崩れ落ちる
  for (let i = 0; i < 9; i++) {
    grain(o, lp, hit + 0.02 + i * 0.04 + Math.random() * 0.012, { hz: vary(4800 - 420 * i, 0.12), q: 4, level: vary(0.3 * (1 - i / 12), 0.15), length: vary(0.03, 0.15) });
  }
  release(o, out, end);
}

/**
 * 隕石が層に当たった（重要度 1〜2）。重量感のある「ズドン」:
 * 低い衝撃（重め）と、砕けた結晶がばらばらと散るノイズの粒。貫いたとき（pierce）は粒が増え、少し高い音で抜けていく
 */
export function playMeteor(o: SynthOut, pierce: boolean, at?: number): void {
  const t = at ?? o.ctx.currentTime + 0.005;
  const { lp, out } = bus(o, 0.36, 3600, 0.35);
  playImpact(o, pierce ? 0.75 : 1, t);
  let end = t + 0.3;
  const n = pierce ? 7 : 5;
  for (let i = 0; i < n; i++) {
    grain(o, lp, t + 0.008 + i * 0.022 + Math.random() * 0.01, { hz: vary(2600 - 220 * i, 0.15), q: 3, level: vary(0.34 * (1 - i / (n + 3)), 0.15), length: vary(0.04, 0.15) });
  }
  if (pierce) end = Math.max(end, bell(o, lp, t + 0.03, noteHz(vary(12, 0.01)), 0.18, vary(0.25, 0.08)));
  release(o, out, end);
}

/**
 * パルサーが撃った（重要度 1）。冷たく澄んだ「シュィン」:
 * 高い帯域から下りる細いノイズと、5度で重ねた短い鐘。レーザー（laser）は低く太く、長めに伸ばす
 */
export function playPulsar(o: SynthOut, laser: boolean, at?: number): void {
  const t = at ?? o.ctx.currentTime + 0.005;
  const { lp, out } = bus(o, laser ? 0.34 : 0.26, laser ? 4200 : 6000, 0.45);
  let end = sweep(o, lp, t, { from: vary(laser ? 3000 : 7000, 0.1), to: vary(laser ? 400 : 1600, 0.1), length: laser ? 0.4 : 0.18, level: vary(laser ? 0.2 : 0.12, 0.1), q: laser ? 1.4 : 4 });
  const root = laser ? 7 : 19;
  end = Math.max(end, bell(o, lp, t, noteHz(root), 0.3, vary(laser ? 0.6 : 0.3, 0.08)));
  end = Math.max(end, bell(o, lp, t + 0.02, noteHz(root + 7), 0.16, vary(laser ? 0.45 : 0.2, 0.08)));
  if (laser) playImpact(o, 0.4, t + 0.03);
  release(o, out, end);
}
