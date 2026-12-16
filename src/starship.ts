/**
 * 大型DLC「COSMIC BREACH」: STARSHIP。REMNANT を使って、惑星を移るときに持ち込めるものを増やす。
 * 強化はどれも一度きり。段階は滅ぼした文明の数で開く。使うところは、必ず `if (COSMIC_ENABLED)` の中に置く。
 */
import { tr } from './i18n';
import { COSMIC_ENABLED } from './features';
import { remnantOwned } from './travel';
import type { SaveData } from './save';

export type StarshipId = 'nav' | 'supply';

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
}

/** 段階ごとに必要な、滅ぼした文明の数（段階1はアポカリプス＝地球） */
export const STAGE_NEED = [0, 1, 3, 5, 7] as const;

/** 今作ってある強化（段階2からは、このあとの段階で足す）。DLC が無効のときは空（公開版に名前を残さない） */
export const STARSHIP: readonly StarshipDef[] = !COSMIC_ENABLED ? [] : [
  {
    id: 'nav', name: 'NAV COMPUTER', stage: 1, cost: 5, x: 92, y: 272,
    desc: tr('プレステージの自動化を、惑星へ持ち込みます（ZERO TRUST をクリアしていなくても使えます）'),
  },
  {
    id: 'supply', name: 'SUPPLY LINE', stage: 1, cost: 5, x: 128, y: 300,
    desc: tr('強化の自動購入を、惑星へ持ち込みます（DATA LEAK をクリアしていなくても使えます）'),
  },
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
  return !!d && !hasStarship(save, id) && stageOpen(save, d.stage) && remnantOwned(save) >= d.cost;
}

/** 買う。買えないときは false */
export function buyStarship(save: SaveData, id: StarshipId): boolean {
  if (!canBuyStarship(save, id)) return false;
  save.cosmic.remnantSpent += STARSHIP_BY_ID[id].cost;
  save.cosmic.starship.push(id);
  return true;
}
