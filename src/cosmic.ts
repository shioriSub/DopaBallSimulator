/**
 * 大型DLC「COSMIC BREACH」の土台（惑星・重力・DLC のセーブ）。
 * ここの中身を使うところは、必ず `if (COSMIC_ENABLED)` の中に置く（features.ts）。
 *
 * 重力: ボール威力と獲得データ量にかかる指数を、今いる惑星の重力（G）で割る。最低でも1G。
 * 指数をかける場所は LOCKDOWN の1.05乗と同じ（upgrades.ts の powerExp）。CALAMITY の倍率は重力のあとにかける。
 */
import { COSMIC_ENABLED } from './features';

export type PlanetId = 'earth' | 'eden' | 'marea' | 'caligo' | 'glacies' | 'recursa' | 'apeiron' | 'tonitrus' | 'antimatter' | 'akashic';

export interface PlanetDef {
  id: PlanetId;
  /** 重力（G）。最低でも1。null はまだ決めていない */
  gravity: number | null;
  /** 組（0 = 地球、1 = EDEN、2 = 2〜4つ目、3 = 5〜7つ目、4 = アンチマターディメンション、5 = 最終） */
  group: number;
  /** もう遊べるか（ギミックなどを作ってある惑星） */
  ready: boolean;
}

/** 惑星の一覧（名前は ui-apocalypse.ts で訳す） */
export const PLANETS: readonly PlanetDef[] = [
  { id: 'earth', gravity: 1, group: 0, ready: true },
  { id: 'eden', gravity: 1.2, group: 1, ready: true },
  { id: 'marea', gravity: 2, group: 2, ready: false },
  { id: 'caligo', gravity: 2, group: 2, ready: false },
  { id: 'glacies', gravity: 2.5, group: 2, ready: false },
  { id: 'recursa', gravity: 3, group: 3, ready: false },
  { id: 'apeiron', gravity: 3.5, group: 3, ready: false },
  { id: 'tonitrus', gravity: 4, group: 3, ready: false },
  { id: 'antimatter', gravity: null, group: 4, ready: false },
  { id: 'akashic', gravity: null, group: 5, ready: false },
];

export const PLANET_BY_ID = Object.fromEntries(PLANETS.map((p) => [p.id, p])) as Record<PlanetId, PlanetDef>;

/** DLC のセーブ（DLC が無効でも項目はそのまま持ち歩く） */
export interface CosmicState {
  /** 今いる惑星 */
  planet: PlanetId;
  /** 惑星ごとの最大到達深度（地球は本編の「全周回で最も深く到達した深度」を使うので入れない） */
  records: Partial<Record<PlanetId, number>>;
  /** 使った REMNANT（持っている数 = 最大到達深度から手に入った数 − 使った数） */
  remnantSpent: number;
  /** 買った STARSHIP の強化の id */
  starship: string[];
  /** 今の CHAOS */
  chaos: number;
  /** この惑星で持っている CALAMITY の id */
  calamities: string[];
  /** 発動中の CALAMITY の残り秒数 */
  active: Record<string, number>;
  /** 行ったことのある惑星（地球を除く） */
  visited: PlanetId[];
  /** 文明を滅ぼした惑星 */
  destroyed: PlanetId[];
  /** 暗転ストーリーを見たか（EDEN に初めて着いたとき） */
  story: { eden: boolean };
  /** STARSHIP を強化せずに EDEN へ出発しようとしたときの警告を見たか（一度だけ出す） */
  warnedStarship: boolean;
  /** まだ選んでいない CALAMITY のピックの候補（ピック画面を閉じずに再読み込みしても、なくならないようにする） */
  pick: string[] | null;
  /** EDEN の最初の訪問か（ピックの候補を固定する。CALAMITY のチュートリアル） */
  tutorial: boolean;
  /** CALAMITY を一度でも発動したか（最初の発動へ誘導する光を消す） */
  activated: boolean;
  /** 原始星の育ち具合（効果時間が続くあいだは、ステージをまたいで残す） */
  protostar: { hits: number; log: number };
}

export function newCosmicState(): CosmicState {
  return {
    planet: 'earth', records: {}, remnantSpent: 0, starship: [], chaos: 0, calamities: [], active: {}, visited: [], destroyed: [],
    story: { eden: false }, warnedStarship: false, pick: null, tutorial: false, activated: false, protostar: { hits: 0, log: 0 },
  };
}

/** 古いセーブ（項目がない・足りない）を読むとき。知らない惑星は地球に戻す */
export function mergeCosmic(base: CosmicState, parsed: Partial<CosmicState> | undefined): CosmicState {
  if (!parsed || typeof parsed !== 'object') return base;
  const list = <T>(v: unknown, fallback: T[]): T[] => (Array.isArray(v) ? (v as T[]) : fallback);
  const known = (id: unknown): id is PlanetId => typeof id === 'string' && id in PLANET_BY_ID;
  return {
    ...base,
    ...parsed,
    planet: known(parsed.planet) ? parsed.planet : 'earth',
    records: { ...(parsed.records ?? {}) },
    remnantSpent: typeof parsed.remnantSpent === 'number' ? parsed.remnantSpent : 0,
    starship: list(parsed.starship, []),
    chaos: typeof parsed.chaos === 'number' ? parsed.chaos : 0,
    calamities: list(parsed.calamities, []),
    active: { ...(parsed.active ?? {}) },
    visited: list<PlanetId>(parsed.visited, []).filter(known),
    destroyed: list<PlanetId>(parsed.destroyed, []).filter(known),
    story: { ...base.story, ...(parsed.story ?? {}) },
    warnedStarship: parsed.warnedStarship === true,
    pick: Array.isArray(parsed.pick) && parsed.pick.length > 0 ? parsed.pick.filter((x) => typeof x === 'string') : null,
    tutorial: parsed.tutorial === true,
    activated: parsed.activated === true,
    protostar: {
      hits: Number.isFinite(parsed.protostar?.hits) ? parsed.protostar!.hits : 0,
      log: Number.isFinite(parsed.protostar?.log) ? parsed.protostar!.log : 0,
    },
  };
}

/** 惑星の重力（DLC が無効なら、いつも1G） */
export function planetGravity(planet: PlanetId): number {
  if (!COSMIC_ENABLED) return 1;
  return Math.max(1, PLANET_BY_ID[planet]?.gravity ?? 1);
}

/**
 * 今の重力。セーブを読んだときと惑星を移ったときに syncGravity で合わせる。
 * ほかのファイルから読むだけにして、循環した import を避けるため save.ts は import しない
 */
export const cosmic = { gravity: 1, offEarth: false };

export function syncGravity(state: CosmicState): void {
  cosmic.gravity = planetGravity(state.planet);
  // 地球の外では、圧縮の新しい決まり（増殖数が1を下回ったら0・衝突ごとの威力上昇 ×10）を使う
  cosmic.offEarth = state.planet !== 'earth';
}
