/**
 * プレステージ（転生）。
 * - 深度101に到達すると、キーと引き換えに最初からやり直せる
 * - キーで 4×4 のマスの強化を買う（左上から、買ったマスの上下左右へ広がる）
 * - プレステージミッション: 弱体化を受けたまま深度100のクリアを目指す（報酬は機能の解放）
 */
import { ACHIEVEMENTS } from './achievements';
import { compareItems } from './addons';
import { newMissionState, syncFormula } from './missions';
import { emptyMods, type Mods } from './mods';
import { BASE_PFX, pfx } from './pfx';
import type { SaveData } from './save';
import { emptyLevels, UPGRADES, type Levels } from './upgrades';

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
  /** 効果の説明（lv は今のレベル。くり返しのものだけ使う） */
  desc(lv: number): string;
}

/** 左上からの距離（行 + 列）ごとのコスト */
const COST_BY_DIST = [1, 5, 15, 40, 100, 250, 600];
/** 一番下の行は、1レベルごとにコストがこの倍率で上がる */
const REPEAT_COST_GROWTH = 2;

export const NODES: NodeDef[] = [
  { id: 'n11', row: 0, col: 0, name: '増殖する経験', desc: () => 'プレステージ1回ごとに、ボール威力 +50%（掛け算で別にかける）' },
  { id: 'n12', row: 0, col: 1, name: '置き土産', desc: () => '装備中のアドオンがプレステージで消えない' },
  { id: 'n13', row: 0, col: 2, name: '太い回線', desc: () => 'プレステージ1回ごとに、獲得データ量 +50%（掛け算で別にかける）' },
  { id: 'n14', row: 0, col: 3, name: '先行投資', desc: () => 'データで買う強化の値段が半分' },
  { id: 'n21', row: 1, col: 0, name: '初動加速', desc: () => '初期ボール数 ×3' },
  { id: 'n22', row: 1, col: 1, name: '目利き', desc: () => 'アドオンのドロップ率 +10pt' },
  { id: 'n23', row: 1, col: 2, name: '資産運用', desc: () => '所持データの桁数1つごとに、獲得データ量 +20%' },
  { id: 'n24', row: 1, col: 3, name: '予備のフラグメント', desc: () => 'フラグメントがプレステージで消えない' },
  { id: 'n31', row: 2, col: 0, name: '熟練', desc: () => 'データで買う強化のレベルの合計1つごとに、ボール威力 +1%（掛け算で別にかける）' },
  { id: 'n32', row: 2, col: 1, name: '経験の蓄積', desc: () => 'この周回で壊したファイアウォール100枚ごとに、衝突ごとの威力上昇 +10%' },
  { id: 'n33', row: 2, col: 2, name: '合鍵', desc: () => 'もらえるキー ×2' },
  { id: 'n34', row: 2, col: 3, name: '飽和攻撃', desc: () => '過剰複製の倍率 +100%' },
  { id: 'n41', row: 3, col: 0, name: '侵入経験', desc: (lv) => `ボール威力 ×2（今 ×${2 ** lv}）` },
  { id: 'n42', row: 3, col: 1, name: '多重攻撃', desc: (lv) => `ダブルクリティカル率 +5%（今 +${5 * lv}%）` },
  { id: 'n43', row: 3, col: 2, name: '鍵の複製', desc: (lv) => `もらえるキー +50%（今 +${50 * lv}%）` },
  { id: 'n44', row: 3, col: 3, name: '共振', desc: (lv) => `衝突ごとの威力上昇 ×2（今 ×${2 ** lv}）` },
];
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
  if (!nodeOpen(save, id)) return '隣のマスを先に買う必要があります';
  if (nodeMaxed(save, id)) return 'これ以上強化できません';
  const cost = nodeCost(save, id);
  if (save.prestige.keys < cost) return `キーが足りません（${cost} 必要）`;
  save.prestige.keys -= cost;
  save.prestige.nodes[id] = nodeLevel(save, id) + 1;
  syncPrestige(save);
  return null;
}

/** 買ったマスの数（実績 GRID LOCK） */
export function nodesBought(save: SaveData): number {
  return NODES.filter((n) => nodeLevel(save, n.id) > 0).length;
}

// ---------- 効果 ----------

/** 能力値に掛け算でかかるもの（強化・アドオンの % とは別） */
export interface PrestigeMults {
  power: number;
  data: number;
  hitGain: number;
  startBalls: number;
  /** 圧縮機能がオンか（初期ボール数・増殖数が10分の1） */
  compress: boolean;
}
export const NO_PRESTIGE: PrestigeMults = { power: 1, data: 1, hitGain: 1, startBalls: 1, compress: false };

/** 圧縮機能の倍率 */
export const COMPRESS_BALLS = 0.1;
export const COMPRESS_POWER = 30;
export const COMPRESS_HIT_GAIN = 300;

/** CLEAN SLATE の間は、キーで買った強化が効かない */
const nodesActive = (save: SaveData) => save.prestige.mission !== 'clean';
const has = (save: SaveData, id: NodeId) => nodesActive(save) && nodeLevel(save, id) > 0;
const lvOf = (save: SaveData, id: NodeId) => (nodesActive(save) ? nodeLevel(save, id) : 0);

export function totalUpgradeLevels(levels: Levels): number {
  return UPGRADES.reduce((a, u) => a + levels[u.id], 0);
}

export function prestigeMults(save: SaveData): PrestigeMults {
  const p = save.prestige;
  const compress = p.compress && pmCleared(save, 'narrow');
  let power = has(save, 'n11') ? 1 + 0.5 * p.count : 1;
  if (has(save, 'n31')) power *= 1 + totalUpgradeLevels(save.levels) / 100;
  power *= 2 ** lvOf(save, 'n41');
  const data = has(save, 'n13') ? 1 + 0.5 * p.count : 1;
  let hitGain = has(save, 'n32') ? 1 + Math.floor(p.runLayers / 100) * 0.1 : 1;
  hitGain *= 2 ** lvOf(save, 'n44');
  if (compress) {
    power *= COMPRESS_POWER;
    hitGain *= COMPRESS_HIT_GAIN;
  }
  return { power, data, hitGain, startBalls: has(save, 'n21') ? 3 : 1, compress };
}

/** 足し算で効くもの（ほかの % と同じ扱い） */
export function prestigeMods(save: SaveData): Mods {
  const m = emptyMods();
  if (has(save, 'n22')) m.dropPt += 0.1;
  if (has(save, 'n23')) m.dataPct += 0.2 * Math.floor(Math.log10(Math.max(1, save.data)));
  if (has(save, 'n34')) m.overflowPct += 1;
  m.doubleCrit += 0.05 * lvOf(save, 'n42');
  return m;
}

// ---------- キー ----------

/** 今プレステージするともらえるキー（深度101に届いていなければ 0） */
export function keyGain(save: SaveData): number {
  if (save.maxDepth < PRESTIGE_DEPTH) return 0;
  const base = 10 * Math.pow(1.05, save.maxDepth - PRESTIGE_DEPTH);
  // 実績9行目の「もらえるキー +5%」と、鍵の複製の +50% は足し合わせる
  const keyPct = ACHIEVEMENTS.filter((a) => save.achievements.includes(a.id)).reduce((s, a) => s + (a.reward.keyPct ?? 0), 0);
  const pct = 1 + keyPct + 0.5 * lvOf(save, 'n43');
  return Math.floor(base * pct * (has(save, 'n33') ? 2 : 1));
}

export function canPrestige(save: SaveData): boolean {
  return save.maxDepth >= PRESTIGE_DEPTH && !save.prestige.mission && !save.missions.active;
}

// ---------- プレステージミッション ----------

export type PMissionId = 'manual' | 'thin' | 'scrap' | 'amnesia' | 'narrow' | 'clean';

export interface PMissionDef {
  id: PMissionId;
  name: string;
  sub: string;
  /** 弱体化 */
  debuff: string;
  reward: string;
  level: '簡単' | 'ふつう' | '難しい';
  icon: string;
}

export const PMISSIONS: PMissionDef[] = [
  {
    id: 'manual', name: 'MANUAL OVERRIDE', sub: '手動操作', level: '簡単',
    debuff: 'データで買う強化の値段が2倍', reward: '強化の自動購入が解放される',
    icon: '<path d="M8 13V5a2 2 0 0 1 4 0v6"/><path d="M12 11V4a2 2 0 0 1 4 0v8"/><path d="M16 12V7a2 2 0 0 1 4 0v7a8 8 0 0 1-8 8h-1a7 7 0 0 1-6-4l-2-4a2 2 0 0 1 3-2l2 2"/>',
  },
  {
    id: 'thin', name: 'THIN CLIENT', sub: '軽量端末', level: 'ふつう',
    debuff: 'アドオンの装備スロットが2つになる', reward: 'プレステージのとき、RARE 以下のアドオンが消えない',
    icon: '<rect x="7" y="2" width="10" height="20" rx="1"/><path d="M11 18h2"/>',
  },
  {
    id: 'scrap', name: 'SCRAP HEAP', sub: 'ジャンク品', level: 'ふつう',
    debuff: '落ちるアドオンが COMMON だけになる（合成はできる）', reward: 'プレステージのとき、EPIC 以上のアドオンが消えない',
    icon: '<path d="M3 20h18"/><path d="M5 20l3-8 4 3 3-6 4 11"/><circle cx="16" cy="5" r="2"/>',
  },
  {
    id: 'amnesia', name: 'AMNESIA', sub: '記憶喪失', level: 'ふつう',
    debuff: '通常ミッションの報酬が効かない（挑むことはできる）', reward: 'プレステージのとき、ミッションのクリア状況が消えない',
    icon: '<path d="M12 3a7 7 0 0 0-7 7c0 3 2 4 2 7h10c0-3 2-4 2-7a7 7 0 0 0-7-7z"/><path d="M9 21h6M9 9l6 6M15 9l-6 6"/>',
  },
  {
    id: 'narrow', name: 'NARROW BAND', sub: '狭帯域', level: '難しい',
    debuff: 'ボールの上限が50個になる', reward: '圧縮機能が解放される',
    icon: '<path d="M2 12h5l3-6 4 12 3-6h5"/>',
  },
  {
    id: 'clean', name: 'CLEAN SLATE', sub: '初期化', level: '難しい',
    debuff: 'キーで買った強化が効かない', reward: 'キーで買う強化の4行目を、何度でもレベルを上げられるようになる',
    icon: '<rect x="4" y="4" width="16" height="16"/><path d="M8 12h8"/>',
  },
];
export const PMISSION_BY_ID = Object.fromEntries(PMISSIONS.map((m) => [m.id, m])) as Record<PMissionId, PMissionDef>;

export function pmCleared(save: SaveData, id: PMissionId): boolean {
  return save.prestige.cleared.includes(id);
}

/** プレステージミッションが解放されているか（実績9行目） */
export function pmUnlocked(save: SaveData): boolean {
  return ACHIEVEMENTS.filter((a) => a.row === 8).every((a) => save.achievements.includes(a.id));
}

export function canStartPMission(save: SaveData): boolean {
  return pmUnlocked(save) && !save.prestige.mission && !save.missions.active;
}

/** プレステージミッションを始める（プレステージと同じものがリセットされる。キーはもらえない） */
export function startPMission(save: SaveData, id: PMissionId): boolean {
  if (!canStartPMission(save)) return false;
  resetRun(save);
  save.prestige.mission = id;
  syncPrestige(save);
  return true;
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
  /** 強化の自動購入がオンか */
  autoBuy: boolean;
}

export function newPrestigeState(): PrestigeState {
  return { count: 0, keys: 0, keysTotal: 0, nodes: {}, runLayers: 0, bestDepth: 1, mission: null, cleared: [], compress: false, autoBuy: true };
}

/** pfx と、ミッションの報酬による式を今の状態に合わせる */
export function syncPrestige(save: SaveData): void {
  Object.assign(pfx, BASE_PFX);
  const m = save.prestige.mission;
  pfx.costMult = (has(save, 'n14') ? 0.5 : 1) * (m === 'manual' ? 2 : 1);
  if (m === 'thin') pfx.slotLimit = 2;
  if (m === 'scrap') pfx.commonOnly = true;
  if (m === 'amnesia') pfx.missionRewardsOff = true;
  if (m === 'narrow') pfx.ballCap = 50;
  syncFormula(save.missions);
}

/** プレステージする。もらったキーを返す（できないときは 0） */
export function doPrestige(save: SaveData): number {
  if (!canPrestige(save)) return 0;
  const gain = keyGain(save);
  save.prestige.keys += gain;
  save.prestige.keysTotal += gain;
  save.prestige.count++;
  resetRun(save);
  syncPrestige(save);
  return gain;
}

/**
 * プレステージとプレステージミッションの開始で、周回の進み具合をリセットする。
 * 残るもの: 実績とその報酬、図鑑、統計の累計、キーと強化、オプション
 */
export function resetRun(save: SaveData): void {
  const p = save.prestige;
  p.bestDepth = Math.max(p.bestDepth, save.maxDepth);
  save.data = 0;
  save.levels = emptyLevels();
  save.depth = 1;
  save.maxDepth = 1;
  p.runLayers = 0;

  // アドオン: 強化とプレステージミッションの報酬で残せる範囲が広がる
  const st = save.addons;
  const keepEquipped = has(save, 'n12');
  const keepLow = pmCleared(save, 'thin');
  const keepHigh = pmCleared(save, 'scrap');
  const kept = st.items.filter((i) => {
    if (keepEquipped && st.equipped.includes(i.uid)) return true;
    return i.rarity <= 1 ? keepLow : keepHigh;
  });
  st.items = kept.sort(compareItems);
  st.equipped = st.equipped.map((u) => (u !== null && keepEquipped && kept.some((i) => i.uid === u) ? u : null));
  if (!has(save, 'n24')) st.fragments = 0;

  // ミッション: AMNESIA の報酬があればクリア状況を残す
  const cleared = pmCleared(save, 'amnesia') ? save.missions.cleared : newMissionState().cleared;
  save.missions = { ...newMissionState(), cleared: { ...cleared } };
}
