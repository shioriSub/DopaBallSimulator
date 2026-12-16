/**
 * プレステージ（転生）。
 * - 深度101に到達すると、キーと引き換えに最初からやり直せる
 * - キーで 4×4 のマスの強化を買う（左上から、買ったマスの上下左右へ広がる）
 * - プレステージミッション: 弱体化を受けたまま深度100のクリアを目指す（報酬は機能の解放）
 */
import { ACHIEVEMENTS } from './achievements';
import { compareItems, fragmentsFor, perks, type AddonItem } from './addons';
import { log10, ZERO } from './big';
import { grantZeroDay } from './inventory';
import { MISSIONS, newMissionState, recordClear, syncFormula, type MissionId } from './missions';
import { addMods, emptyMods, type Mods } from './mods';
import { BASE_PFX, pfx } from './pfx';
import type { SaveData } from './save';
import {
  ACH, automatonLevels, automatonPMissions, effPrestigeCount, STARVATION_HP_DEPTH, HONEYPOT_HP_DEPTH, HONEYPOT_TRACE_PER_HIT, QUARANTINE_HP_DEPTH, ENTROPY_EXP, hasAch, hasPrompt,
  singMods, singMults,
} from './singularity';
import { emptyLevels, UPGRADES, type Levels } from './upgrades';
import { tr } from './i18n';
import { COSMIC_ENABLED } from './features';

/** プレステージできる深度（この深度に到達していればよい） */
export const PRESTIGE_DEPTH = 101;

// ---------- 4×4 の強化 ----------

export type NodeId =
  | 'n11' | 'n12' | 'n13' | 'n14'
  | 'n21' | 'n22' | 'n23' | 'n24'
  | 'n31' | 'n32' | 'n33' | 'n34'
  | 'n41' | 'n42' | 'n43' | 'n44';

export interface NodeDef {
  id: NodeId;
  /** 0 始まりの行と列 */
  row: number;
  col: number;
  name: string;
  /** 効果の説明（lv は今のレベル、a は ATTENTION の倍率。くり返しのものだけ使う） */
  desc(lv: number, a?: number): string;
  /** 今の効果（説明のうしろに付ける。状況で変わるものだけ） */
  now?(save: SaveData): string;
}

/** 左上からの距離（行 + 列）ごとのコスト */
const COST_BY_DIST = [1, 6, 15, 40, 100, 250, 600];
/** 一番下の行は、1レベルごとにコストがこの倍率で上がる */
const REPEAT_COST_GROWTH = 2;

export const NODES: NodeDef[] = [
  { id: 'n11', row: 0, col: 0, name: tr('増殖する経験'), desc: () => tr('プレステージ1回ごとに、ボール威力 +100%（掛け算で別にかける）'), now: (s) => nowMult(prestigeCountMult(s)) },
  { id: 'n12', row: 0, col: 1, name: tr('置き土産'), desc: () => tr('装備中のアドオンがプレステージで消えない') },
  { id: 'n13', row: 0, col: 2, name: tr('太い回線'), desc: () => tr('プレステージ1回ごとに、獲得データ量 +100%（掛け算で別にかける）'), now: (s) => nowMult(prestigeCountMult(s)) },
  { id: 'n14', row: 0, col: 3, name: tr('先行投資'), desc: () => tr('データで買う強化の値段が10分の1') },
  { id: 'n21', row: 1, col: 0, name: tr('初動加速'), desc: () => tr('初期ボール数 ×3') },
  { id: 'n22', row: 1, col: 1, name: tr('目利き'), desc: () => tr('アドオンのドロップ率 +10pt') },
  { id: 'n23', row: 1, col: 2, name: tr('資産運用'), desc: () => tr('所持データの桁数1つごとに、獲得データ量 +20%'), now: (s) => tr('今 +{0}%', fmtMult(assetPct(s) * 100)) },
  { id: 'n24', row: 1, col: 3, name: tr('予備のフラグメント'), desc: () => tr('フラグメントがプレステージで消えない') },
  { id: 'n31', row: 2, col: 0, name: tr('熟練'), desc: () => tr('データで買う強化のレベルの合計1つごとに、ボール威力 +1%（掛け算で別にかける）'), now: (s) => nowMult(masteryMult(s)) },
  { id: 'n32', row: 2, col: 1, name: tr('経験の蓄積'), desc: () => tr('この周回で壊したファイアウォール100枚ごとに、衝突ごとの威力上昇 +10%'), now: (s) => nowMult(layersMult(s)) },
  { id: 'n33', row: 2, col: 2, name: tr('合鍵'), desc: () => tr('もらえるキー ×2') },
  { id: 'n34', row: 2, col: 3, name: tr('飽和攻撃'), desc: () => tr('過剰複製の倍率 +100%') },
  { id: 'n41', row: 3, col: 0, name: tr('侵入経験'), desc: (lv, a = 1) => tr('ボール威力 ×{0}（今 ×{1}）', 2 * a, fmtMult((2 * a) ** lv)) },
  { id: 'n42', row: 3, col: 1, name: tr('多重攻撃'), desc: (lv, a = 1) => tr('増殖数 +{0}%（今 +{1}%）', 50 * a, 50 * a * lv) },
  { id: 'n43', row: 3, col: 2, name: tr('鍵の複製'), desc: (lv, a = 1) => tr('もらえるキー +{0}%（今 +{1}%）', 50 * a, 50 * a * lv) },
  { id: 'n44', row: 3, col: 3, name: tr('共振'), desc: (lv, a = 1) => tr('衝突ごとの威力上昇 ×{0}（今 ×{1}）', 2 * a, fmtMult((2 * a) ** lv)) },
];
const fmtMult = (v: number) => (v >= 1e6 ? v.toExponential(2).replace('e+', 'e') : String(Math.round(v * 100) / 100));
const nowMult = (v: number) => tr('今 ×{0}', fmtMult(v));

/** ATTENTION（プロンプト）で、4行目の効果が1.5倍 */
export function attentionMult(save: SaveData): number {
  return hasPrompt(save, 'attention') ? 1.5 : 1;
}

export const NODE_BY_ID = Object.fromEntries(NODES.map((n) => [n.id, n])) as Record<NodeId, NodeDef>;

/** 一番下の行（くり返し強化できる行） */
export const isRepeatRow = (n: NodeDef) => n.row === 3;

export function nodeLevel(save: SaveData, id: NodeId): number {
  return save.prestige.nodes[id] ?? 0;
}

/** 次のレベルのコスト */
export function nodeCost(save: SaveData, id: NodeId): number {
  const n = NODE_BY_ID[id];
  const base = COST_BY_DIST[n.row + n.col];
  return isRepeatRow(n) ? base * REPEAT_COST_GROWTH ** nodeLevel(save, id) : base;
}

/** 上下左右のどれかを買っていれば（左上は最初から）買えるマスになる */
export function nodeOpen(save: SaveData, id: NodeId): boolean {
  const n = NODE_BY_ID[id];
  if (n.row === 0 && n.col === 0) return true;
  return NODES.some((m) => Math.abs(m.row - n.row) + Math.abs(m.col - n.col) === 1 && nodeLevel(save, m.id) > 0);
}

/** これ以上レベルを上げられないか（4行目は REPLAY の報酬までは1回だけ） */
export function nodeMaxed(save: SaveData, id: NodeId): boolean {
  const lv = nodeLevel(save, id);
  if (lv === 0) return false;
  return !isRepeatRow(NODE_BY_ID[id]) || !pmCleared(save, 'clean');
}

/** 買えないときは理由を返す */
export function buyNode(save: SaveData, id: NodeId): string | null {
  if (!nodeOpen(save, id)) return tr('隣のマスを先に買う必要があります');
  if (nodeMaxed(save, id)) return tr('これ以上強化できません');
  const cost = nodeCost(save, id);
  if (save.prestige.keys < cost) return tr('キーが足りません（{0} 必要）', cost);
  save.prestige.keys -= cost;
  save.prestige.nodes[id] = nodeLevel(save, id) + 1;
  // WARM START の条件（自動購入も数える）
  if (save.sing.mission) save.stats.smNodes++;
  syncPrestige(save);
  return null;
}

/**
 * SKILL SCRIPT: 買えるプレステージスキルを自動で買う。
 * コストの安いものから。同じコストなら左の列から、同じ列なら上の行から。買った数を返す
 */
export function autoBuyNodes(save: SaveData): number {
  if (!hasAch(save, ACH.skillScript) || !save.sing.skillAuto) return 0;
  let bought = 0;
  for (let guard = 0; guard < 1000; guard++) {
    const next = NODES
      .filter((n) => nodeOpen(save, n.id) && !nodeMaxed(save, n.id) && nodeCost(save, n.id) <= save.prestige.keys)
      .sort((a, b) => nodeCost(save, a.id) - nodeCost(save, b.id) || a.col - b.col || a.row - b.row)[0];
    if (!next || buyNode(save, next.id) !== null) break;
    bought++;
  }
  return bought;
}

/** 買ったマスの数（実績 GRID LOCK） */
export function nodesBought(save: SaveData): number {
  return NODES.filter((n) => nodeLevel(save, n.id) > 0).length;
}

// ---------- 効果 ----------

/** 能力値に掛け算でかかるもの（強化・アドオンの % とは別。シンギュラリティの分も含む） */
export interface PrestigeMults {
  power: number;
  data: number;
  hitGain: number;
  startBalls: number;
  /** 圧縮の段階（0 = オフ。1段階ごとに初期ボール数・増殖数が10分の1） */
  compress: number;
  /** 初期ボール数・増殖数の倍率（PARALLELIZE） */
  balls: number;
  /** FINE-TUNE: 1 より大きいと、強化「衝突ごとの威力上昇」の値 v を v × max(この値, v) にする */
  hitGainBase: number;
  /** クリティカルのダメージ倍率にかける倍率（CHAIN OF THOUGHT） */
  critMult: number;
  /** 逆探知ゲージのたまる速さの倍率 */
  trace: number;
  /** 初期ボール数に足す個数 */
  startBallsAdd: number;
  /** 増殖数の倍率（多重攻撃） */
  split: number;
}
export const NO_PRESTIGE: PrestigeMults = {
  power: 1, data: 1, hitGain: 1, startBalls: 1, compress: 0, balls: 1, hitGainBase: 1, critMult: 1, trace: 1, startBallsAdd: 0, split: 1,
};

/** 圧縮機能の倍率（1段階ごと。sim からも使うので config に置く） */
export { COMPRESS_BALLS, COMPRESS_POWER, COMPRESS_HIT_GAIN } from './config';
import { COMPRESS_HIT_GAIN, COMPRESS_POWER } from './config';
/** 圧縮の段階の上限（SECOND SINGULARITY で選べるようになる） */
export const COMPRESS_MAX_LEVEL = 3;

/** 今かかっている圧縮の段階（0 = オフ） */
export function compressLevel(save: SaveData): number {
  const p = save.prestige;
  if (!p.compress || !pmCleared(save, 'narrow')) return 0;
  return hasAch(save, ACH.secondSingularity) ? Math.max(1, Math.min(COMPRESS_MAX_LEVEL, p.compressLevel)) : 1;
}

const has = (save: SaveData, id: NodeId) => nodeLevel(save, id) > 0;
const lvOf = (save: SaveData, id: NodeId) => nodeLevel(save, id);

export function totalUpgradeLevels(levels: Levels): number {
  return UPGRADES.reduce((a, u) => a + levels[u.id], 0);
}

/** 増殖する経験・太い回線: 1 + プレステージ回数（SIMULATION の分を含む） */
export const prestigeCountMult = (save: SaveData) => 1 + effPrestigeCount(save);
/** 熟練: 1 + データで買う強化のレベルの合計 ÷ 100 */
export const masteryMult = (save: SaveData) => 1 + totalUpgradeLevels(save.levels) / 100;
/** 経験の蓄積: 1 + この周回で壊したファイアウォール100枚ごとに 0.1 */
export const layersMult = (save: SaveData) => 1 + Math.floor(save.prestige.runLayers / 100) * 0.1;
/** 資産運用: 所持データの桁数 × 20%（足し算で効く） */
export const assetPct = (save: SaveData) => 0.2 * Math.floor(Math.max(0, log10(save.data)));

export function prestigeMults(save: SaveData): PrestigeMults {
  const compress = compressLevel(save);
  const att = attentionMult(save);
  let power = has(save, 'n11') ? prestigeCountMult(save) : 1;
  if (has(save, 'n31')) power *= masteryMult(save);
  power *= (2 * att) ** lvOf(save, 'n41');
  let data = has(save, 'n13') ? prestigeCountMult(save) : 1;
  let hitGain = has(save, 'n32') ? layersMult(save) : 1;
  hitGain *= (2 * att) ** lvOf(save, 'n44');
  if (compress > 0) {
    power *= COMPRESS_POWER ** compress;
    hitGain *= COMPRESS_HIT_GAIN ** compress;
  }
  const sm = singMults(save);
  power *= sm.power;
  data *= sm.data;
  hitGain *= sm.hitGain;
  return {
    power, data, hitGain, startBalls: has(save, 'n21') ? 3 : 1, compress,
    balls: sm.balls, hitGainBase: sm.hitGainBase, critMult: sm.critMult, trace: sm.trace, startBallsAdd: sm.startBallsAdd,
    // 多重攻撃: 1レベルごとに増殖数 +50%（足し合わせ）
    split: 1 + 0.5 * att * lvOf(save, 'n42'),
  };
}

/** 足し算で効くもの（ほかの % と同じ扱い） */
export function prestigeMods(save: SaveData): Mods {
  const m = emptyMods();
  if (has(save, 'n22')) m.dropPt += 0.1;
  if (has(save, 'n23')) m.dataPct += assetPct(save);
  if (has(save, 'n34')) m.overflowPct += 1;
  return addMods(m, singMods(save));
}

// ---------- キー ----------

/** 今プレステージするともらえるキー（深度101に届いていなければ 0） */
export function keyGain(save: SaveData): number {
  if (save.maxDepth < PRESTIGE_DEPTH) return 0;
  // 深度501からはソフトキャップ: 深度500を超えた分の伸びが KEY_SOFTCAP_EXP 乗になる（深度1つごとに ×1.05 → 約 ×1.005）
  const depth = save.maxDepth > KEY_SOFTCAP_DEPTH ? KEY_SOFTCAP_DEPTH + (save.maxDepth - KEY_SOFTCAP_DEPTH) * KEY_SOFTCAP_EXP : save.maxDepth;
  const base = 10 * Math.pow(1.05, depth - PRESTIGE_DEPTH);
  // 実績9行目の「もらえるキー +5%」と、鍵の複製の +50% は足し合わせる
  const keyPct = ACHIEVEMENTS.filter((a) => save.achievements.includes(a.id)).reduce((s, a) => s + (a.reward.keyPct ?? 0), 0);
  const pct = 1 + keyPct + 0.5 * attentionMult(save) * lvOf(save, 'n43');
  const keys = base * pct * (has(save, 'n33') ? 2 : 1);
  // DISTILL（プロンプト）: ほかの倍率をかけたあとのキーを 1.5 乗
  return Math.floor(hasPrompt(save, 'distill') ? Math.pow(keys, DISTILL_EXP) : keys);
}

/** もらえるキーのソフトキャップ: この深度を超えた分は、伸びが KEY_SOFTCAP_EXP 乗になる */
export const KEY_SOFTCAP_DEPTH = 500;
export const KEY_SOFTCAP_EXP = 0.1;

/** DISTILL（プロンプト）: もらえるキーにかける指数 */
export const DISTILL_EXP = 1.5;

export function canPrestige(save: SaveData): boolean {
  return save.maxDepth >= PRESTIGE_DEPTH && !save.prestige.mission && !save.missions.active;
}

// ---------- プレステージミッション ----------

/**
 * id はセーブデータに残るので、名前を変えても id はそのまま
 * （manual = DATA LEAK、scrap = FIRMWARE LOCK、amnesia = DEJA VU、clean = CHECKSUM）
 */
export type PMissionId = 'manual' | 'thin' | 'scrap' | 'amnesia' | 'narrow' | 'clean' | 'zerotrust';

export interface PMissionDef {
  id: PMissionId;
  name: string;
  sub: string;
  /** 弱体化 */
  debuff: string;
  reward: string;
  icon: string;
}

/** DATA LEAK: 手に入るデータの倍率 */
export const LEAK_DATA_MULT = 0.001;
/** DEJA VU: 通常ミッションのギミックをまとめてかける */
export const DEJA_VU_GIMMICK = { ballLossPerSec: 8, regenPct: 0.35, fixedHitGain: 0.1 };
/** CHECKSUM: 強化の合計レベルがこの数の倍数でないと、ボール威力が CHECKSUM_EXP 乗になる */
export const CHECKSUM_MOD = 7;
export const CHECKSUM_EXP = 0.1;
/** ZERO TRUST: 耐久値を何深度分深いものにするか */
export const ZERO_TRUST_DEPTH = 50;

export const PMISSIONS: PMissionDef[] = [
  {
    id: 'manual', name: 'DATA LEAK', sub: tr('情報漏洩'),
    debuff: tr('手に入るデータが {0} 分の1になる', 1 / LEAK_DATA_MULT), reward: tr('強化の自動購入が解放される'),
    icon: '<path d="M12 3c-3 4-6 7.5-6 11a6 6 0 0 0 12 0c0-3.5-3-7-6-11z"/><path d="M10 15a2 2 0 0 0 2 2"/>',
  },
  {
    id: 'thin', name: 'THIN CLIENT', sub: tr('軽量端末'),
    debuff: tr('アドオンの装備スロットが2つになる'), reward: tr('プレステージのとき、RARE 以下のアドオンが消えない'),
    icon: '<rect x="7" y="2" width="10" height="20" rx="1"/><path d="M11 18h2"/>',
  },
  {
    id: 'scrap', name: 'FIRMWARE LOCK', sub: tr('書き換え禁止'),
    debuff: tr('強化「ボール威力」と「獲得データ量」のレベルを上げられない'), reward: tr('プレステージのとき、EPIC 以上のアドオンが消えない'),
    icon: '<rect x="4" y="11" width="16" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><path d="M9 16h6"/>',
  },
  {
    id: 'amnesia', name: 'DEJA VU', sub: tr('既視感'),
    debuff: tr('通常ミッションのギミックがまとめてかかる（1秒に {0} 個ボールが消える・層が1秒ごとに最大耐久値の {1}% 回復・衝突ごとの威力上昇が {2} に固定）', DEJA_VU_GIMMICK.ballLossPerSec, DEJA_VU_GIMMICK.regenPct * 100, DEJA_VU_GIMMICK.fixedHitGain),
    reward: tr('プレステージしたとき、それまでにクリアしていた通常ミッションを、もう一度クリアしたことになる（報酬の ZERO-DAY もそのときもらえる）'),
    icon: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/><path d="M4 4l3 3"/>',
  },
  {
    id: 'narrow', name: 'NARROW BAND', sub: tr('狭帯域'),
    debuff: tr('ボールの上限が50個になる'), reward: tr('圧縮機能が解放される'),
    icon: '<path d="M2 12h5l3-6 4 12 3-6h5"/>',
  },
  {
    id: 'clean', name: 'CHECKSUM', sub: tr('検査和'),
    debuff: tr('データで買う強化の合計レベルが {0} の倍数でないとき、ボール威力が {1} 乗になる', CHECKSUM_MOD, CHECKSUM_EXP), reward: tr('キーで買う強化の4行目を、何度でもレベルを上げられるようになる'),
    icon: '<rect x="3" y="3" width="18" height="5"/><rect x="3" y="10" width="18" height="3"/><rect x="3" y="15" width="18" height="3"/>',
  },
  {
    id: 'zerotrust', name: 'ZERO TRUST', sub: tr('ゼロトラスト'),
    debuff: tr('ファイアウォールの耐久値が、{0}深度分深いものになる（データは元の深度のまま）', ZERO_TRUST_DEPTH),
    reward: tr('プレステージの自動化が解放される（決めた深度に着くと自動でプレステージする）'),
    icon: '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/><path d="M8 12l3 3 5-6"/>',
  },
];
export const PMISSION_BY_ID = Object.fromEntries(PMISSIONS.map((m) => [m.id, m])) as Record<PMissionId, PMissionDef>;

export function pmCleared(save: SaveData, id: PMissionId): boolean {
  return save.prestige.cleared.includes(id);
}

/** プレステージの自動化が使えるか（ZERO TRUST の報酬。大型DLC: STARSHIP の NAV COMPUTER で惑星へ持ち込める） */
export function autoPrestigeUnlocked(save: SaveData): boolean {
  if (pmCleared(save, 'zerotrust')) return true;
  return COSMIC_ENABLED && save.cosmic.starship.includes('nav');
}

/** 強化の自動購入が使えるか（DATA LEAK の報酬。大型DLC: STARSHIP の SUPPLY LINE で惑星へ持ち込める） */
export function autoBuyUnlocked(save: SaveData): boolean {
  if (pmCleared(save, 'manual')) return true;
  return COSMIC_ENABLED && save.cosmic.starship.includes('supply');
}

/** プレステージミッションが解放されているか（実績9行目） */
export function pmUnlocked(save: SaveData): boolean {
  return ACHIEVEMENTS.filter((a) => a.row === 8).every((a) => save.achievements.includes(a.id));
}

export function canStartPMission(save: SaveData): boolean {
  return pmUnlocked(save) && !save.prestige.mission && !save.missions.active && !save.sing.mission;
}

/** プレステージミッションを始める（プレステージと同じものがリセットされる。キーはもらえない） */
export function startPMission(save: SaveData, id: PMissionId): ResetResult | null {
  if (!canStartPMission(save)) return null;
  const result = resetRun(save);
  save.prestige.mission = id;
  syncPrestige(save);
  return result;
}

/** 中断: 弱体化が解けるだけで、リセットされた状態は戻らない */
export function abortPMission(save: SaveData): void {
  save.prestige.mission = null;
  syncPrestige(save);
}

/** 深度100をクリアしたときに呼ぶ。クリアしたプレステージミッションを返す */
export function checkPMissionClear(save: SaveData): PMissionDef | null {
  const id = save.prestige.mission;
  if (!id || save.maxDepth < PRESTIGE_DEPTH) return null;
  save.prestige.mission = null;
  if (!save.prestige.cleared.includes(id)) save.prestige.cleared.push(id);
  syncPrestige(save);
  return PMISSION_BY_ID[id];
}

// ---------- 状態 ----------

export interface PrestigeState {
  /** プレステージした回数 */
  count: number;
  keys: number;
  /** 累計で手に入れたキー */
  keysTotal: number;
  /** 買ったマスのレベル */
  nodes: Partial<Record<NodeId, number>>;
  /** この周回で壊したファイアウォール（経験の蓄積） */
  runLayers: number;
  /** すべての周回で最も深く到達した深度 */
  bestDepth: number;
  /** 挑戦中のプレステージミッション */
  mission: PMissionId | null;
  cleared: PMissionId[];
  /** 圧縮機能がオンか */
  compress: boolean;
  /** 圧縮の段階（SECOND SINGULARITY で選べる） */
  compressLevel: number;
  /** 強化の自動購入がオンか */
  autoBuy: boolean;
  /** プレステージの自動化がオンか（ZERO TRUST の報酬） */
  autoPrestige: boolean;
  /** この深度に着いたら自動でプレステージする */
  autoPrestigeDepth: number;
}

export function newPrestigeState(): PrestigeState {
  return {
    count: 0, keys: 0, keysTotal: 0, nodes: {}, runLayers: 0, bestDepth: 1, mission: null, cleared: [], compress: false, compressLevel: 1, autoBuy: true,
    autoPrestige: false, autoPrestigeDepth: PRESTIGE_DEPTH,
  };
}

/** プレステージの自動化で決められる深度（下限はプレステージできる深度） */
export function clampAutoDepth(depth: number): number {
  return Math.max(PRESTIGE_DEPTH, Math.round(depth));
}

/** 今、自動でプレステージするべきか（ZERO TRUST の報酬がオンで、決めた深度に着いている） */
export function shouldAutoPrestige(save: SaveData): boolean {
  const p = save.prestige;
  return autoPrestigeUnlocked(save) && p.autoPrestige && save.maxDepth >= clampAutoDepth(p.autoPrestigeDepth) && canPrestige(save);
}

/** pfx と、ミッションの報酬による式を今の状態に合わせる */
export function syncPrestige(save: SaveData): void {
  Object.assign(pfx, BASE_PFX);
  const m = save.prestige.mission;
  pfx.costMult = has(save, 'n14') ? 0.1 : 1;
  if (m === 'manual') pfx.dataMult = LEAK_DATA_MULT;
  if (m === 'thin') pfx.slotLimit = 2;
  if (m === 'scrap') pfx.lockedUpgrades = ['power', 'dataGain'];
  if (m === 'amnesia') pfx.stageGimmick = { ...DEJA_VU_GIMMICK };
  if (m === 'narrow') pfx.ballCap = 50;
  if (m === 'clean') { pfx.checksumMod = CHECKSUM_MOD; pfx.checksumExp = CHECKSUM_EXP; }
  if (m === 'zerotrust') pfx.hpDepthAdd = ZERO_TRUST_DEPTH;
  // シンギュラリティミッションの弱体化
  const sm = save.sing.mission;
  if (sm === 'entropy') pfx.damageExp = ENTROPY_EXP;
  // 耐久値を深くする分は、通常ミッションのステージにもかかる
  if (sm === 'quarantine') { pfx.quarantine = true; pfx.smHpDepth = QUARANTINE_HP_DEPTH; }
  if (sm === 'deadlock') { pfx.ballVanish = true; pfx.smHpDepth = STARVATION_HP_DEPTH; }
  if (sm === 'honeypot') { pfx.tracePerHit = HONEYPOT_TRACE_PER_HIT; pfx.smHpDepth = HONEYPOT_HP_DEPTH; }
  syncFormula(save.missions);
  // SALVAGE MODE: + のアドオンを分解したときのフラグメントが100倍
  perks.plusFragMult = hasAch(save, ACH.salvageMode) ? 100 : 1;
}

/** プレステージ・プレステージミッションの開始でリセットしたときの結果 */
export interface ResetResult {
  /** もう一度クリアしたことになった通常ミッションのレベルの数（DEJA VU の報酬） */
  replayedLevels: number;
  /** そのときもらった ZERO-DAY */
  zeroDays: AddonItem[];
  /** リセットで失ったアドオンの数と、その補填として受け取ったフラグメント（分解したときと同じ量） */
  lost: number;
  refund: number;
}

/** プレステージする。もらったキーと、リセットの結果を返す（できないときは null） */
export function doPrestige(save: SaveData): (ResetResult & { keys: number }) | null {
  if (!canPrestige(save)) return null;
  const gain = keyGain(save);
  const sg = save.sing;
  save.prestige.keys += gain;
  save.prestige.keysTotal += gain;
  save.prestige.count++;
  sg.runKeys += gain;
  sg.bestGainRun = Math.max(sg.bestGainRun, gain);
  save.stats.bestKeyGain = Math.max(save.stats.bestKeyGain, gain);
  // AUTOPILOT: 前のプレステージから300秒以内
  if (sg.sincePrestige >= 0 && sg.sincePrestige <= AUTOPILOT_SECONDS) save.stats.autopilot = true;
  sg.sincePrestige = 0;
  const result = resetRun(save);
  syncPrestige(save);
  return { ...result, keys: gain };
}

/** AUTOPILOT: 前のプレステージからこの秒数以内 */
export const AUTOPILOT_SECONDS = 300;

/**
 * プレステージ・シンギュラリティと、ミッションの開始で、周回の進み具合をリセットする。
 * 残るもの: 実績とその報酬、図鑑、統計の累計、キーと強化（シンギュラリティでは別にリセット）、オプション、アップデート枠
 * mode: 'singularity' のときは、プレステージスキルとプレステージミッションの報酬による「残す」効果は効かない
 */
export function resetRun(save: SaveData, rand: () => number = Math.random, mode: 'prestige' | 'singularity' = 'prestige'): ResetResult {
  const p = save.prestige;
  const prestige = mode === 'prestige';
  p.bestDepth = Math.max(p.bestDepth, save.maxDepth);
  save.data = ZERO;
  save.levels = emptyLevels();
  save.depth = 1;
  save.maxDepth = 1;
  p.runLayers = 0;
  save.sing.backlog = 0;
  // MANUAL OVERRIDE: 通常ミッションが未クリアに戻るので、自力でクリアした数も数え直す
  save.stats.smRunClears = 0;

  // アドオン: 強化・ミッションの報酬・実績で残せる範囲が広がる
  const st = save.addons;
  const keepEquipped = (prestige && has(save, 'n12')) || hasAch(save, ACH.persistence);
  const keepAll = !prestige && hasAch(save, ACH.safeHarbor);
  const keepLow = prestige && pmCleared(save, 'thin');
  const keepHigh = prestige && pmCleared(save, 'scrap');
  const kept = st.items.filter((i) => {
    if (keepAll) return true;
    if (keepEquipped && st.equipped.includes(i.uid)) return true;
    return i.rarity <= 1 ? keepLow : keepHigh;
  });
  // 失ったアドオンは、分解したときと同じ量のフラグメントにして次の周回に渡す
  const lostItems = st.items.filter((i) => !kept.includes(i));
  const refund = lostItems.reduce((sum, i) => sum + fragmentsFor(i.rarity, !!i.plus), 0);
  st.items = kept.sort(compareItems);
  st.equipped = st.equipped.map((u) => (u !== null && (keepEquipped || keepAll) && kept.some((i) => i.uid === u) ? u : null));
  const keepFrags = (prestige && has(save, 'n24')) || hasAch(save, ACH.tokenizer);
  if (!keepFrags) st.fragments = 0;
  st.fragments += refund;

  // 通常ミッション: いったんすべて未クリアに戻す。DEJA VU の報酬（プレステージのとき）があれば、
  // クリアしていたレベルを順にもう一度クリアしたことにして、報酬（ZERO-DAY も）を受け取り直す。
  // オートマトンで作ったレベルも同じようにクリアしたことになる
  const before = save.missions.cleared;
  save.missions = newMissionState();
  syncFormula(save.missions);
  const result: ResetResult = { replayedLevels: 0, zeroDays: [], lost: lostItems.length, refund };
  if (prestige && pmCleared(save, 'amnesia')) clearUpTo(save, before, result, rand);
  // オートマトンで作ったものはクリアしたことになる
  applyAutomaton(save, rand, result);
  return result;
}

/** 通常ミッションを、レベル1から upTo[id] まで順にクリアしたことにして、報酬（ZERO-DAY も）を受け取る */
function clearUpTo(save: SaveData, upTo: Partial<Record<MissionId, number>>, result: ResetResult, rand: () => number): void {
  for (const m of MISSIONS) {
    for (let d = 1; d <= (upTo[m.id] ?? 0); d++) {
      const reward = recordClear(save, m.id, d);
      if (!reward) continue;
      result.replayedLevels++;
      if (reward.addon) {
        const item = grantZeroDay(save, reward.addon, rand);
        if (item) result.zeroDays.push(item);
      }
    }
  }
}

/**
 * オートマトンで作ったミッションを、クリアしたことにする（作ったとき・リセットのとき・読み込んだとき）。
 * 挑戦中のプレステージミッションは、終わるまでそのままにする（次のリセットでクリアになる）
 */
export function applyAutomaton(
  save: SaveData, rand: () => number = Math.random,
  result: ResetResult = { replayedLevels: 0, zeroDays: [], lost: 0, refund: 0 },
): ResetResult {
  const p = save.prestige;
  let pm = false;
  for (const id of automatonPMissions(save)) {
    if (p.cleared.includes(id) || p.mission === id) continue;
    p.cleared.push(id);
    pm = true;
  }
  clearUpTo(save, automatonLevels(save), result, rand);
  if (pm) syncPrestige(save);
  return result;
}
