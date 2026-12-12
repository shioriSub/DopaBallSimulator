/**
 * アドオン（装備）の定義・抽選・効果の計算。
 * 数値は docs/GAME_DESIGN.md の表に合わせる。
 */
import { Decimal, type DecimalSource } from './big';
import { DDOS_OVERFLOW_CAP } from './config';
import { formatBytes, formatNum } from './format';
import { addMods, emptyMods, type ModKey, type Mods } from './mods';
import { tr } from './i18n';

export type AddonId =
  | 'boost' | 'stealth' | 'miner'
  | 'overclock' | 'overflow' | 'cache'
  | 'brute' | 'replicator' | 'sniffer'
  | 'exploit' | 'rootkit' | 'ransom'
  | 'overload' | 'chain' | 'phishing'
  | 'heartbleed' | 'forkbomb' | 'darkmarket'
  | 'ddos' | 'botnet' | 'cryptojacker'
  | 'sqli' | 'privesc' | 'keylogger'
  | 'payload' | 'persistence' | 'exfiltration'
  | 'blueprint' | 'daemon' | 'typosquatting';

export type Role = 'short' | 'long' | 'farm';

/** 役割の表示名（BURST: 短期決戦、SIEGE: 長期戦・ボス戦、HARVEST: 稼ぎ） */
export const ROLE_NAME: Record<Role, string> = { short: 'BURST', long: 'SIEGE', farm: 'HARVEST' };

export const RARITIES = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'ZERO-DAY'] as const;
export type Rarity = 0 | 1 | 2 | 3 | 4;
/** レア度ごとの色 */
export const RARITY_COLOR = ['#9fb8d6', '#3fe0ff', '#b77dff', '#ffd166', '#ff4d6d'];
export const LEGENDARY: Rarity = 3;
export const ZERO_DAY: Rarity = 4;

/** レア度ごとのドロップ率（ZERO-DAY は落ちない） */
export const RARITY_DROP = [0.7, 0.23, 0.06, 0.01, 0];
/** 分解で手に入るフラグメント */
export const FRAGMENTS = [1, 3, 10, 30, 100];

/** ステージクリア時の基本のドロップ率 */
export const BASE_DROP_RATE = 0.25;
/** 最初の装備スロット数と、インベントリ（装備していないもの）の容量 */
export const START_SLOTS = 3;
export const MAX_SLOTS = 5;
export const INVENTORY_CAP = 30;

/** 数値のぶれ（表の値の 85%〜115%） */
export const ROLL_MIN = 0.85;
export const ROLL_MAX = 1.15;

/** ミッション LOCKDOWN で落ちやすくなるレア度 */
const RARITY_DROP_BETTER = [0.5, 0.35, 0.12, 0.03, 0];

/**
 * ミッション（LOCKDOWN）の報酬で変わる、アドオンまわりの値。
 * ミッションの達成状況から syncFormula（missions.ts）で設定する。
 */
export const perks = {
  /** 分解で手に入るフラグメントの倍率 */
  fragMult: 1,
  /** 合成したときの数値のぶれの下限 */
  mergeRollMin: ROLL_MIN,
  /** レア度の高いアドオンが落ちやすいか */
  betterRarity: false,
  /** 追加効果の倍率 */
  extraMult: 1,
  /** 強化されたアドオン（名前に + が付く）が手に入るか（今は使っていない。+ はアップデートでだけ手に入る） */
  plusItems: false,
  /** + のアドオンを分解したときのフラグメントの倍率（実績 SALVAGE MODE で100倍） */
  plusFragMult: 1,
};
/** + のアドオンを合成・リロールするときのフラグメントの倍率 */
export const PLUS_FRAGMENT_COST = 100;
export const BASE_PERKS = { ...perks };

/** 分解で手に入るフラグメント（plus: + のアドオンか） */
export function fragmentsFor(rarity: Rarity, plus = false): number {
  return FRAGMENTS[rarity] * perks.fragMult * (plus ? perks.plusFragMult : 1);
}

export interface AddonDef {
  id: AddonId;
  name: string;
  role: Role;
  /** 落ちる深度の範囲 */
  band: [number, number];
  /** 主効果が足される能力値（Blueprint は能力値に足さない） */
  key?: ModKey;
  /** レア度ごとの主効果（目安の値） */
  values: [number, number, number, number, number];
  /** レア度によらない代償（主効果と一緒に付く） */
  penalty?: Partial<Mods>;
  /** + のときだけ代償が変わるもの（Heartbleed+）。ないときは penalty と同じ */
  plusPenalty?: Partial<Mods>;
  /** 効果の説明（値を入れる） */
  text(v: number): string;
  /** 状況によって効き方が変わるものの、今の効力（説明のうしろに付ける） */
  now?(v: number, ctx: EffectContext): string;
  /** + のときだけ主効果の中身が変わるもの（Daemon+） */
  plusMain?: { key: ModKey; text(v: number): string; now?(v: number, ctx: EffectContext): string };
  /** アイコン（24×24 の SVG の中身） */
  icon: string;
}

/** 主効果の能力値と説明（+ で中身が変わるものは + の分） */
export function mainEffect(id: AddonId, plus?: boolean): Pick<AddonDef, 'key' | 'text' | 'now'> {
  const def = ADDON_BY_ID[id];
  return plus && def.plusMain ? def.plusMain : def;
}

/** 今の効力を出すのに使う、プレイの状況 */
export interface EffectContext {
  /** クリアしたミッションのレベルの合計（Payload） */
  missionLevels: number;
  /** 最も深く到達した深度 */
  maxDepth: number;
  /** 今選んでいる深度 */
  depth: number;
  /** 所持データ（Daemon） */
  heldData: DecimalSource;
}

const pct = (v: number) => {
  const p = v * 100;
  return `${Number.isInteger(Math.round(p * 10) / 10) ? Math.round(p) : (Math.round(p * 10) / 10).toFixed(1)}%`;
};

/** 回数の表示（2回分、4.5回分） */
const times = (v: number) => tr('{0}回分', trim2(v));
const trim2 = (v: number) => String(Math.round(v * 100) / 100);
const trim3 = (v: number) => String(Math.round(v * 1000) / 1000);
/** 小さな割合の表示（0.0025% など） */
const pctFine = (v: number) => `${Number((v * 100).toPrecision(2))}%`;
/** Blueprint の効果時間の表示（分の値） */
const minutes = (v: number) => {
  const s = Math.round(v * 60);
  return s % 60 === 0 ? tr('{0}分', s / 60) : tr('{0}分{1}秒', Math.floor(s / 60), s % 60);
};
/** 残り時間の表示（「1時間2分」「3分4秒」） */
export function formatLeft(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return tr('{0}時間{1}分', h, m);
  return m > 0 ? tr('{0}分{1}秒', m, s % 60) : tr('{0}秒', s);
}
/** 浅いステージで効くもの（Exfiltration など）が、今選んでいる深度で効くか */
const shallowNow = (c: EffectContext) => (c.depth < c.maxDepth ? tr('深度{0}では有効', c.depth) : tr('深度{0}では無効（深度{1}まで有効）', c.depth, c.maxDepth - 1));

export const ADDONS: AddonDef[] = [
  {
    id: 'boost', name: 'Boost.sh', role: 'short', band: [1, 10], key: 'powerPct',
    values: [0.25, 0.40, 0.60, 0.90, 1.30], text: (v) => tr('ボール威力 +{0}', pct(v)),
    icon: '<path d="M12 3l6 7h-4v6h-4v-6H6z"/><path d="M8 20h8"/>',
  },
  {
    id: 'stealth', name: 'StealthProxy', role: 'long', band: [1, 10], key: 'traceRedPct',
    values: [0.06, 0.09, 0.12, 0.16, 0.20], text: (v) => tr('逆探知速度 -{0}', pct(v)),
    icon: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 20L20 4"/>',
  },
  {
    id: 'miner', name: 'DataMiner', role: 'farm', band: [1, 10], key: 'dataPct',
    values: [0.50, 0.80, 1.20, 1.80, 2.60], text: (v) => tr('獲得データ量 +{0}', pct(v)),
    icon: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M12 15v6M9 18l3 3 3-3"/>',
  },
  {
    id: 'overclock', name: 'Overclock', role: 'short', band: [11, 20], key: 'speedPct',
    values: [0.10, 0.15, 0.20, 0.28, 0.38], text: (v) => tr('ボール速度 +{0}', pct(v)),
    icon: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l5-6"/><path d="M8 21h8"/>',
  },
  {
    id: 'rootkit', name: 'Rootkit', role: 'long', band: [11, 20], key: 'bossMissionPowerPct',
    values: [0.60, 1.00, 1.50, 2.20, 3.20], text: (v) => tr('ボス戦と通常ミッションでのボール威力 +{0}', pct(v)),
    icon: '<path d="M12 3v8"/><path d="M12 11c-3 0-6 3-7 9M12 11c3 0 6 3 7 9M12 11v10"/>',
  },
  {
    id: 'cache', name: 'CachePoison', role: 'farm', band: [11, 20], key: 'clearPct',
    values: [1.0, 1.6, 2.5, 4.0, 6.0], text: (v) => tr('クリアボーナス +{0}', pct(v)),
    icon: '<rect x="4" y="4" width="16" height="16"/><path d="M8 9h8M8 13h8M8 17h4"/><circle cx="17" cy="17" r="2"/>',
  },
  {
    id: 'brute', name: 'BruteForce', role: 'short', band: [21, 30], key: 'topLayersPct',
    values: [1.0, 1.6, 2.5, 4.0, 6.0], text: (v) => tr('最初の3枚の層へのダメージ +{0}', pct(v)),
    icon: '<path d="M14 3l7 7-3 3-7-7z"/><path d="M12 9L3 18l3 3 9-9"/>',
  },
  {
    id: 'replicator', name: 'Replicator', role: 'long', band: [21, 30], key: 'replicatorPct',
    values: [0.08, 0.10, 0.13, 0.17, 0.22], text: (v) => tr('増殖のとき、今のボール数の {0} を追加', pct(v)),
    icon: '<circle cx="8" cy="9" r="4"/><circle cx="16" cy="15" r="4"/><path d="M18 3v4M16 5h4"/>',
  },
  {
    id: 'sniffer', name: 'PacketSniffer', role: 'farm', band: [21, 30], key: 'dropPt',
    values: [0.03, 0.05, 0.07, 0.10, 0.14], text: (v) => tr('アドオンのドロップ率 +{0}', pct(v).replace('%', 'pt')),
    icon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 12l6-6"/>',
  },
  {
    id: 'exploit', name: 'Exploit', role: 'short', band: [31, 40], key: 'critChance',
    values: [0.10, 0.13, 0.17, 0.22, 0.28], text: (v) => tr('クリティカル率 +{0}（クリティカルはダメージ3倍）', pct(v)),
    icon: '<path d="M12 2v6M12 16v6M2 12h6M16 12h6"/><path d="M10 10l4 4M14 10l-4 4"/>',
  },
  {
    id: 'overflow', name: 'BufferOverflow', role: 'long', band: [31, 40], key: 'hitGainPct',
    values: [0.25, 0.40, 0.60, 0.90, 1.30], text: (v) => tr('衝突ごとの威力上昇 +{0}', pct(v)),
    icon: '<rect x="5" y="11" width="14" height="10"/><path d="M8 11V7M12 11V3M16 11V7"/>',
  },
  {
    id: 'ransom', name: 'Ransomware', role: 'farm', band: [31, 40], key: 'ransomPct',
    values: [0.02, 0.03, 0.045, 0.065, 0.09], text: (v) => tr('クリアした時点で、逆探知ゲージの残り1%ごとにクリアボーナス +{0}', pct(v)),
    now: (v) => tr('ゲージが50%残っていれば +{0}', pct(v * 50)),
    icon: '<rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><path d="M12 14v4"/>',
  },
  {
    id: 'overload', name: 'Overload', role: 'short', band: [41, 50], key: 'powerPct',
    // 2026-12-12: 代償に逆探知速度 +25% を追加（衝突ごとの威力上昇を使わないビルドでも代償が効くように）
    values: [3.0, 4.0, 5.5, 7.5, 10.0], penalty: { hitGainCutPct: 0.5, tracePenaltyPct: 0.25 },
    text: (v) => tr('ボール威力 +{0}（代償: 衝突ごとの威力上昇 -50%・逆探知速度 +25%）', pct(v)),
    icon: '<path d="M13 2L5 14h6l-2 8 8-12h-6z"/>',
  },
  {
    id: 'chain', name: 'ChainReaction', role: 'long', band: [41, 50], key: 'critChainHits',
    values: [2, 3, 4.5, 6.5, 9],
    text: (v) => tr('クリティカルのたびに、ボールの威力が「衝突ごとの威力上昇」の {0} 追加で上がる', times(v)),
    icon: '<circle cx="5" cy="12" r="3"/><circle cx="19" cy="6" r="3"/><circle cx="19" cy="18" r="3"/><path d="M8 11l8-4M8 13l8 4"/>',
  },
  {
    id: 'phishing', name: 'Phishing', role: 'farm', band: [41, 50], key: 'critDataPct',
    values: [0.01, 0.016, 0.025, 0.04, 0.06], text: (v) => tr('クリティカルのたびに、層1枚分のデータの {0} を獲得', pct(v)),
    icon: '<path d="M12 3v11a4 4 0 0 1-8 0"/><path d="M4 14l-1-3"/><circle cx="12" cy="3" r="1"/><path d="M15 10l5-3M15 14h6"/>',
  },
  {
    id: 'heartbleed', name: 'Heartbleed', role: 'short', band: [51, 60], key: 'halfHpCrit',
    // 2026-12-12: 代償を「データが手に入らない」から「獲得データ量が10分の1」（+ は半分）に。クリティカル倍率の効果も付く（SHARED_BONUS）
    values: [0.2, 0.28, 0.38, 0.5, 0.65], penalty: { dataCut: 0.9 }, plusPenalty: { dataCut: 0.5 },
    text: (v) => tr('耐久値が半分を切った層へのクリティカル率 +{0}（代償: 獲得データ量が10分の1）', pct(v)),
    plusMain: { key: 'halfHpCrit', text: (v) => tr('耐久値が半分を切った層へのクリティカル率 +{0}（代償: 獲得データ量が半分）', pct(v)) },
    icon: '<path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z"/><path d="M12 8v6M12 17v1"/>',
  },
  {
    id: 'forkbomb', name: 'ForkBomb', role: 'long', band: [51, 60], key: 'splitAdd',
    values: [8, 12, 18, 26, 38], text: (v) => tr('増殖数 +{0} 個', Math.round(v)),
    icon: '<circle cx="12" cy="19" r="2"/><path d="M12 17V12M12 12L6 6M12 12l6-6M12 12V4"/><circle cx="6" cy="5" r="1.5"/><circle cx="18" cy="5" r="1.5"/><circle cx="12" cy="3" r="1.5"/>',
  },
  {
    id: 'darkmarket', name: 'DarkMarket', role: 'farm', band: [51, 60], key: 'clearFragments',
    values: [0.1, 0.16, 0.25, 0.4, 0.6], text: (v) => tr('ステージクリアのたびに、フラグメント +{0}', trim2(v)),
    icon: '<path d="M4 9l2-5h12l2 5"/><path d="M4 9h16v11H4z"/><path d="M9 20v-6h6v6"/>',
  },
  {
    id: 'ddos', name: 'DDoS', role: 'short', band: [61, 70], key: 'startBallsPct',
    values: [1.0, 1.5, 2.2, 3.2, 4.5], text: (v) => tr('初期ボール数 +{0}', pct(v)),
    icon: '<circle cx="12" cy="12" r="2"/><path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.3 6.3l2.8 2.8M14.9 14.9l2.8 2.8M6.3 17.7l2.8-2.8M14.9 9.1l2.8-2.8"/>',
  },
  {
    id: 'botnet', name: 'Botnet', role: 'long', band: [61, 70], key: 'capHitGainPct',
    values: [0.6, 1.0, 1.5, 2.2, 3.2], text: (v) => tr('ボールが上限に達している間、衝突ごとの威力上昇 +{0}', pct(v)),
    icon: '<rect x="9" y="3" width="6" height="5"/><rect x="3" y="16" width="6" height="5"/><rect x="15" y="16" width="6" height="5"/><path d="M12 8v4M6 16v-4h12v4"/>',
  },
  {
    id: 'cryptojacker', name: 'Cryptojacker', role: 'farm', band: [61, 70], key: 'capClearPct',
    values: [1.5, 2.4, 3.6, 5.2, 7.5], text: (v) => tr('クリアした時点でボールが上限に達していれば、クリアボーナス ×{0}', trim2(1 + v)),
    icon: '<circle cx="12" cy="12" r="8"/><path d="M14.5 9.5a3 3 0 1 0 0 5M12 6v2M12 16v2"/>',
  },
  {
    id: 'sqli', name: 'SQLInjection', role: 'short', band: [71, 80], key: 'critMultAdd',
    values: [1.5, 2.2, 3.0, 4.2, 6.0], text: (v) => tr('クリティカルのダメージ倍率 +{0}倍', trim2(v)),
    icon: '<ellipse cx="12" cy="5" rx="7" ry="2.5"/><path d="M5 5v10c0 1.4 3.1 2.5 7 2.5"/><path d="M19 5v6"/><path d="M15 14l3 3-3 3M21 20h-2"/>',
  },
  {
    id: 'privesc', name: 'PrivilegeEscalation', role: 'long', band: [71, 80], key: 'timePowerPct',
    values: [0.50, 0.76, 1.10, 1.60, 2.20], text: (v) => tr('同じ層を攻撃している間、ボール威力が1秒ごとに +{0}（層を壊すと元に戻る）', pct(v)),
    icon: '<path d="M4 20h4v-5h4v-5h4V5h4"/><path d="M14 5h6v6"/>',
  },
  {
    id: 'keylogger', name: 'Keylogger', role: 'farm', band: [71, 80], key: 'dropUpgrade',
    values: [0.05, 0.08, 0.12, 0.18, 0.26], text: (v) => tr('ステージクリアでアドオンが落ちたとき、{0} の確率でレア度が1段階上がる', pct(v)),
    icon: '<rect x="2" y="7" width="20" height="11"/><path d="M6 11h1M10 11h1M14 11h1M18 11h1M7 15h10"/>',
  },
  {
    id: 'payload', name: 'Payload', role: 'short', band: [81, 90], key: 'missionLevelPowerPct',
    values: [0.10, 0.16, 0.24, 0.35, 0.50], text: (v) => tr('クリアしたミッションのレベル1つごとに、ボール威力 +{0}', pct(v)),
    now: (v, c) => tr('現在 +{0}（{1} レベル分）', pct(v * c.missionLevels), c.missionLevels),
    icon: '<path d="M12 2l3 6-3 2-3-2z"/><path d="M9 8l-3 9h12l-3-9"/><path d="M8 21h8"/>',
  },
  {
    id: 'persistence', name: 'Persistence', role: 'long', band: [81, 90], key: 'reviveDrop',
    values: [0.2, 0.3, 0.4, 0.5, 0.65], text: (v) => tr('逆探知ゲージが満タンになったとき、1ステージに1回だけゲージを {0} まで戻して続ける', pct(1 - v)),
    icon: '<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v5h5"/><path d="M12 8v4l3 2"/>',
  },
  {
    id: 'exfiltration', name: 'Exfiltration', role: 'farm', band: [81, 90], key: 'shallowClearPct',
    values: [2.0, 3.0, 4.5, 6.5, 9.0], text: (v) => tr('最も深く到達した深度より浅いステージでは、クリアボーナス ×{0}', trim2(1 + v)),
    now: (_v, c) => shallowNow(c),
    icon: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v4h16v-4"/>',
  },
  {
    // 主効果の値は効果時間（分。ぶれはない）。装備している間だけ時間が減り、リロールしても元に戻らない
    id: 'blueprint', name: 'Blueprint', role: 'short', band: [91, 100],
    values: [3, 5, 8, 11, 15],
    text: (v) => tr('左隣のスロットのアドオンの効果（追加効果を含む）をコピーする。効果時間 {0}（装備している間だけ減る）', minutes(v)),
    icon: '<rect x="3" y="3" width="18" height="18"/><path d="M3 9h18M9 9v12"/><path d="M13 13h5v5h-5z" stroke-dasharray="2 1.5"/>',
  },
  {
    id: 'daemon', name: 'Daemon', role: 'long', band: [91, 100], key: 'heldDataHitGain',
    // 2026-12-12: 4乗根から3乗根に（深い深度で誤差にならないように）
    values: [0.05, 0.08, 0.12, 0.18, 0.26], text: (v) => tr('所持データに応じて、衝突ごとの威力上昇 +（所持データの3乗根 × {0}）', trim2(v)),
    now: (v, c) => tr('現在 +{0}（所持データ {1}）', formatNum(Decimal.max(0, c.heldData).pow(1 / 3).mul(v)), formatBytes(c.heldData)),
    // Daemon+: 4乗根では深い深度で誤差になるため、平方根にする（2026-12-10。一度は所持データに比例させたが強すぎた）
    plusMain: {
      key: 'heldDataHitGainSqrt',
      text: (v) => tr('所持データに応じて、衝突ごとの威力上昇 +（所持データの平方根 × {0}）', trim2(v)),
      now: (v, c) => tr('現在 +{0}（所持データ {1}）', formatNum(Decimal.max(0, c.heldData).sqrt().mul(v)), formatBytes(c.heldData)),
    },
    icon: '<circle cx="12" cy="9" r="6"/><path d="M7 4L5 1M17 4l2-3"/><path d="M9 9h.01M15 9h.01"/><path d="M8 18l4 4 4-4M12 15v7"/>',
  },
  {
    id: 'typosquatting', name: 'Typosquatting', role: 'farm', band: [91, 100], key: 'hitDataFlat',
    values: [250, 750, 2500, 7500, 25000], text: (v) => tr('ファイアウォールに衝突するたびに、データ +{0}（獲得データ量の倍率はかからない）', formatBytes(v)),
    icon: '<path d="M4 6h16M4 12h10M4 18h7"/><path d="M15 15l5 5M20 15l-5 5"/>',
  },
];

export const ADDON_BY_ID = Object.fromEntries(ADDONS.map((a) => [a.id, a])) as Record<AddonId, AddonDef>;

type Five = [number, number, number, number, number];
/**
 * 強化されたアドオン（名前に + が付く）の主効果。深度101以降でも通用するように、1つずつ決めた値。
 * 効果の種類と代償は元のものと同じ。
 */
export const PLUS_VALUES: Record<AddonId, Five> = {
  // 深度1〜10
  boost: [6.0, 8.0, 11.0, 15.0, 20.0],
  stealth: [0.22, 0.26, 0.30, 0.35, 0.42],
  miner: [3.0, 4.8, 7.2, 10.5, 15.0],
  // 深度11〜20
  overclock: [0.45, 0.55, 0.68, 0.82, 1.00],
  rootkit: [5.0, 8.0, 12.0, 18.0, 26.0],
  cache: [8.0, 13.0, 20.0, 30.0, 45.0],
  // 深度21〜30
  brute: [10.0, 15.0, 22.0, 32.0, 45.0],
  replicator: [0.25, 0.30, 0.36, 0.44, 0.55],
  sniffer: [0.16, 0.20, 0.25, 0.31, 0.38],
  // 深度31〜40
  exploit: [0.30, 0.36, 0.43, 0.52, 0.62],
  overflow: [2.5, 3.6, 5.2, 7.5, 11.0],
  ransom: [0.12, 0.16, 0.22, 0.30, 0.40],
  // 深度41〜50
  overload: [15.0, 20.0, 28.0, 38.0, 52.0],
  chain: [12, 17, 24, 33, 45],
  phishing: [0.08, 0.11, 0.15, 0.21, 0.29],
  // 深度51〜60
  heartbleed: [0.68, 0.76, 0.85, 0.93, 1.00],
  forkbomb: [80, 120, 170, 240, 340],
  darkmarket: [2.0, 3.0, 4.5, 6.5, 9.0],
  // 深度61〜70
  ddos: [6.0, 8.5, 12.0, 16.0, 22.0],
  botnet: [5.0, 7.5, 11.0, 15.5, 22.0],
  cryptojacker: [10.0, 16.0, 25.0, 37.0, 55.0],
  // 深度71〜80
  sqli: [9.0, 13.0, 18.0, 25.0, 35.0],
  privesc: [3.00, 4.20, 6.00, 8.40, 12.00],
  keylogger: [0.30, 0.38, 0.48, 0.60, 0.75],
  // 深度81〜90
  payload: [0.55, 0.75, 1.00, 1.35, 1.80],
  persistence: [0.70, 0.75, 0.80, 0.85, 0.90],
  exfiltration: [12.0, 19.0, 29.0, 43.0, 65.0],
  // 深度91〜100
  blueprint: [20, 30, 40, 50, 60],
  daemon: [0.35, 0.48, 0.65, 0.88, 1.20],
  typosquatting: [5e7, 1.5e8, 5e8, 1.5e9, 5e9],
};

/**
 * 版7（2026-12-09 の見直し前）の + の主効果。古いセーブのアドオンを新しい表に合わせるのに使う
 */
const OLD_V7_PLUS: Partial<Record<AddonId, Five>> = {
  boost: [1.5, 2.4, 3.6, 5.2, 7.5], stealth: [0.10, 0.14, 0.18, 0.23, 0.28], exploit: [0.18, 0.23, 0.29, 0.36, 0.45],
  overload: [6.0, 8.5, 12.0, 16.5, 23.0], heartbleed: [0.35, 0.45, 0.57, 0.70, 0.85], forkbomb: [30, 45, 65, 90, 125],
  darkmarket: [0.4, 0.6, 0.9, 1.3, 1.8], payload: [0.25, 0.38, 0.55, 0.80, 1.15],
};
/** 版8 の + の主効果（版9で上げたもの） */
const OLD_V8_PLUS: Partial<Record<AddonId, Five>> = {
  overclock: [0.20, 0.28, 0.38, 0.50, 0.65],
  brute: [6.0, 10.0, 15.0, 23.0, 35.0],
  replicator: [0.20, 0.26, 0.33, 0.42, 0.55],
  sniffer: [0.06, 0.09, 0.12, 0.16, 0.22],
  overflow: [1.5, 2.4, 3.6, 5.2, 7.5],
  ransom: [0.06, 0.09, 0.13, 0.18, 0.25],
  chain: [6, 9, 13, 18, 25],
  phishing: [0.025, 0.04, 0.06, 0.09, 0.13],
  ddos: [3.0, 4.5, 6.5, 9.0, 12.5],
  botnet: [3.0, 4.8, 7.2, 10.5, 15.0],
  sqli: [6.0, 9.0, 13.0, 19.0, 27.0],
  privesc: [0.75, 1.10, 1.60, 2.25, 3.25],
  keylogger: [0.12, 0.18, 0.26, 0.36, 0.50],
  persistence: [0.35, 0.45, 0.55, 0.68, 0.80],
  daemon: [0.08, 0.12, 0.18, 0.26, 0.38],
};
/** LEGENDARY 以上の + に付く追加効果の倍率（版9から） */
export const PLUS_EXTRA_MULT = 3;

/** + のアドオンにだけ付く、2つ目の効果 */
export interface PlusBonusDef {
  /** レア度ごとの値（主効果と同じぶれがかかる） */
  values: Five;
  /** ぶれをかけない（決まった効果） */
  fixed?: boolean;
  mods(v: number): Partial<Mods>;
  text(v: number): string;
}

export const PLUS_BONUS: Partial<Record<AddonId, PlusBonusDef>> = {
  // 説明に出ない効果: ステージ開始時、ボールが最初の層の少し上から勢いよく落ちてくる（fastStart）
  overclock: {
    values: [0.75, 0.75, 0.75, 0.75, 0.75], fixed: true, mods: (v) => ({ clearFxCut: v, fastStart: 1 }),
    text: (v) => tr('ステージクリアの演出が {0}分の1の長さになる', Math.round(1 / (1 - v))),
  },
  boost: { values: [0.01, 0.015, 0.02, 0.03, 0.04], mods: (v) => ({ powerExpAdd: v }), text: (v) => tr('ボール威力の指数 +{0}', trim3(v)) },
  rootkit: { values: [0.012, 0.018, 0.024, 0.034, 0.045], mods: (v) => ({ powerExpAdd: v }), text: (v) => tr('ボール威力の指数 +{0}', trim3(v)) },
  brute: { values: [0.014, 0.02, 0.027, 0.038, 0.05], mods: (v) => ({ powerExpAdd: v }), text: (v) => tr('ボール威力の指数 +{0}', trim3(v)) },
  // Payload+ の指数は、クリアしたミッションの数によらない決まった値（ぶれはかかる）
  payload: { values: [0.03, 0.045, 0.06, 0.08, 0.11], mods: (v) => ({ powerExpAdd: v }), text: (v) => tr('ボール威力の指数 +{0}', trim3(v)) },
  // DataMiner+: 装備している間、主効果が上がり続ける（minerGrowth）
  miner: {
    values: [1, 1, 1, 1, 1], fixed: true, mods: () => ({}),
    text: () => tr('装備している間、主効果が上がり続ける（{0}時間で2倍。外すと元に戻る）', MINER_GROW_SECONDS / 3600),
  },
  stealth: { values: [0.015, 0.02, 0.03, 0.04, 0.05], mods: (v) => ({ breakHeal: v }), text: (v) => tr('層を1枚壊すたびに、逆探知ゲージが {0} 回復', pct(v)) },
  exploit: { values: [0.08, 0.11, 0.15, 0.20, 0.27], mods: (v) => ({ doubleCrit: v }), text: (v) => tr('ダブルクリティカル率 +{0}', pct(v)) },
  overload: { values: [0.02, 0.03, 0.04, 0.055, 0.075], mods: (v) => ({ powerExpAdd: v }), text: (v) => tr('ボール威力の指数 +{0}', trim3(v)) },
  heartbleed: {
    values: [0.15, 0.20, 0.27, 0.36, 0.48], mods: (v) => ({ halfHpDoubleCrit: v }),
    text: (v) => tr('耐久値が半分を切った層へのダブルクリティカル率 +{0}', pct(v)),
  },
  persistence: {
    values: [3.0, 4.5, 6.5, 9.0, 13.0], mods: (v) => ({ revivePowerPct: v }),
    text: (v) => tr('ゲージが戻ったあと、そのステージの間ボール威力 +{0}', pct(v)),
  },
  typosquatting: {
    values: [1e-6, 1.5e-6, 2.5e-6, 4e-6, 6e-6], mods: (v) => ({ hitKeyPct: v }),
    text: (v) => tr('衝突するたびに、今プレステージしたときにもらえるキーの {0} を獲得', pctFine(v)),
  },
};

/** + でないものにも付く効果（2026-12-12〜）。plus は + のときの値（主効果と同じぶれがかかる） */
export interface SharedBonusDef extends PlusBonusDef {
  plus: Five;
}
export const SHARED_BONUS: Partial<Record<AddonId, SharedBonusDef>> = {
  // ForkBomb: Replicator の約7割
  forkbomb: {
    values: [0.06, 0.07, 0.09, 0.12, 0.15], plus: [0.18, 0.21, 0.25, 0.31, 0.38], mods: (v) => ({ replicatorPct: v }),
    text: (v) => tr('増殖のとき、今のボール数の {0} を追加', pct(v)),
  },
  // DDoS: 終盤は初期ボール数が上限を超えるので、超えた分を過剰複製にする（STARVATION で強すぎないよう、上限の2倍まで）
  ddos: {
    values: [0.5, 0.5, 0.5, 0.5, 0.5], plus: [1, 1, 1, 1, 1], fixed: true, mods: (v) => ({ startOverflowPct: v }),
    text: (v) => tr('上限を超えた初期ボールの {0} が、ステージ開始時から過剰複製になる（上限の{1}倍まで）', pct(v), DDOS_OVERFLOW_CAP),
  },
  // Heartbleed: SQLInjection の6〜7割
  heartbleed: {
    values: [1.0, 1.5, 2.0, 2.8, 4.0], plus: [8, 10, 13, 16, 20], mods: (v) => ({ halfHpCritMultAdd: v }),
    text: (v) => tr('耐久値が半分を切った層へのクリティカルのダメージ倍率 +{0}倍', trim2(v)),
  },
};

/** 2つ目以降の効果の定義（+ だけのもの、+ でないものにも付くものの順）。付かないものは空 */
export function bonusDefs(id: AddonId, plus?: boolean): PlusBonusDef[] {
  const shared = SHARED_BONUS[id];
  const list: (PlusBonusDef | undefined)[] = plus ? [PLUS_BONUS[id], shared && { ...shared, values: shared.plus }] : [shared];
  return list.filter((b): b is PlusBonusDef => !!b);
}

/** DataMiner+ の主効果が2倍になるまでの、装備している秒数（そのあとも同じ速さで上がり続ける） */
export const MINER_GROW_SECONDS = 3600;

/** DataMiner+ の主効果にかかる倍率（1 + 続けて装備している秒数 / 1時間）。ほかのアドオンは 1 */
export function minerGrowth(item: AddonItem): number {
  if (item.id !== 'miner' || !item.plus) return 1;
  return 1 + (item.worn ?? 0) / MINER_GROW_SECONDS;
}

/** 2つ目以降の効果と実際の値（主効果のぶれをそのまま使う） */
export function bonusValues(item: AddonItem): { def: PlusBonusDef; v: number }[] {
  const roll = item.main / valuesOf(item.id, item.plus)[item.rarity];
  return bonusDefs(item.id, item.plus).map((def) => ({ def, v: def.values[item.rarity] * (def.fixed ? 1 : roll) }));
}

/** レア度ごとの主効果の表（+ かどうかで変わる） */
export function valuesOf(id: AddonId, plus = false): Five {
  return plus ? PLUS_VALUES[id] : ADDON_BY_ID[id].values;
}

/** 表示する名前（強化されたものは + が付く） */
export function itemName(item: { id: AddonId; plus?: boolean }): string {
  return ADDON_BY_ID[item.id].name + (item.plus ? '+' : '');
}

/** LEGENDARY 以上に付く追加効果 */
export interface ExtraDef {
  id: string;
  role: Role;
  /** LEGENDARY のときの値（ZERO-DAY は 1.5 倍） */
  value: number;
  mods(v: number): Partial<Mods>;
  text(v: number): string;
  /** 状況によって効き方が変わるものの、今の効力 */
  now?(v: number, ctx: EffectContext): string;
}

export const EXTRAS: ExtraDef[] = [
  // 短期
  { id: 's_power', role: 'short', value: 0.4, mods: (v) => ({ powerPct: v }), text: (v) => tr('ボール威力 +{0}', pct(v)) },
  { id: 's_speed', role: 'short', value: 0.18, mods: (v) => ({ speedPct: v }), text: (v) => tr('ボール速度 +{0}', pct(v)) },
  { id: 's_top', role: 'short', value: 1.2, mods: (v) => ({ topLayersPct: v }), text: (v) => tr('最初の3枚の層へのダメージ +{0}', pct(v)) },
  { id: 's_rush', role: 'short', value: 1.8, mods: (v) => ({ lowTracePowerPct: v }), text: (v) => tr('逆探知ゲージが30%未満の間、ボール威力 +{0}', pct(v)) },
  {
    id: 's_swarm', role: 'short', value: 0.8, mods: (v) => ({ startBallsPct: v, tracePenaltyPct: 0.2 }),
    text: (v) => tr('初期ボール数 +{0}（代償: 逆探知速度 +20%）', pct(v)),
  },
  { id: 's_depth', role: 'short', value: 0.03, mods: (v) => ({ perDepthPowerPct: v }), text: (v) => tr('最も深く到達した深度1つごとに、ボール威力 +{0}', pct(v)),
    now: (v, c) => tr('現在 +{0}（深度{1}）', pct(v * c.maxDepth), c.maxDepth),
  },
  { id: 's_crit', role: 'short', value: 0.08, mods: (v) => ({ critChance: v }), text: (v) => tr('クリティカル率 +{0}', pct(v)) },
  { id: 's_overflow', role: 'short', value: 0.6, mods: (v) => ({ overflowPct: v }), text: (v) => tr('過剰複製の倍率 +{0}', pct(v)) },
  { id: 's_start', role: 'short', value: 2.5, mods: (v) => ({ startPowerPct: v }), text: (v) => tr('ステージ開始から10秒間、ボール威力 +{0}', pct(v)) },
  // 長期
  { id: 'l_trace', role: 'long', value: 0.1, mods: (v) => ({ traceRedPct: v }), text: (v) => tr('逆探知速度 -{0}', pct(v)) },
  { id: 'l_hit', role: 'long', value: 0.4, mods: (v) => ({ hitGainPct: v }), text: (v) => tr('衝突ごとの威力上昇 +{0}', pct(v)) },
  { id: 'l_boss', role: 'long', value: 0.8, mods: (v) => ({ bossPowerPct: v }), text: (v) => tr('ボス戦でのボール威力 +{0}', pct(v)) },
  { id: 'l_heal', role: 'long', value: 0.03, mods: (v) => ({ breakHeal: v }), text: (v) => tr('層を1枚壊すたびに、逆探知ゲージが {0} 回復', pct(v)) },
  { id: 'l_last', role: 'long', value: 1.5, mods: (v) => ({ highTracePowerPct: v }), text: (v) => tr('逆探知ゲージが75%を超えている間、ボール威力 +{0}', pct(v)) },
  {
    id: 'l_heavy', role: 'long', value: 0.5, mods: (v) => ({ hitGainPct: v, speedPct: -0.2 }),
    text: (v) => tr('衝突ごとの威力上昇 +{0}（代償: ボール速度 -20%）', pct(v)),
  },
  {
    id: 'l_crit', role: 'long', value: 1.5, mods: (v) => ({ critChainHits: v }),
    text: (v) => tr('クリティカルのたびに、ボールの威力が「衝突ごとの威力上昇」の {0} 追加で上がる', times(v)),
  },
  {
    id: 'l_cap', role: 'long', value: 0.7, mods: (v) => ({ capHitGainPct: v }),
    text: (v) => tr('ボールが上限に達している間、衝突ごとの威力上昇 +{0}', pct(v)),
  },
  { id: 'l_bottom', role: 'long', value: 1.5, mods: (v) => ({ bottomLayersPct: v }), text: (v) => tr('最後の3枚の層へのダメージ +{0}', pct(v)) },
  // 稼ぎ
  { id: 'f_data', role: 'farm', value: 1.0, mods: (v) => ({ dataPct: v }), text: (v) => tr('獲得データ量 +{0}', pct(v)) },
  { id: 'f_boss', role: 'farm', value: 3.0, mods: (v) => ({ bossClearPct: v }), text: (v) => tr('ボスステージのクリアボーナス +{0}', pct(v)) },
  { id: 'f_drop', role: 'farm', value: 0.05, mods: (v) => ({ dropPt: v }), text: (v) => tr('アドオンのドロップ率 +{0}', pct(v).replace('%', 'pt')) },
  { id: 'f_hit', role: 'farm', value: 0.002, mods: (v) => ({ hitDataPct: v }), text: (v) => tr('衝突するたびに、層1枚分のデータの {0} を獲得', pct(v)) },
  { id: 'f_early', role: 'farm', value: 1.5, mods: (v) => ({ earlyDataPct: v }), text: (v) => tr('逆探知ゲージが50%未満の間に手に入れたデータ +{0}', pct(v)) },
  { id: 'f_fail', role: 'farm', value: 1.5, mods: (v) => ({ failDataPct: v }), text: (v) => tr('失敗したとき、そのステージで手に入れたデータ +{0}', pct(v)) },
  { id: 'f_crit', role: 'farm', value: 0.015, mods: (v) => ({ critDataPct: v }), text: (v) => tr('クリティカルのたびに、層1枚分のデータの {0} を獲得', pct(v)) },
  {
    id: 'f_cap', role: 'farm', value: 0.5, mods: (v) => ({ capClearPct: v }),
    text: (v) => tr('クリアした時点でボールが上限に達していれば、クリアボーナス ×{0}', trim2(1 + v)),
  },
  {
    id: 'f_shallow', role: 'farm', value: 0.8, mods: (v) => ({ shallowClearPct: v }),
    text: (v) => tr('最も深く到達した深度より浅いステージでは、クリアボーナス ×{0}', trim2(1 + v)),
    now: (_v, c) => shallowNow(c),
  },
];

export const EXTRA_BY_ID = Object.fromEntries(EXTRAS.map((e) => [e.id, e])) as Record<string, ExtraDef>;

/** 手持ちのアドオン1つ分 */
export interface AddonItem {
  uid: number;
  id: AddonId;
  rarity: Rarity;
  /** 主効果の実際の値 */
  main: number;
  extras: { id: string; v: number }[];
  /** 強化されたアドオン（名前に + が付く）か */
  plus?: boolean;
  /** Blueprint: 装備していた秒数（リロールやアップデートでは元に戻らない） */
  used?: number;
  /** DataMiner+: 続けて装備している秒数（外すと0に戻る） */
  worn?: number;
}

export const BLUEPRINT: AddonId = 'blueprint';

/** 主効果にぶれがあるか（Blueprint の効果時間は決まった値） */
export function hasRoll(id: AddonId): boolean {
  return id !== BLUEPRINT;
}

/** Blueprint の残りの効果時間（秒）。Blueprint でなければ Infinity */
export function blueprintLeft(item: AddonItem): number {
  if (item.id !== BLUEPRINT) return Infinity;
  return Math.max(0, item.main * 60 - (item.used ?? 0));
}

/**
 * 10階層ごとの区切りの番号（0〜9）。深度101以降はループする
 * （101〜110 は 1〜10 と同じ、201〜210 も同じ…）
 */
const BANDS = 10;
const bandOf = (depth: number) => Math.floor((depth - 1) / 10) % BANDS;

export function bandText(def: AddonDef): string {
  // ループ先（101〜110 など）は書かない
  return tr('深度{0}〜{1}', def.band[0], def.band[1]);
}

/** その深度で落ちる3種類 */
export function poolFor(depth: number): AddonDef[] {
  const band = bandOf(depth);
  return ADDONS.filter((a) => bandOf(a.band[0]) === band);
}

/** 並べ替えの順: + のついたもの → レア度の高い順 → 役割（BURST, SIEGE, HARVEST）→ 定義の順（内部番号）→ 入手した順 */
const ROLE_ORDER: Record<Role, number> = { short: 0, long: 1, farm: 2 };
const ADDON_INDEX = Object.fromEntries(ADDONS.map((a, i) => [a.id, i])) as Record<AddonId, number>;
export function compareItems(a: AddonItem, b: AddonItem): number {
  return Number(!!b.plus) - Number(!!a.plus)
    || b.rarity - a.rarity
    || ROLE_ORDER[ADDON_BY_ID[a.id].role] - ROLE_ORDER[ADDON_BY_ID[b.id].role]
    || ADDON_INDEX[a.id] - ADDON_INDEX[b.id]
    || a.uid - b.uid;
}

export function rollRarity(rand: () => number): Rarity {
  const table = perks.betterRarity ? RARITY_DROP_BETTER : RARITY_DROP;
  let r = rand();
  for (let i = 0; i < table.length; i++) {
    if (r < table[i]) return i as Rarity;
    r -= table[i];
  }
  return 0;
}

const roll = (rand: () => number, min = ROLL_MIN) => min + (ROLL_MAX - min) * rand();

/** アドオンを1つ作る。fixedRoll を渡すと、ぶれを決まった値にする（チュートリアル用） */
export function makeItem(
  uid: number, id: AddonId, rarity: Rarity, rand: () => number, fixedRoll?: number, rollMin = ROLL_MIN,
  plus = perks.plusItems,
): AddonItem {
  const def = ADDON_BY_ID[id];
  const r = roll(rand, rollMin);
  const main = valuesOf(id, plus)[rarity] * (hasRoll(id) ? fixedRoll ?? r : 1);
  const extras: AddonItem['extras'] = [];
  // Blueprint には追加効果が付かない
  const count = rarity >= LEGENDARY && id !== BLUEPRINT ? rarity - LEGENDARY + 1 : 0;
  for (let k = 0; k < count; k++) {
    // 同じ役割から 60%、ほかの役割からそれぞれ 20%
    const r = rand();
    const others = (['short', 'long', 'farm'] as Role[]).filter((x) => x !== def.role);
    const role = r < 0.6 ? def.role : r < 0.8 ? others[0] : others[1];
    const pool = EXTRAS.filter((e) => e.role === role && !extras.some((x) => x.id === e.id));
    const e = pool[Math.floor(rand() * pool.length)];
    const scale = (rarity === ZERO_DAY ? 1.5 : 1) * (plus ? PLUS_EXTRA_MULT : 1);
    extras.push({ id: e.id, v: e.value * scale * roll(rand, rollMin) });
  }
  const item: AddonItem = { uid, id, rarity, main, extras };
  if (plus) item.plus = true;
  return item;
}

const def0 = (item: AddonItem) => ADDON_BY_ID[item.id];

/** アドオン1つの効果。copy なら Blueprint でコピーしたもの（代償は重ねない） */
export function itemMods(item: AddonItem, copy = false): Partial<Mods> {
  const m = emptyMods();
  const def = ADDON_BY_ID[item.id];
  const key = mainEffect(item.id, item.plus).key;
  if (key) m[key] += item.main * minerGrowth(item);
  const penalty = item.plus && def.plusPenalty ? def.plusPenalty : def.penalty;
  if (penalty && !copy) addMods(m, penalty);
  for (const x of item.extras) addMods(m, EXTRA_BY_ID[x.id].mods(x.v * perks.extraMult));
  for (const b of bonusValues(item)) addMods(m, b.def.mods(b.v));
  return m;
}

/**
 * 効果の説明（主効果と追加効果）。
 * ctx を渡すと、状況で効き方が変わるもの（Payload、Daemon など）に今の効力を付け足す
 */
export function itemLines(item: AddonItem, ctx?: EffectContext): string[] {
  const line = (d: { text(v: number): string; now?(v: number, c: EffectContext): string }, v: number) =>
    d.text(v) + (ctx && d.now ? tr('［{0}］', d.now(v, ctx)) : '');
  const bonus = bonusValues(item).map((b) => tr(' ・ {0}', b.def.text(b.v))).join('');
  const left = blueprintLeft(item);
  const bp = left === Infinity ? '' : left > 0 ? tr('［残り {0}］', formatLeft(left)) : tr('［効果が切れています］');
  const g = minerGrowth(item);
  const grow = item.id === 'miner' && item.plus
    ? tr('［現在 ×{0}：{1}（続けて {2} 装備）］', trim2(g), def0(item).text(item.main * g), formatLeft(item.worn ?? 0)) : '';
  const main = line(mainEffect(item.id, item.plus), item.main) + bonus + bp + grow;
  return [main, ...item.extras.map((x) => line(EXTRA_BY_ID[x.id], x.v * perks.extraMult))];
}

/**
 * 数値の版。表の値を変えたら上げて、持っているアドオンの値を新しい表に合わせる。
 * 1 → 2: 2026-12-06 の強化（主効果・追加効果を全体的に強く）
 * 2 → 3: 2026-12-06 Payload を「クリアしたミッションの数で威力」に変更
 * 3 → 4: 2026-12-06 Daemon を「所持データで衝突ごとの威力上昇」に変更
 * 4 → 5: 2026-12-07 条件付きのものが無条件のものより弱くならないように調整
 * 5 → 6: 2026-12-07 SQLInjection を「クリティカルのダメージ倍率」に変更
 * 6 → 7: 2026-12-07 Typosquatting を「衝突するたびにデータ」に変更
 * 7 → 8: 2026-12-09 + のアドオンの見直し（Boost+ などを強く、+ だけの2つ目の効果）
 * 8 → 9: 2026-12-09 + のアドオンの見直し（残り16種類を強く、LEGENDARY 以上の + の追加効果 ×3）
 * 9 → 10: 2026-12-09 Rowhammer をやめて Blueprint に置き換え（レア度と + はそのまま）
 * 10 → 11: 2026-12-12 PrivilegeEscalation と PrivilegeEscalation+ の主効果を2倍
 * 11 → 12: 2026-12-12 Replicator と Replicator+ の主効果を約35%下げる（ForkBomb に2つ目の効果。これは表から出すので合わせる必要はない）
 */
export const ADDON_VALUES_VERSION = 12;
/** 版11（2026-12-12 の Replicator の見直し前）の主効果 */
const OLD_V11_MAIN: Partial<Record<AddonId, Five>> = { replicator: [0.12, 0.16, 0.20, 0.26, 0.34] };
const OLD_V11_PLUS: Partial<Record<AddonId, Five>> = { replicator: [0.40, 0.48, 0.58, 0.70, 0.85] };
/** 版11の時点の表 */
const valuesAtV11 = (id: AddonId, plus?: boolean): Five => (plus ? OLD_V11_PLUS[id] : OLD_V11_MAIN[id]) ?? valuesOf(id, plus);
/**
 * 版10（2026-12-12 の見直し前）の主効果。古いセーブのアドオンを新しい表に合わせるのに使う。
 * 版10より前の段階は、まずこの表（版10の時点の値）に合わせてから、最後に版11の段階で今の表へ合わせる
 */
const OLD_V10_MAIN: Partial<Record<AddonId, Five>> = { privesc: [0.25, 0.38, 0.55, 0.80, 1.10] };
const OLD_V10_PLUS: Partial<Record<AddonId, Five>> = { privesc: [1.50, 2.10, 3.00, 4.20, 6.00] };
/** 版10の時点の表 */
const valuesAtV10 = (id: AddonId, plus?: boolean): Five => (plus ? OLD_V10_PLUS[id] : OLD_V10_MAIN[id]) ?? valuesAtV11(id, plus);
const OLD_V6_MAIN: Partial<Record<AddonId, number[]>> = { typosquatting: [5000, 15000, 50000, 150000, 500000] };
const OLD_V6_PLUS: Partial<Record<AddonId, number[]>> = { typosquatting: [1e9, 3e9, 1e10, 3e10, 1e11] };
const OLD_V5_MAIN: Partial<Record<AddonId, number[]>> = { sqli: [0.10, 0.15, 0.20, 0.28, 0.40] };
const OLD_V5_PLUS: Partial<Record<AddonId, number[]>> = { sqli: [0.30, 0.42, 0.60, 0.84, 1.20] };
const OLD_V4_MAIN: Partial<Record<AddonId, number[]>> = {
  sqli: [0.03, 0.045, 0.065, 0.09, 0.13], privesc: [0.1, 0.15, 0.22, 0.32, 0.45],
  cryptojacker: [0.5, 0.8, 1.2, 1.8, 2.5], exfiltration: [1.0, 1.6, 2.4, 3.5, 5.0],
};
const OLD_V4_PLUS: Partial<Record<AddonId, number[]>> = {
  sqli: [0.10, 0.14, 0.20, 0.28, 0.40], privesc: [0.30, 0.45, 0.65, 0.90, 1.30],
  cryptojacker: [2.0, 3.0, 4.5, 6.5, 9.0], exfiltration: [3.0, 4.5, 6.5, 9.0, 13.0],
};
const OLD_V4_EXTRA: Record<string, number> = { f_hit: 0.008, f_early: 1.0 };
const OLD_V2_MAIN: Partial<Record<AddonId, number[]>> = {
  payload: [2.0, 3.2, 4.8, 7.0, 10.0],
};
const OLD_V3_MAIN: Partial<Record<AddonId, number[]>> = {
  daemon: [1.0, 1.6, 2.5, 4.0, 6.0],
};

const OLD_V1_MAIN: Partial<Record<AddonId, number[]>> = {
  boost: [0.10, 0.16, 0.25, 0.40, 0.60], stealth: [0.04, 0.06, 0.09, 0.12, 0.15], miner: [0.10, 0.16, 0.25, 0.40, 0.60],
  overclock: [0.05, 0.08, 0.12, 0.18, 0.25], overflow: [0.10, 0.16, 0.25, 0.40, 0.60], cache: [0.25, 0.40, 0.60, 0.90, 1.30],
  brute: [0.5, 0.8, 1.2, 1.8, 2.5], replicator: [0.10, 0.13, 0.17, 0.22, 0.28], sniffer: [0.02, 0.03, 0.04, 0.06, 0.08],
  exploit: [0.03, 0.05, 0.07, 0.10, 0.14], rootkit: [0.30, 0.50, 0.75, 1.10, 1.60], ransom: [0.01, 0.015, 0.02, 0.03, 0.04],
};
const OLD_V1_EXTRA: Record<string, number> = {
  s_power: 0.25, s_speed: 0.12, s_top: 0.8, s_rush: 1.2, s_swarm: 0.6, s_depth: 0.02,
  l_trace: 0.08, l_hit: 0.25, l_boss: 0.5, l_heal: 0.02, l_last: 1.0, l_heavy: 0.5,
  f_data: 0.25, f_boss: 1.5, f_drop: 0.03, f_hit: 0.005, f_early: 0.6, f_fail: 1.0,
};

/** 版7の時点の表（版8で変えた + の値は、変える前のもの） */
const valuesAtV7 = (id: AddonId, plus?: boolean): Five => (plus ? OLD_V7_PLUS[id] ?? OLD_V8_PLUS[id] ?? valuesAtV10(id, true) : valuesAtV10(id, false));

/** 古い表で作られたアドオンの値を、ぶれ（85%〜115%）を保ったまま新しい表に合わせる */
export function migrateItems(items: AddonItem[], fromVersion: number): void {
  for (const it of items) {
    // 版10: Rowhammer は、同じレア度・ぶれの Blueprint にする（追加効果は付かない）
    if ((it.id as string) === 'rowhammer') {
      it.id = BLUEPRINT;
      it.main = valuesOf(BLUEPRINT, it.plus)[it.rarity];
      it.extras = [];
      continue;
    }
    if (fromVersion < 2) {
      const old = OLD_V1_MAIN[it.id];
      if (old) it.main *= valuesAtV10(it.id)[it.rarity] / old[it.rarity];
      for (const x of it.extras) if (OLD_V1_EXTRA[x.id]) x.v *= EXTRA_BY_ID[x.id].value / OLD_V1_EXTRA[x.id];
    }
    if (fromVersion < 3) {
      const old = OLD_V2_MAIN[it.id];
      if (old) it.main *= valuesAtV10(it.id)[it.rarity] / old[it.rarity];
    }
    if (fromVersion < 4) {
      const old = OLD_V3_MAIN[it.id];
      if (old) it.main *= valuesAtV10(it.id)[it.rarity] / old[it.rarity];
    }
    if (fromVersion < 5) {
      const old = (it.plus ? OLD_V4_PLUS : OLD_V4_MAIN)[it.id];
      // 版5の表（そのあと変わったものは版5の時点の値）に合わせる
      const v5 = (it.plus ? OLD_V5_PLUS : OLD_V5_MAIN)[it.id] ?? valuesAtV7(it.id, it.plus);
      if (old) it.main *= v5[it.rarity] / old[it.rarity];
      // 版1からのものは、上で新しい表に合わせ済み
      if (fromVersion >= 2) for (const x of it.extras) if (OLD_V4_EXTRA[x.id]) x.v *= EXTRA_BY_ID[x.id].value / OLD_V4_EXTRA[x.id];
    }
    // 版5より前のものは、上で版5の表に合わせてから、さらに版6へ
    if (fromVersion < 6) {
      const old = (it.plus ? OLD_V5_PLUS : OLD_V5_MAIN)[it.id];
      if (old) it.main *= valuesAtV7(it.id, it.plus)[it.rarity] / old[it.rarity];
    }
    if (fromVersion < 7) {
      const old = (it.plus ? OLD_V6_PLUS : OLD_V6_MAIN)[it.id];
      if (old) it.main *= valuesAtV7(it.id, it.plus)[it.rarity] / old[it.rarity];
    }
    if (fromVersion < 8 && it.plus) {
      const old = OLD_V7_PLUS[it.id];
      if (old) it.main *= valuesAtV10(it.id, true)[it.rarity] / old[it.rarity];
    }
    if (fromVersion < 9 && it.plus) {
      const old = OLD_V8_PLUS[it.id];
      if (old) it.main *= valuesAtV10(it.id, true)[it.rarity] / old[it.rarity];
      for (const x of it.extras) x.v *= PLUS_EXTRA_MULT;
    }
    // 版11: PrivilegeEscalation（+ も）を2倍。ぶれ（85%〜115%）はそのまま
    if (fromVersion < 11) {
      const old = (it.plus ? OLD_V10_PLUS : OLD_V10_MAIN)[it.id];
      if (old) it.main *= valuesAtV11(it.id, it.plus)[it.rarity] / old[it.rarity];
    }
    // 版12: Replicator（+ も）を下げる。ぶれ（85%〜115%）はそのまま
    if (fromVersion < 12) {
      const old = (it.plus ? OLD_V11_PLUS : OLD_V11_MAIN)[it.id];
      if (old) it.main *= valuesOf(it.id, it.plus)[it.rarity] / old[it.rarity];
    }
  }
}
