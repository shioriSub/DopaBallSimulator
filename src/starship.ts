/**
 * 大型DLC「COSMIC BREACH」: STARSHIP。REMNANT を使って、惑星を移るときに持ち込めるものを増やす。
 * 強化はどれも一度きり。段階は滅ぼした文明の数で開く。使うところは、必ず `if (COSMIC_ENABLED)` の中に置く。
 */
import { tr } from './i18n';
import { COSMIC_ENABLED } from './features';
import { remnantOwned } from './travel';
import type { SaveData } from './save';

export type StarshipId = 'nav' | 'supply' | 'compactor' | 'cargo' | 'missionLog' | 'cargo2' | 'skillArchive' | 'memoryBank'
  | 'tokenVault' | 'flightRecorder' | 'tokenVault2' | 'flightRecorder2' | 'chronometer';

export interface StarshipDef {
  id: StarshipId;
  /** 英語の名前（どの言語でも英語のまま） */
  name: string;
  stage: number;
  cost: number;
  desc: string;
  /** 宇宙船の絵の上の置き場所（ui-starship.ts の viewBox） */
  x: number;
  y: number;
  /** 効果を作ってあるか（作っていないものは、説明だけ見られて買えない） */
  ready: boolean;
}

/** 段階ごとに必要な、滅ぼした文明の数（段階1はアポカリプス＝地球） */
export const STAGE_NEED = [0, 1, 3, 5, 7] as const;

/** 強化の一覧（段階2からは効果がまだなく、説明だけ見られる）。DLC が無効のときは空（公開版に名前を残さない） */
export const STARSHIP: readonly StarshipDef[] = !COSMIC_ENABLED ? [] : [
  {
    id: 'nav', name: 'NAV COMPUTER', stage: 1, cost: 5, x: 92, y: 272, ready: true,
    desc: tr('プレステージの自動化を、惑星へ持ち込みます（ZERO TRUST をクリアしていなくても使えます）'),
  },
  {
    id: 'supply', name: 'SUPPLY LINE', stage: 1, cost: 5, x: 128, y: 300, ready: true,
    desc: tr('強化の自動購入を、惑星へ持ち込みます（DATA LEAK をクリアしていなくても使えます）'),
  },
  // 段階2〜5（置き場所は GAME_DESIGN.md の部位: 炉・貨物室・計算機・金庫・ブラックボックス・時計）
  { id: 'compactor', name: 'COMPACTOR', stage: 2, cost: 8, x: 110, y: 224, ready: false, desc: tr('圧縮を、惑星へ持ち込みます（圧縮の段階は実績のまま）') },
  { id: 'cargo', name: 'CARGO HOLD', stage: 2, cost: 8, x: 60, y: 242, ready: false, desc: tr('装備中のアドオンを、惑星へ持ち込みます') },
  { id: 'missionLog', name: 'MISSION LOG', stage: 2, cost: 10, x: 160, y: 242, ready: false, desc: tr('通常ミッションのクリア状況を、惑星へ持ち込みます') },
  { id: 'cargo2', name: 'CARGO HOLD II', stage: 3, cost: 8, x: 94, y: 178, ready: false, desc: tr('インベントリのアドオンとフラグメントも、惑星へ持ち込みます') },
  { id: 'skillArchive', name: 'SKILL ARCHIVE', stage: 3, cost: 10, x: 110, y: 152, ready: false, desc: tr('すべてのプレステージスキルを1段階買った状態で始めます') },
  { id: 'memoryBank', name: 'MEMORY BANK', stage: 3, cost: 12, x: 126, y: 178, ready: false, desc: tr('プレステージミッションのクリア状況とその報酬を、惑星へ持ち込みます') },
  { id: 'tokenVault', name: 'TOKEN VAULT', stage: 4, cost: 8, x: 99, y: 104, ready: false, desc: tr('トークンを{0}個持った状態で始めます', 9) },
  { id: 'flightRecorder', name: 'FLIGHT RECORDER', stage: 4, cost: 8, x: 121, y: 104, ready: false, desc: tr('シンギュラリティミッションの記録が、4つとも深度{0}から始まります', 25) },
  { id: 'tokenVault2', name: 'TOKEN VAULT II', stage: 5, cost: 10, x: 101, y: 62, ready: false, desc: tr('トークンを{0}個持った状態で始めます', 18) },
  { id: 'flightRecorder2', name: 'FLIGHT RECORDER II', stage: 5, cost: 10, x: 119, y: 62, ready: false, desc: tr('シンギュラリティミッションの記録が、4つとも深度{0}から始まります', 50) },
  { id: 'chronometer', name: 'CHRONOMETER', stage: 5, cost: 6, x: 110, y: 38, ready: false, desc: tr('プレステージ回数とシンギュラリティ回数を、惑星へ持ち込みます') },
];

export const STARSHIP_BY_ID = Object.fromEntries(STARSHIP.map((d) => [d.id, d])) as Record<StarshipId, StarshipDef>;

/** 滅ぼした文明の数（地球を除く） */
export function destroyedCount(save: SaveData): number {
  return save.cosmic.destroyed.length;
}

/** その段階が開いているか（1 始まり） */
export function stageOpen(save: SaveData, stage: number): boolean {
  return save.sing.apocalypse && destroyedCount(save) >= STAGE_NEED[stage - 1];
}

export function hasStarship(save: SaveData, id: StarshipId): boolean {
  return save.cosmic.starship.includes(id);
}

export function canBuyStarship(save: SaveData, id: StarshipId): boolean {
  const d = STARSHIP_BY_ID[id];
  return !!d && d.ready && !hasStarship(save, id) && stageOpen(save, d.stage) && remnantOwned(save) >= d.cost;
}

/** 買う。買えないときは false */
export function buyStarship(save: SaveData, id: StarshipId): boolean {
  if (!canBuyStarship(save, id)) return false;
  save.cosmic.remnantSpent += STARSHIP_BY_ID[id].cost;
  save.cosmic.starship.push(id);
  return true;
}
