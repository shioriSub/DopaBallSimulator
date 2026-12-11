/**
 * ミッション。ギミックのある特別なステージで、レベルは5段階。
 * 報酬は一度だけ（初回報酬）。ミッションごとに系統をそろえ、
 * レベル3は強化の式が変わる大きな報酬、レベル5はアドオン（同じものを持っていないときだけ）。
 * 達成状況と永続の報酬はプレステージでリセットする（プレステージは今後追加）。
 */
import { ADDON_BY_ID, BASE_PERKS, perks, type AddonId } from './addons';
import { addMods, emptyMods, type Mods } from './mods';
import type { SaveData } from './save';
import { BASE_FORMULA, formula } from './upgrades';
import { tr } from './i18n';

export type MissionId = 'packet' | 'repair' | 'rate' | 'bandwidth' | 'encryption' | 'timebomb' | 'lockdown';

/** ミッションのギミック（レベルごとの値） */
export interface Gimmick {
  /** 1秒あたりに消えるボールの数 */
  ballLossPerSec?: number;
  /** 今の層の耐久値が1秒ごとに回復する割合（最大値に対して） */
  regenPct?: number;
  /** 衝突ごとの威力上昇をこの値に固定する */
  fixedHitGain?: number;
  /** ボールの上限をこの数に下げる */
  ballCap?: number;
  /** クリティカル以外のダメージをこの割合だけ減らす */
  nonCritCut?: number;
  /** 逆探知されるまでの秒数 */
  traceSeconds?: number;
  /** 1枚ごとの耐久値の上がり幅の倍率 */
  layerStepMult?: number;
}

/** ミッションのステージの設定（StageSim に渡す） */
export interface MissionStage {
  /** 耐久値とデータの基準にする深度 */
  hpDepth: number;
  layers: number;
  gimmick: Gimmick;
}

export type Unlock = 'reroll' | 'mergeSub';
type FormulaKey = keyof typeof formula;

export interface Reward {
  text: string;
  mods?: Partial<Mods>;
  unlock?: Unlock;
  /** 強化の式の変更 */
  formula?: Partial<Record<FormulaKey, number>>;
  /** アドオンまわりの変更 */
  perk?: Partial<typeof perks>;
  /** ZERO-DAY で手に入るアドオン */
  addon?: AddonId;
}

export interface MissionDef {
  id: MissionId;
  name: string;
  /** 日本語の呼び名 */
  sub: string;
  /** ギミックの説明 */
  desc: string;
  /** 向いているビルド */
  hint: string;
  /** 報酬の系統 */
  theme: string;
  icon: string;
  /** レベル1〜5の固さ（この深度の層と同じ耐久値） */
  hpDepths: number[];
  /** 解放される最も深く到達した深度（0 ならミッションのタブと同時） */
  unlockDepth: number;
  /** 解放条件の説明 */
  unlockText?: string;
  gimmicks: [Gimmick, Gimmick, Gimmick, Gimmick, Gimmick];
  gimmickText(g: Gimmick): string;
  rewards: [Reward, Reward, Reward, Reward, Reward];
}

export const DIFFICULTIES = 5;
/** レベル1〜5の固さ（この深度の層と同じ耐久値。逆探知までの時間はボスでも通常と同じ） */
export const MISSION_HP_DEPTH = [38, 44, 50, 57, 65];
/** 深度60クリアで解放される2種類の固さ */
const MISSION_HP_DEPTH_2 = [58, 64, 70, 77, 85];
/** 深度80クリアで解放される2種類の固さ */
const MISSION_HP_DEPTH_3 = [78, 84, 90, 97, 105];
/** レベル1の層の数。レベルが1上がるごとに MISSION_LAYERS_STEP 枚増える（ゲーム内には書かない） */
export const MISSION_LAYERS = 10;
const MISSION_LAYERS_STEP = 2;

const zeroDay = (id: AddonId): Reward => ({
  text: tr('{0}（ZERO-DAY）※同じものを持っていないときだけ', ADDON_BY_ID[id].name), addon: id,
});

export const MISSIONS: MissionDef[] = [
  {
    id: 'packet', name: 'PACKET LOSS', sub: tr('パケットロス'),
    desc: tr('一定時間ごとにボールが1個ずつ消えていく。0個になると失敗'),
    hint: tr('ボールを増やす（ForkBomb、Replicator、初期ボール数）'),
    theme: tr('ボール増殖系'), hpDepths: MISSION_HP_DEPTH, unlockDepth: 0,
    icon: '<path d="M3 12h4M10 12h3M17 12h4"/><circle cx="8.5" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><path d="M5 6l14 12"/>',
    gimmicks: [{ ballLossPerSec: 1 }, { ballLossPerSec: 2 }, { ballLossPerSec: 4 }, { ballLossPerSec: 8 }, { ballLossPerSec: 15 }],
    gimmickText: (g) => tr('1秒に {0} 個消える', g.ballLossPerSec ?? 0),
    rewards: [
      { text: tr('永続: 増殖数 +3 ／ フラグメントでのリロールを解放'), mods: { splitAdd: 3 }, unlock: 'reroll' },
      { text: tr('永続: 初期ボール数 +100%'), mods: { startBallsPct: 1 } },
      { text: tr('強化「増殖数」の式が変わる: 1レベルごとに +1 個 → +2 個'), formula: { splitStep: 2 } },
      { text: tr('永続: 増殖のとき、今のボール数の 10% を追加'), mods: { replicatorPct: 0.1 } },
      zeroDay('forkbomb'),
    ],
  },
  {
    id: 'repair', name: 'SELF-REPAIR', sub: tr('自己修復'),
    desc: tr('今攻撃している層の耐久値が、1秒ごとに回復する'),
    hint: tr('短い時間に大きなダメージ（Overload、Boost.sh、Exploit、Heartbleed）'),
    theme: tr('火力系'), hpDepths: MISSION_HP_DEPTH, unlockDepth: 0,
    icon: '<path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z"/><path d="M12 9v6M9 12h6"/>',
    gimmicks: [{ regenPct: 0.05 }, { regenPct: 0.1 }, { regenPct: 0.2 }, { regenPct: 0.35 }, { regenPct: 0.5 }],
    gimmickText: (g) => tr('1秒ごとに最大耐久値の {0}% 回復', Math.round((g.regenPct ?? 0) * 100)),
    rewards: [
      { text: tr('永続: ボール威力 +50% ／ 合成の不足分をフラグメントで補う機能を解放'), mods: { powerPct: 0.5 }, unlock: 'mergeSub' },
      { text: tr('永続: クリティカル率 +5%'), mods: { critChance: 0.05 } },
      { text: tr('強化「ボール威力」の式が変わる: 節目（Lv.25 ごと）の倍率が ×2 → ×2.5'), formula: { powerMilestone: 2.5 } },
      { text: tr('永続: クリティカルのダメージ倍率 +1倍'), mods: { critMultAdd: 1 } },
      zeroDay('overload'),
    ],
  },
  {
    id: 'rate', name: 'RATE LIMIT', sub: tr('レート制限'),
    desc: tr('衝突ごとの威力上昇が決まった値に固定される（強化やアドオンの効果は無視）'),
    hint: tr('衝突による威力上昇に頼らない（元の威力、クリティカル、ボール数）'),
    theme: tr('衝突ごとの威力上昇の系統'), hpDepths: MISSION_HP_DEPTH, unlockDepth: 0,
    icon: '<circle cx="12" cy="13" r="8"/><path d="M12 13l4-4M9 2h6"/>',
    gimmicks: [{ fixedHitGain: 1 }, { fixedHitGain: 0.5 }, { fixedHitGain: 0.25 }, { fixedHitGain: 0.1 }, { fixedHitGain: 0 }],
    gimmickText: (g) => tr('衝突ごとの威力上昇が {0} に固定', g.fixedHitGain ?? 0),
    rewards: [
      { text: tr('永続: 衝突ごとの威力上昇 +25%'), mods: { hitGainPct: 0.25 } },
      { text: tr('永続: ステージ開始時、ボールの威力が「衝突ごとの威力上昇」の100回分 上がった状態から始まる'), mods: { startSharedHits: 100 } },
      { text: tr('強化「衝突ごとの威力上昇」の式が変わる: 1レベルごとに +0.05 → +0.1'), formula: { hitGainStep: 0.1 } },
      { text: tr('永続: 衝突ごとの威力上昇 +50%'), mods: { hitGainPct: 0.5 } },
      zeroDay('overflow'),
    ],
  },
  {
    id: 'bandwidth', name: 'BANDWIDTH CAP', sub: tr('帯域制限'),
    desc: tr('ボールの上限が下がる（超えた分は過剰複製として威力になる）'),
    hint: tr('1個ずつのボールを強くする（Boost.sh、Overload、PrivilegeEscalation）、クリティカル'),
    theme: tr('過剰複製・上限まわり'), hpDepths: MISSION_HP_DEPTH_2, unlockDepth: 61, unlockText: tr('深度60をクリアすると解放'),
    icon: '<path d="M3 12h18M3 12l4-4M3 12l4 4"/><path d="M14 6v12M18 8v8"/>',
    gimmicks: [{ ballCap: 200 }, { ballCap: 120 }, { ballCap: 70 }, { ballCap: 40 }, { ballCap: 20 }],
    gimmickText: (g) => tr('ボールの上限が {0} 個', g.ballCap ?? 0),
    rewards: [
      { text: tr('永続: 過剰複製の倍率 +10%'), mods: { overflowPct: 0.1 } },
      { text: tr('永続: ボールが上限に達している間、ボール威力 +50%'), mods: { capPowerPct: 0.5 } },
      { text: tr('強化「初期ボール数」の式が変わる: 1レベルごとに +1 個 → +3 個'), formula: { startStep: 3 } },
      { text: tr('永続: 過剰複製の倍率 +25%'), mods: { overflowPct: 0.25 } },
      { text: tr('永続: 過剰複製の倍率 +50%'), mods: { overflowPct: 0.5 } },
    ],
  },
  {
    id: 'encryption', name: 'ENCRYPTION', sub: tr('暗号化'),
    desc: tr('クリティカル以外のダメージが減る'),
    hint: tr('クリティカル率と倍率（Exploit、Heartbleed、ChainReaction）'),
    theme: tr('クリティカル系'), hpDepths: MISSION_HP_DEPTH_2, unlockDepth: 61, unlockText: tr('深度60をクリアすると解放'),
    icon: '<rect x="4" y="10" width="16" height="11"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M9 15h6M9 18h3"/>',
    gimmicks: [{ nonCritCut: 0.5 }, { nonCritCut: 0.7 }, { nonCritCut: 0.85 }, { nonCritCut: 0.95 }, { nonCritCut: 1 }],
    gimmickText: (g) => tr('クリティカル以外のダメージ -{0}%', Math.round((g.nonCritCut ?? 0) * 100)),
    rewards: [
      { text: tr('永続: クリティカル率 +5%'), mods: { critChance: 0.05 } },
      { text: tr('永続: クリティカルのダメージ倍率 +0.5倍'), mods: { critMultAdd: 0.5 } },
      { text: tr('強化「ボール速度」の最大レベルが +5（Lv.21 → Lv.26）'), formula: { speedMaxBonus: 5 } },
      { text: tr('永続: 耐久値が半分を切った層へのクリティカル率 +10%'), mods: { halfHpCrit: 0.1 } },
      { text: tr('永続: ダブルクリティカル率 +5%（クリティカルのとき、さらにダメージ倍率をもう一度かける）'), mods: { doubleCrit: 0.05 } },
    ],
  },
  {
    id: 'timebomb', name: 'TIME BOMB', sub: tr('時限爆弾'),
    desc: tr('逆探知されるまでの時間が短い'),
    hint: tr('短い時間に大きなダメージ（Payload、Overload、DDoS、SQLInjection）'),
    theme: tr('速攻'), hpDepths: MISSION_HP_DEPTH_3, unlockDepth: 81, unlockText: tr('深度80をクリアすると解放'),
    icon: '<circle cx="11" cy="14" r="7"/><path d="M15 9l3-3M17 4l3 3"/><path d="M11 11v3"/>',
    gimmicks: [{ traceSeconds: 20 }, { traceSeconds: 15 }, { traceSeconds: 12 }, { traceSeconds: 9 }, { traceSeconds: 7 }],
    gimmickText: (g) => tr('逆探知されるまで {0} 秒', g.traceSeconds ?? 0),
    rewards: [
      { text: tr('永続: 逆探知ゲージが30%未満の間、ボール威力 +50%'), mods: { lowTracePowerPct: 0.5 } },
      { text: tr('永続: ステージ開始から10秒間、ボール威力 +100%'), mods: { startPowerPct: 1 } },
      { text: tr('過剰複製のボールにも、衝突ごとの威力上昇がかかる（上限を超えた分のボールも当たったものとして、威力が上がる）'), mods: { overflowHitGain: 1 } },
      { text: tr('永続: ボール速度 +10%'), mods: { speedPct: 0.1 } },
      { text: tr('永続: 層を壊したときに余ったダメージを、次の層に持ち越す'), mods: { overkill: 1 } },
    ],
  },
  {
    id: 'lockdown', name: 'LOCKDOWN', sub: tr('ロックダウン'),
    desc: tr('下の層ほど一気に固くなる'),
    hint: tr('ステージの後半で強くなるもの（SQLInjection、Daemon、PrivilegeEscalation）'),
    theme: tr('アドオンまわり'), hpDepths: MISSION_HP_DEPTH_3, unlockDepth: 81, unlockText: tr('深度80をクリアすると解放'),
    icon: '<rect x="4" y="3" width="16" height="4"/><rect x="4" y="9" width="16" height="5"/><rect x="4" y="16" width="16" height="6"/>',
    gimmicks: [{ layerStepMult: 2 }, { layerStepMult: 3 }, { layerStepMult: 4 }, { layerStepMult: 6 }, { layerStepMult: 8 }],
    gimmickText: (g) => tr('1枚ごとの耐久値の上がり幅 ×{0}', g.layerStepMult ?? 0),
    rewards: [
      { text: tr('永続: アドオンのドロップ率 +5pt'), mods: { dropPt: 0.05 } },
      { text: tr('永続: アドオンを合成したときの数値のぶれが 85%〜115% → 95%〜115% になる'), perk: { mergeRollMin: 0.95 } },
      { text: tr('永続: アドオンを分解したときに手に入るフラグメントが2倍'), perk: { fragMult: 2 } },
      { text: tr('永続: 落ちるアドオンのレア度が上がりやすくなる（COMMON 70% → 50%、RARE 23% → 35%、EPIC 6% → 12%、LEGENDARY 1% → 3%）'), perk: { betterRarity: true } },
      // 強化されたアドオン（名前に「+」が付く。perks.plusItems）は、あとで別の報酬に使う
      { text: tr('永続: ボール威力が 1.05 乗になる（すべての倍率をかけたあとの威力に指数をかける）'), mods: { powerExpAdd: 0.05 } },
    ],
  },
];

export const MISSION_BY_ID = Object.fromEntries(MISSIONS.map((m) => [m.id, m])) as Record<MissionId, MissionDef>;

export interface MissionState {
  /** それぞれのミッションでクリアした最も高いレベル（0 = 未クリア） */
  cleared: Record<MissionId, number>;
  /** 挑戦中のミッション */
  active: { id: MissionId; diff: number } | null;
}

export function newMissionState(): MissionState {
  return { cleared: { packet: 0, repair: 0, rate: 0, bandwidth: 0, encryption: 0, timebomb: 0, lockdown: 0 }, active: null };
}

/** そのミッションが解放されているか */
export function missionOpen(save: SaveData, id: MissionId): boolean {
  return save.maxDepth >= MISSION_BY_ID[id].unlockDepth;
}

/** 挑戦できるレベルか（解放されていて、1つ下をクリアしていれば挑める。diff は 1〜5） */
export function canChallenge(save: SaveData, id: MissionId, diff: number): boolean {
  return missionOpen(save, id) && diff >= 1 && diff <= DIFFICULTIES && save.missions.cleared[id] >= diff - 1;
}

export function missionStage(id: MissionId, diff: number): MissionStage {
  return { hpDepth: MISSION_BY_ID[id].hpDepths[diff - 1], layers: MISSION_LAYERS + MISSION_LAYERS_STEP * (diff - 1), gimmick: MISSION_BY_ID[id].gimmicks[diff - 1] };
}

/** 手に入れた報酬（クリアしたレベルまでのもの） */
function earned(st: MissionState): Reward[] {
  return MISSIONS.flatMap((m) => m.rewards.slice(0, st.cleared[m.id]));
}

/** ミッションの報酬による永続効果の合計 */
export function missionMods(st: MissionState): Mods {
  const m = emptyMods();
  for (const r of earned(st)) if (r.mods) addMods(m, r.mods);
  return m;
}

export function hasUnlock(st: MissionState, u: Unlock): boolean {
  return earned(st).some((r) => r.unlock === u);
}

/** 強化の式を、ミッションの達成状況に合わせる */
/** クリアしたミッションのレベルの合計（全種類 × レベル1〜5） */
export function clearedLevels(st: MissionState): number {
  return Object.values(st.cleared).reduce((a, b) => a + b, 0);
}

export function syncFormula(st: MissionState): void {
  Object.assign(formula, BASE_FORMULA);
  Object.assign(perks, BASE_PERKS);
  for (const r of earned(st)) {
    if (r.formula) Object.assign(formula, r.formula);
    if (r.perk) Object.assign(perks, r.perk);
  }
}

/**
 * ミッションをクリアしたときの記録。初めてクリアしたレベルなら、その報酬を返す
 * （アドオンを渡すのは呼び出し側）。
 */
export function recordClear(save: SaveData, id: MissionId, diff: number): Reward | null {
  const st = save.missions;
  if (st.cleared[id] >= diff) return null;
  st.cleared[id] = diff;
  syncFormula(st);
  return MISSION_BY_ID[id].rewards[diff - 1];
}
