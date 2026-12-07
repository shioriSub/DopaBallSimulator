/**
 * データで買う強化（序盤から買える7種類）。
 * 価格はレベルごとに一定の倍率で上がり、効果は少しずつ上がる。
 * 一部の強化は25レベルごとに効果が2倍になる節目がある。
 */

import { BASE_DROP_RATE } from './addons';
import { emptyMods, type Mods } from './mods';
import { pfx } from './pfx';

export type UpgradeId = 'power' | 'split' | 'startBalls' | 'speed' | 'dataGain' | 'trace' | 'hitGain';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  /** 効果の説明（ラベル） */
  label: string;
  baseCost: number;
  growth: number;
  maxLevel?: number;
  /** レベルから効果の値を求める */
  value(level: number): number;
  /** 効果の値を表示用の文字列にする */
  format(value: number): string;
  /** 25レベルごとの節目があるか */
  milestones?: boolean;
  /** 節目でかかる倍率（なければ 2） */
  readonly milestoneMult?: number;
}

/**
 * 内部のレベルは 0 から数え、画面では +1 して「Lv.1」から表示する。
 * 節目は画面上の Lv.25, Lv.50, ... で効果が2倍になる。
 */
export function displayLevel(level: number): number {
  return level + 1;
}

/**
 * ボール威力の基本値（節目の2倍をかける前）。Lv.1 で 10。
 * 1レベル上げたときの上昇幅は 2 から始まり、画面上のレベルが10上がるごとに 1 増える
 * （Lv.1→2 は +2、Lv.10→11 は +3、Lv.20→21 は +4）。
 */
export function powerBase(level: number): number {
  // 画面上の Lv.k → k+1 の上昇幅は 2 + floor(k/10)。k = 1 … n を足し合わせる
  const n = displayLevel(level) - 1;
  const q = Math.floor(n / 10);
  const r = n % 10;
  const floorSum = 5 * q * (q - 1) + q * (r + 1);
  return 10 + 2 * n + floorSum;
}

/**
 * ミッションの難易度3の報酬で変わる、強化の式の値。
 * ミッションの達成状況から syncFormula（missions.ts）で設定する。
 */
export const formula = {
  /** 増殖数の1レベルごとの増え方 */
  splitStep: 1,
  /** ボール威力の節目の倍率 */
  powerMilestone: 2,
  /** 衝突ごとの威力上昇の1レベルごとの上がり幅 */
  hitGainStep: 0.05,
  /** 初期ボール数の1レベルごとの増え方 */
  startStep: 1,
  /** ボール速度の最大レベルの上乗せ */
  speedMaxBonus: 0,
  /** 衝突ごとの威力上昇の値上がり（1レベルごとの倍率） */
  hitGainGrowth: 1.55,
};
export const BASE_FORMULA = { ...formula };

/** 衝突ごとの威力上昇の節目の倍率 */
export const HIT_GAIN_MILESTONE = 3;

const milestone = (level: number, mult = 2) => Math.pow(mult, Math.floor(displayLevel(level) / 25));

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'power', name: 'ボール威力', label: '威力',
    // 上がり幅は小さめ、そのぶん安くしてこまめに強化できるようにする
    baseCost: 8, growth: 1.12, milestones: true,
    get milestoneMult() { return formula.powerMilestone; },
    value: (l) => powerBase(l) * milestone(l, formula.powerMilestone),
    format: (v) => trimNum(v),
  },
  {
    // インフレに大きく関わるので、高めの価格と急な値上がりにする
    id: 'split', name: '増殖数', label: '破壊ごとに',
    baseCost: 100, growth: 2.5,
    value: (l) => 1 + formula.splitStep * l,
    format: (v) => `+${trimNum(v)} 個`,
  },
  {
    // インフレへの影響は小さいので、値上がりはゆるやかにする
    id: 'startBalls', name: '初期ボール数', label: '開始時',
    baseCost: 50, growth: 1.7,
    value: (l) => 1 + formula.startStep * l,
    format: (v) => `${trimNum(v)} 個`,
  },
  {
    id: 'speed', name: 'ボール速度', label: '速度',
    // 上限の Lv.21 で +100%（ミッションの報酬で上限が上がる）
    baseCost: 40, growth: 1.35,
    get maxLevel() { return 20 + formula.speedMaxBonus; },
    value: (l) => 1 + 0.05 * l,
    format: (v) => `+${Math.round((v - 1) * 100)}%`,
  },
  {
    id: 'dataGain', name: '獲得データ量', label: 'データ',
    // アドオンなどの「獲得データ量 +X%」と足し合わせやすいように、+X% で表示する
    baseCost: 20, growth: 1.14, milestones: true,
    value: (l) => (1 + 0.1 * l) * milestone(l),
    format: (v) => `+${Math.round((v - 1) * 100)}%`,
  },
  {
    id: 'trace', name: '逆探知速度', label: 'ゲージ速度',
    // 1レベルごとにゲージのたまる速さを 2% ずつ下げる。上限の Lv.26 で -50%
    baseCost: 60, growth: 1.3, maxLevel: 25,
    value: (l) => 1 - 0.02 * l,
    format: (v) => `-${Math.round((1 - v) * 100)}%`,
  },
  {
    id: 'hitGain', name: '衝突ごとの威力上昇', label: '1回ごとに',
    // どのボールが当たっても、全てのボールの威力がこの量だけ上がる（Lv.1 は 0）
    baseCost: 60,
    // ミッション TIME BOMB の報酬で値上がりがゆるやかになる
    get growth() { return formula.hitGainGrowth; },
    // 深くなっても役に立つように、画面上のレベル25ごとに ×3 の節目
    // （Lv.124 で、RATE LIMIT レベル3の報酬ありなら約1,000）
    milestones: true, milestoneMult: HIT_GAIN_MILESTONE,
    value: (l) => formula.hitGainStep * l * milestone(l, HIT_GAIN_MILESTONE),
    format: (v) => `+${trimNum(Math.round(v * 100) / 100)}`,
  },
];

export const UPGRADE_BY_ID: Record<UpgradeId, UpgradeDef> = Object.fromEntries(
  UPGRADES.map((u) => [u.id, u]),
) as Record<UpgradeId, UpgradeDef>;

export type Levels = Record<UpgradeId, number>;

export function emptyLevels(): Levels {
  return { power: 0, split: 0, startBalls: 0, speed: 0, dataGain: 0, trace: 0, hitGain: 0 };
}

/** レベル level から1つ上げるのに必要なデータ */
export function costAt(def: UpgradeDef, level: number): number {
  // プレステージの強化（先行投資）とプレステージミッション（MANUAL OVERRIDE）で変わる
  return def.baseCost * Math.pow(def.growth, level) * pfx.costMult;
}

export type BuyMode = 1 | 10 | 'max';

export interface BuyQuote {
  /** 実際に買えるレベル数（0なら買えない） */
  count: number;
  /** その合計価格。買えないときは次の1レベルの価格 */
  cost: number;
}

/** まとめ買いの見積もり。x1/x10 は全部買えるときだけ購入可、MAX は買えるだけ買う */
export function quote(def: UpgradeDef, level: number, money: number, mode: BuyMode): BuyQuote {
  const cap = def.maxLevel ?? Infinity;
  const want = mode === 'max' ? Infinity : mode;
  let total = 0;
  let count = 0;
  while (count < want && level + count < cap) {
    const c = costAt(def, level + count);
    if (mode === 'max' && total + c > money) break;
    total += c;
    count++;
    if (count > 10000) break;
  }
  if (count === 0) {
    return { count: 0, cost: level < cap ? costAt(def, level) : Infinity };
  }
  if (mode !== 'max' && total > money) return { count: 0, cost: total };
  return { count, cost: total };
}

export function isMaxed(def: UpgradeDef, level: number): boolean {
  return def.maxLevel !== undefined && level >= def.maxLevel;
}

/** 強化・アドオン・実績の効果をすべて合わせた、ステージで使う能力値 */
export interface Stats {
  /** 強化によるボール威力（% をかける前） */
  power: number;
  /** ボール威力にかかる倍率（1 + アドオンと実績の % の合計） */
  powerMult: number;
  /** 最後に掛け算でかける威力の倍率（プレステージの強化・圧縮機能） */
  finalPowerMult: number;
  /** 条件付きの威力 +%（ボス戦、ゲージ30%未満、ゲージ75%超） */
  bossPowerPct: number;
  lowTracePowerPct: number;
  highTracePowerPct: number;
  /** 最初の3枚の層へのダメージ倍率 */
  topLayersMult: number;
  critChance: number;
  /** 耐久値が半分を切った層へのクリティカル率（critChance に足す） */
  halfHpCrit: number;
  /** クリティカルのダメージ倍率 */
  critMult: number;
  critChainHits: number;
  critDataPct: number;
  /** ダブルクリティカルの確率 */
  doubleCrit: number;
  /** 過剰複製の倍率 +% */
  overflowPct: number;
  /** ボールが上限に達している間の衝突ごとの威力上昇 */
  hitGainAtCap: number;
  capPowerPct: number;
  capClearPct: number;
  timePowerPct: number;
  dropUpgrade: number;
  startPowerPct: number;
  reviveDrop: number;
  shallowClearPct: number;
  pctHpDmg: number;
  /** 最後の3枚の層へのダメージ倍率 */
  bottomLayersMult: number;
  hitDataFlat: number;
  overkill: boolean;
  overflowHitGain: boolean;
  /** 最も深く到達した深度（浅いステージかどうかの判定に使う） */
  maxDepth: number;
  /** ステージ開始時の共有の威力（衝突ごとの威力上昇の何回分か） */
  startSharedHits: number;
  split: number;
  /** 増殖のとき、今のボール数のこの割合を追加 */
  replicatorPct: number;
  startBalls: number;
  speed: number;
  dataMult: number;
  /** ゲージ50%未満の間のデータ +% */
  earlyDataPct: number;
  /** クリアボーナスの倍率 */
  clearMult: number;
  bossClearPct: number;
  ransomPct: number;
  traceMult: number;
  hitGain: number;
  dropRate: number;
  breakHeal: number;
  hitDataPct: number;
  failDataPct: number;
  clearFragments: number;
}

/** 逆探知速度がどれだけ下がっても、これより遅くはしない */
const MIN_TRACE_MULT = 0.1;
const MIN_SPEED = 0.2;
/** クリティカルの基本のダメージ倍率 */
export const CRIT_MULT = 3;

/** 最後に掛け算でかける倍率（プレステージの強化など。prestige.ts の PrestigeMults と同じ形） */
export interface StatMults {
  power: number;
  data: number;
  hitGain: number;
  startBalls: number;
  compress: boolean;
}
const NO_MULTS: StatMults = { power: 1, data: 1, hitGain: 1, startBalls: 1, compress: false };

/** Daemon: 所持データから、衝突ごとの威力上昇に足す量 */
export function heldDataHitGain(mods: Mods, heldData: number): number {
  return mods.heldDataHitGain * Math.pow(Math.max(0, heldData), 0.25);
}

/**
 * missionLevels: クリアしたミッションのレベルの合計（Payload）
 * heldData: 所持データ（Daemon）
 */
export function buildStats(
  levels: Levels, mods: Mods = emptyMods(), maxDepth = 1, missionLevels = 0, heldData = 0, px: StatMults = NO_MULTS,
): Stats {
  const v = (id: UpgradeId) => UPGRADE_BY_ID[id].value(levels[id]);
  // 圧縮機能: 初期ボール数と増殖数が10分の1（端数は切り上げ、最低1個）
  const shrink = (n: number) => (px.compress ? Math.max(1, Math.ceil(n * 0.1)) : n);
  // Daemon の分は強化の値に足すので、BufferOverflow などの % もかかる
  const baseHitGain = v('hitGain') + heldDataHitGain(mods, heldData);
  return {
    power: v('power'),
    powerMult: 1 + mods.powerPct + mods.perDepthPowerPct * maxDepth + mods.missionLevelPowerPct * missionLevels,
    finalPowerMult: px.power,
    bossPowerPct: mods.bossPowerPct,
    lowTracePowerPct: mods.lowTracePowerPct,
    highTracePowerPct: mods.highTracePowerPct,
    topLayersMult: 1 + mods.topLayersPct,
    critChance: mods.critChance,
    halfHpCrit: mods.halfHpCrit,
    critMult: CRIT_MULT + mods.critMultAdd,
    critChainHits: mods.critChainHits,
    critDataPct: mods.critDataPct,
    doubleCrit: mods.doubleCrit,
    overflowPct: mods.overflowPct,
    hitGainAtCap: Math.max(0, baseHitGain * (1 + mods.hitGainPct + mods.capHitGainPct) + mods.hitGainFlat) * (1 - Math.min(1, mods.hitGainCutPct)) * px.hitGain,
    capPowerPct: mods.capPowerPct,
    capClearPct: mods.capClearPct,
    timePowerPct: mods.timePowerPct,
    dropUpgrade: mods.dropUpgrade,
    startPowerPct: mods.startPowerPct,
    reviveDrop: Math.min(1, mods.reviveDrop),
    shallowClearPct: mods.shallowClearPct,
    pctHpDmg: mods.pctHpDmg,
    bottomLayersMult: 1 + mods.bottomLayersPct,
    hitDataFlat: mods.noData > 0 ? 0 : mods.hitDataFlat,
    overkill: mods.overkill > 0,
    overflowHitGain: mods.overflowHitGain > 0,
    maxDepth,
    startSharedHits: mods.startSharedHits,
    split: shrink(v('split') + Math.round(mods.splitAdd)),
    replicatorPct: mods.replicatorPct,
    startBalls: shrink(Math.max(1, Math.round(v('startBalls') * (1 + mods.startBallsPct) * px.startBalls))),
    speed: v('speed') * Math.max(MIN_SPEED, 1 + mods.speedPct),
    dataMult: mods.noData > 0 ? 0 : v('dataGain') * (1 + mods.dataPct) * px.data,
    earlyDataPct: mods.earlyDataPct,
    clearMult: 1 + mods.clearPct,
    bossClearPct: mods.bossClearPct,
    ransomPct: mods.ransomPct,
    traceMult: v('trace') * Math.max(MIN_TRACE_MULT, 1 - mods.traceRedPct + mods.tracePenaltyPct),
    // 代償で下がっても 0 未満にはしない
    hitGain: Math.max(0, baseHitGain * (1 + mods.hitGainPct) + mods.hitGainFlat) * (1 - Math.min(1, mods.hitGainCutPct)) * px.hitGain,
    dropRate: BASE_DROP_RATE + mods.dropPt,
    breakHeal: mods.breakHeal,
    hitDataPct: mods.hitDataPct,
    failDataPct: mods.failDataPct,
    clearFragments: mods.clearFragments,
  };
}

/** 強化だけの能力値（アドオンや実績なし） */
export function statsFrom(levels: Levels): Stats {
  return buildStats(levels);
}

function trimNum(v: number): string {
  return Number.isInteger(v) ? v.toString() : v.toFixed(2);
}
