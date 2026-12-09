/**
 * ステージ（深度）ごとのファイアウォールの構成と報酬。
 * 数値は試作用の仮のもの。
 */

import { BASE_TRACE_SECONDS } from './config';

/** ボスステージで増えるファイアウォールの数 */
export const BOSS_EXTRA_LAYERS = 10;
/** ボスステージでは逆探知されるまでの時間をこの倍率だけ長くする */
export const BOSS_TRACE_MULT = 1.25;

/** 20階層ごとのボスステージ */
export function isBoss(depth: number): boolean {
  return depth % 20 === 0;
}

/** 20階層ごとに2枚ずつ増え、100階層ごとに10枚へ戻る。ボスはさらに10枚多い */
export function layerCount(depth: number): number {
  const zone = Math.floor(((depth - 1) % 100) / 20);
  return 10 + 2 * zone + (isBoss(depth) ? BOSS_EXTRA_LAYERS : 0);
}

/** QUARANTINE の間の層の数（ボスは別） */
export const QUARANTINE_LAYERS = 3;
export const QUARANTINE_BOSS_LAYERS = 6;

/** QUARANTINE の間の、通常のステージの層の数 */
export function quarantineLayerCount(depth: number): number {
  return isBoss(depth) ? QUARANTINE_BOSS_LAYERS : QUARANTINE_LAYERS;
}

/** 逆探知ゲージが満タンになるまでの秒数（強化をかける前）。ボスは長い */
export function traceSeconds(depth: number): number {
  return BASE_TRACE_SECONDS * (isBoss(depth) ? BOSS_TRACE_MULT : 1);
}

/** 深度1の一番上の層の耐久値 */
export const BASE_HP = 18;
/** 深度が1つ増えるごとの耐久値の倍率 */
export const HP_GROWTH = 1.25;
/**
 * 深く進むほど耐久値の上がり幅そのものも大きくする（インフレ前提）。
 * 深度 d では、さらに exp(HP_ACCEL × (d-1)²) 倍になる
 */
export const HP_ACCEL = 0.0035;
/** 深度が1つ増えるごとの獲得データの倍率 */
export const DATA_GROWTH = 1.22;

/**
 * 1枚下に進むごとに増える耐久値の割合（一番上の層に対して）。
 * 深いほど大きくなり、下の層ほど急に固くなる
 */
export const LAYER_STEP_BASE = 0.8;
export const LAYER_STEP_PER_DEPTH = 0.05;

export function layerStep(depth: number): number {
  return LAYER_STEP_BASE + LAYER_STEP_PER_DEPTH * (depth - 1);
}

/** この深度までは HP_GROWTH と HP_ACCEL の式で伸ばす */
export const HP_ACCEL_UNTIL = 25;
/** それより深いところの、1深度ごとの倍率（深度21〜40の値）。20階層ごとに HP_LATE_STEP ずつ上げる */
export const HP_LATE_GROWTH = 1.3;
export const HP_LATE_STEP = 0.02;

/** 深い深度で、1つ深くなるときの倍率 */
export function lateGrowth(depth: number): number {
  const zone = Math.floor((depth - 1) / 20); // 21〜40 が 1
  return HP_LATE_GROWTH + HP_LATE_STEP * (zone - 1);
}

/**
 * 深度による耐久値の基本倍率（一番上の層の耐久値の伸び）。
 * 深度25までは伸び方が少しずつ加速し、深度26からは1深度ごとに一定の倍率で伸びる
 * （倍率は20階層ごとに少しだけ上がる）。
 */
function hpScale(depth: number): number {
  const d = Math.min(depth, HP_ACCEL_UNTIL) - 1;
  let scale = Math.pow(HP_GROWTH, d) * Math.exp(HP_ACCEL * d * d);
  for (let k = HP_ACCEL_UNTIL + 1; k <= depth; k++) scale *= lateGrowth(k);
  return scale;
}

/**
 * index 番目（0 が一番上）の層の耐久値。
 * 一番上の層 × (1 + 1枚ごとの増加割合 × index)
 */
export function layerHp(depth: number, index: number, stepMult = 1, mult = 1): number {
  // stepMult: ミッション LOCKDOWN で、1枚ごとの上がり幅を大きくする。mult: QUARANTINE
  return Math.ceil(BASE_HP * hpScale(depth) * (1 + layerStep(depth) * stepMult * index) * mult);
}

/**
 * 20階層ごとに、獲得データがこの倍率だけ段階的に増える。
 * 20階層を越えると層の数も増えて固くなるので、そのぶん報酬も跳ね上げる
 */
export const DATA_ZONE_MULT = 3;

/** 層を1枚壊したときに手に入るデータ（強化による倍率をかける前） */
export function layerData(depth: number): number {
  const zone = Math.floor((depth - 1) / 20);
  return Math.pow(DATA_GROWTH, depth - 1) * Math.pow(DATA_ZONE_MULT, zone);
}

/** ステージクリア時のボーナス（強化による倍率をかける前） */
export function clearBonus(depth: number): number {
  return layerData(depth) * layerCount(depth) * (isBoss(depth) ? 3 : 1);
}
