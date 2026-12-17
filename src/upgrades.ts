/**
 * データで買う強化（序盤から買える7種類）。
 * 価格はレベルごとに一定の倍率で上がり、効果は少しずつ上がる。
 * 一部の強化は25レベルごとに効果が2倍になる節目がある。
 */

import { BASE_DROP_RATE } from './addons';
import { D, Decimal, ONE, ZERO, type DecimalSource } from './big';
import { formatNum } from './format';
import { tr } from './i18n';
import { emptyMods, type Mods } from './mods';
import { pfx } from './pfx';
import { cosmic } from './cosmic';
import { COSMIC_ENABLED } from './features';
import { COMPRESS_HIT_GAIN, COMPRESS_HIT_GAIN_COSMIC } from './config';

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
    id: 'power', name: tr('ボール威力'), label: tr('威力'),
    // 上がり幅は小さめ、そのぶん安くしてこまめに強化できるようにする
    baseCost: 8, growth: 1.12, milestones: true,
    get milestoneMult() { return formula.powerMilestone; },
    value: (l) => powerBase(l) * milestone(l, formula.powerMilestone),
    format: (v) => trimNum(v),
  },
  {
    // インフレに大きく関わるので、高めの価格と急な値上がりにする
    id: 'split', name: tr('増殖数'), label: tr('破壊ごとに'),
    baseCost: 100, growth: 2.5,
    value: (l) => 1 + formula.splitStep * l,
    format: (v) => `+${tr('{0} 個', trimNum(v))}`,
  },
  {
    // インフレへの影響は小さいので、値上がりはゆるやかにする
    id: 'startBalls', name: tr('初期ボール数'), label: tr('開始時'),
    baseCost: 50, growth: 1.7,
    value: (l) => 1 + formula.startStep * l,
    format: (v) => tr('{0} 個', trimNum(v)),
  },
  {
    id: 'speed', name: tr('ボール速度'), label: tr('速度'),
    // 上限の Lv.21 で +100%（ミッションの報酬で上限が上がる）
    baseCost: 40, growth: 1.35,
    get maxLevel() { return 20 + formula.speedMaxBonus; },
    value: (l) => 1 + 0.05 * l,
    format: (v) => `+${Math.round((v - 1) * 100)}%`,
  },
  {
    id: 'dataGain', name: tr('獲得データ量'), label: tr('データ'),
    // アドオンなどの「獲得データ量 +X%」と足し合わせやすいように、+X% で表示する
    baseCost: 20, growth: 1.14, milestones: true,
    value: (l) => (1 + 0.1 * l) * milestone(l),
    format: (v) => `+${Math.round((v - 1) * 100)}%`,
  },
  {
    id: 'trace', name: tr('逆探知速度'), label: tr('ゲージ速度'),
    // 1レベルごとにゲージのたまる速さを 2% ずつ下げる。上限の Lv.26 で -50%
    baseCost: 60, growth: 1.3, maxLevel: 25,
    value: (l) => 1 - 0.02 * l,
    format: (v) => `-${Math.round((1 - v) * 100)}%`,
  },
  {
    id: 'hitGain', name: tr('衝突ごとの威力上昇'), label: tr('1回ごとに'),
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
export function costAt(def: UpgradeDef, level: number): Decimal {
  // プレステージの強化（先行投資）で変わる。number で表せる間は今までと同じ計算
  if (level * Math.log10(def.growth) < 290) return new Decimal(def.baseCost * Math.pow(def.growth, level) * pfx.costMult);
  return Decimal.pow(def.growth, level).mul(def.baseCost * pfx.costMult);
}

/** プレステージミッション（FIRMWARE LOCK）でレベルを上げられない強化か */
export function isLocked(def: UpgradeDef): boolean {
  return pfx.lockedUpgrades.includes(def.id);
}

export type BuyMode = 1 | 10 | 'max';

export interface BuyQuote {
  /** 実際に買えるレベル数（0なら買えない） */
  count: number;
  /** その合計価格。買えないときは次の1レベルの価格 */
  cost: Decimal;
  /** 上限やロックで、これ以上買えない（cost は意味を持たない） */
  capped?: boolean;
}

/** まとめ買いの見積もり。x1/x10 は全部買えるときだけ購入可、MAX は買えるだけ買う */
/** レベルの上限（pfx.levelCap があればさらに低い） */
export function levelCap(def: UpgradeDef): number {
  return Math.min(def.maxLevel ?? Infinity, pfx.levelCap);
}

export function quote(def: UpgradeDef, level: number, moneyIn: DecimalSource, mode: BuyMode): BuyQuote {
  if (isLocked(def)) return { count: 0, cost: ZERO, capped: true };
  const money = D(moneyIn);
  const cap = levelCap(def);
  const want = mode === 'max' ? Infinity : mode;
  let total = ZERO;
  let count = 0;
  while (count < want && level + count < cap) {
    const next = total.add(costAt(def, level + count));
    if (mode === 'max' && next.gt(money)) break;
    total = next;
    count++;
    if (count > 10000) break;
  }
  if (count === 0) {
    return level < cap ? { count: 0, cost: costAt(def, level) } : { count: 0, cost: ZERO, capped: true };
  }
  if (mode !== 'max' && total.gt(money)) return { count: 0, cost: total };
  return { count, cost: total };
}

export function isMaxed(def: UpgradeDef, level: number): boolean {
  return level >= levelCap(def);
}

/** 強化・アドオン・実績の効果をすべて合わせた、ステージで使う能力値 */
/** 原始星の育ち具合（当たった回数と、威力の倍率の log10） */
export interface ProtoGrowth {
  hits: number;
  log: number;
}

export interface Stats {
  /** 強化によるボール威力（% をかける前） */
  power: number;
  /** ボール威力にかかる倍率（1 + アドオンと実績の % の合計） */
  powerMult: number;
  /** 最後に掛け算でかける威力の倍率（プレステージの強化・圧縮機能） */
  finalPowerMult: number;
  /** 圧縮の段階（0 = オフ。ステージの途中で変えても、そのステージは始めたときの段階のまま） */
  compress: number;
  /** ボール威力にかける指数（1 なら変わらない。LOCKDOWN レベル5） */
  powerExp: number;
  /** 最終的なダメージ（クリティカルや層への倍率をかけたあと）にかける指数（ENTROPY） */
  damageExp: number;
  /** 手に入るデータにかける指数（DLC の重力。1 なら変わらない） */
  dataExp: number;
  /** 威力の指数（重力）をかけたあとにかける倍率（DLC の CALAMITY。重力に削られない） */
  postExpPower: Decimal;
  /** 大型DLC 群発: 上限を超えた初期ボールを、すべて過剰複製にする */
  startOverflowAll: boolean;
  /** 過剰複製の威力の倍率にかける倍率（DLC の核分裂） */
  overflowX: number;
  /** DLC の特殊ボール。隕石の威力の倍率（null なら出さない） */
  meteorMult: Decimal | null;
  /** パルサーの弾1つの威力の倍率（null なら出さない） */
  pulsarMult: Decimal | null;
  /** 原始星の育ち具合（null なら出さない。ステージをまたいで残すので、セーブの中のものをそのまま渡す） */
  protostar: ProtoGrowth | null;
  /** 原始星が当たるたびの威力 ×(1 + protoX) */
  protoX: number;
  /** 条件付きの威力 +%（ボス戦、ゲージ30%未満、ゲージ75%超） */
  bossPowerPct: number;
  /** ボス戦と通常ミッションでの威力 +%（Rootkit） */
  bossMissionPowerPct: number;
  lowTracePowerPct: number;
  highTracePowerPct: number;
  /** 最初の3枚の層へのダメージ倍率 */
  topLayersMult: number;
  critChance: number;
  /** 耐久値が半分を切った層へのクリティカル率（critChance に足す） */
  halfHpCrit: number;
  /** クリティカルのダメージ倍率 */
  critMult: number;
  /** 耐久値が半分を切った層へのクリティカルのダメージ倍率（Heartbleed の分を足したもの） */
  halfHpCritMult: number;
  /** 上限を超えた初期ボールのうち、ステージ開始時から過剰複製にする割合（DDoS） */
  startOverflowPct: number;
  critChainHits: number;
  critDataPct: number;
  /** ダブルクリティカルの確率 */
  doubleCrit: number;
  /** 過剰複製の倍率 +% */
  overflowPct: number;
  /** ボールが上限に達している間の衝突ごとの威力上昇 */
  hitGainAtCap: Decimal;
  capPowerPct: number;
  capClearPct: number;
  timePowerPct: number;
  dropUpgrade: number;
  halfHpDoubleCrit: number;
  revivePowerPct: number;
  hitKeyPct: number;
  /** ステージクリアの演出の長さの倍率 */
  clearFxMult: number;
  fastStart: boolean;
  startPowerPct: number;
  reviveDrop: number;
  shallowClearPct: number;
  /** 最後の3枚の層へのダメージ倍率 */
  bottomLayersMult: number;
  hitDataFlat: number;
  overkill: boolean;
  overflowHitGain: boolean;
  /** 最も深く到達した深度（浅いステージかどうかの判定に使う） */
  maxDepth: number;
  /** ステージ開始時の共有の威力（衝突ごとの威力上昇の何回分か） */
  startSharedHits: number;
  /** 増殖数（圧縮をかけたあと） */
  split: number;
  /** 圧縮をかける前の増殖数（圧縮の段階をステージの途中で変えたとき、始めたときの段階でかけ直すのに使う） */
  splitRaw: number;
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
  hitGain: Decimal;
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
  /** 圧縮の段階（0 = オフ） */
  compress: number;
  /** 初期ボール数・増殖数の倍率 */
  balls: number;
  /** 強化「衝突ごとの威力上昇」の値だけにかける倍率 */
  hitGainBase: number;
  critMult: number;
  /** 逆探知ゲージのたまる速さの倍率 */
  trace: number;
  startBallsAdd: number;
  /** 増殖数の倍率（多重攻撃） */
  split: number;
}
const NO_MULTS: StatMults = {
  power: 1, data: 1, hitGain: 1, startBalls: 1, compress: 0, balls: 1, hitGainBase: 1, critMult: 1, trace: 1, startBallsAdd: 0, split: 1,
};

/** ボール威力に指数をかける（1 以下の威力は、かえって小さくならないようにそのまま） */
export function applyPowerExp(power: Decimal, exp: number): Decimal {
  return exp !== 1 && power.gt(1) ? power.pow(exp) : power;
}

/** Daemon: 所持データから、衝突ごとの威力上昇に足す量（Daemon は3乗根、Daemon+ は平方根） */
export function heldDataHitGain(mods: Mods, heldData: DecimalSource): Decimal {
  const d = Decimal.max(0, heldData);
  let r = ZERO;
  if (mods.heldDataHitGain) r = r.add(d.pow(1 / 3).mul(mods.heldDataHitGain));
  if (mods.heldDataHitGainSqrt) r = r.add(d.sqrt().mul(mods.heldDataHitGainSqrt));
  return r;
}

/**
 * missionLevels: クリアしたミッションのレベルの合計（Payload）
 * heldData: 所持データ（Daemon）
 */
/** データで買う強化の合計レベル（画面に出す Lv. の合計。最初は 7） */
export function totalLevel(levels: Levels): number {
  return Object.values(levels).reduce((a, b) => a + displayLevel(b), 0);
}

/** CHECKSUM: 合計レベルが決まった数の倍数になっているか（ミッション中でなければ常に true） */
export function checksumOk(levels: Levels): boolean {
  return pfx.checksumMod <= 0 || totalLevel(levels) % pfx.checksumMod === 0;
}

/** 大型DLC: 地球の外では、圧縮の新しい決まりを使う */
export function compressOffEarth(): boolean {
  return COSMIC_ENABLED && cosmic.offEarth;
}

/** 圧縮1段階ごとの、衝突ごとの威力上昇の倍率 */
export function compressHitGain(): number {
  return compressOffEarth() ? COMPRESS_HIT_GAIN_COSMIC : COMPRESS_HIT_GAIN;
}

/**
 * 圧縮機能: 1段階ごとにボールの数を10分の1にする（端数は切り上げ、最低1個）。
 * 地球の外の増殖数（split）は、1を下回ったら0にする（最低1個の得をなくすため）
 */
export function shrinkBalls(n: number, compress: number, split = false): number {
  if (compress <= 0) return n;
  const v = n * Math.pow(0.1, compress);
  if (split && compressOffEarth() && v < 1 - 1e-9) return 0;
  return Math.max(1, Math.ceil(v - 1e-9));
}

export function buildStats(
  levels: Levels, mods: Mods = emptyMods(), maxDepth = 1, missionLevels = 0, heldData: DecimalSource = 0, px: StatMults = NO_MULTS,
): Stats {
  const v = (id: UpgradeId) => UPGRADE_BY_ID[id].value(levels[id]);
  let gravity = 1;
  if (COSMIC_ENABLED) gravity = cosmic.gravity;
  // 圧縮機能: 1段階ごとに初期ボール数と増殖数が10分の1（端数は切り上げ、最低1個）
  const shrink = (n: number) => shrinkBalls(n, px.compress);
  const splitRaw = Math.round((v('split') + Math.round(mods.splitAdd)) * px.balls * px.split);
  // Daemon の分は強化の値に足すので、BufferOverflow などの % もかかる（FINE-TUNE は強化の値だけ）
  // FINE-TUNE（hitGainBase > 1）: 強化の値 v を v × max(100, v) にする（100 を超えたら2乗）
  const upHitGain = v('hitGain');
  const fineTuned = px.hitGainBase > 1 ? upHitGain * Math.max(px.hitGainBase, upHitGain) : upHitGain;
  const baseHitGain = heldDataHitGain(mods, heldData).add(fineTuned);
  // 代償で下がっても 0 未満にはしない
  const finishHitGain = (pct: number) => baseHitGain.mul(1 + pct).add(mods.hitGainFlat).max(0).mul((1 - Math.min(1, mods.hitGainCutPct)) * px.hitGain);
  return {
    power: v('power'),
    powerMult: 1 + mods.powerPct + mods.perDepthPowerPct * maxDepth + mods.missionLevelPowerPct * missionLevels,
    finalPowerMult: px.power,
    compress: px.compress,
    // 重力（DLC）: ほかの指数の効果をかけたあとの指数を、最後に重力で割る（LOCKDOWN の1.05乗と同じ場所）
    powerExp: (1 + mods.powerExpAdd) * (checksumOk(levels) ? 1 : pfx.checksumExp) / gravity,
    damageExp: pfx.damageExp,
    dataExp: 1 / gravity,
    bossPowerPct: mods.bossPowerPct,
    bossMissionPowerPct: mods.bossMissionPowerPct,
    lowTracePowerPct: mods.lowTracePowerPct,
    highTracePowerPct: mods.highTracePowerPct,
    topLayersMult: 1 + mods.topLayersPct,
    critChance: mods.critChance,
    halfHpCrit: mods.halfHpCrit,
    critMult: (CRIT_MULT + mods.critMultAdd) * px.critMult,
    halfHpCritMult: (CRIT_MULT + mods.critMultAdd + mods.halfHpCritMultAdd) * px.critMult,
    startOverflowPct: mods.startOverflowPct,
    critChainHits: mods.critChainHits,
    critDataPct: mods.critDataPct,
    doubleCrit: mods.doubleCrit,
    halfHpDoubleCrit: mods.halfHpDoubleCrit,
    revivePowerPct: mods.revivePowerPct,
    hitKeyPct: mods.hitKeyPct,
    clearFxMult: 1 - Math.min(0.9, mods.clearFxCut),
    fastStart: mods.fastStart > 0,
    overflowPct: mods.overflowPct,
    hitGainAtCap: finishHitGain(mods.hitGainPct + mods.capHitGainPct),
    capPowerPct: mods.capPowerPct,
    capClearPct: mods.capClearPct,
    timePowerPct: mods.timePowerPct,
    dropUpgrade: mods.dropUpgrade,
    startPowerPct: mods.startPowerPct,
    reviveDrop: Math.min(1, mods.reviveDrop),
    shallowClearPct: mods.shallowClearPct,
    bottomLayersMult: 1 + mods.bottomLayersPct,
    // 決まった量なので、獲得データ量の倍率も DATA LEAK の倍率もかけない
    hitDataFlat: mods.noData > 0 ? 0 : mods.hitDataFlat,
    overkill: mods.overkill > 0,
    overflowHitGain: mods.overflowHitGain > 0,
    maxDepth,
    startSharedHits: mods.startSharedHits,
    split: shrinkBalls(splitRaw, px.compress, true),
    splitRaw,
    replicatorPct: mods.replicatorPct,
    startBalls: shrink(Math.max(1, Math.round(v('startBalls') * (1 + mods.startBallsPct) * px.startBalls * px.balls + px.startBallsAdd))),
    speed: v('speed') * Math.max(MIN_SPEED, 1 + mods.speedPct),
    dataMult: mods.noData > 0 ? 0 : v('dataGain') * (1 + mods.dataPct) * (1 - Math.min(0.99, mods.dataCut)) * px.data * pfx.dataMult,
    earlyDataPct: mods.earlyDataPct,
    clearMult: 1 + mods.clearPct,
    bossClearPct: mods.bossClearPct,
    ransomPct: mods.ransomPct,
    // px.trace は、下限のあとでかける
    traceMult: v('trace') * Math.max(MIN_TRACE_MULT, 1 - mods.traceRedPct + mods.tracePenaltyPct) * px.trace,
    hitGain: finishHitGain(mods.hitGainPct),
    postExpPower: ONE,
    startOverflowAll: false,
    overflowX: 1,
    meteorMult: null,
    pulsarMult: null,
    protostar: null,
    protoX: 0,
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
  // 大きな値は K / M / … や指数で縮める（「6.80456…e+41」のように長くならないように）
  if (Math.abs(v) >= 1e6) return formatNum(v);
  return Number.isInteger(v) ? v.toString() : v.toFixed(2);
}
