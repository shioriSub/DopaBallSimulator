/**
 * 大型DLC「COSMIC BREACH」: 惑星の移動・REMNANT・文明の滅亡。
 * 使うところは、必ず `if (COSMIC_ENABLED)` の中に置く。
 */
import { CHAOS_EDEN_BONUS, CHAOS_MAX, CIVILIZATION_DEPTH, REMNANT_DEPTH_STEP } from './config';
import { PLANET_BY_ID, PLANETS, syncGravity, type PlanetId } from './cosmic';
import { newSave, type SaveData } from './save';
import { freePick } from './calamity';

/** 今の周回で最も深く到達した深度（その惑星で今遊んでいる分） */
function currentBest(save: SaveData): number {
  return Math.max(save.maxDepth, save.prestige.bestDepth);
}

/**
 * 惑星の最大到達深度。今いる惑星は、今の周回の分も合わせる。
 * 地球は本編の「全周回で最も深く到達した深度」をそのまま使う（地球を出るときに records に残す）
 */
export function planetRecord(save: SaveData, id: PlanetId): number {
  const kept = save.cosmic.records[id] ?? 0;
  return save.cosmic.planet === id ? Math.max(kept, currentBest(save)) : kept;
}

/** 最大到達深度から手に入った REMNANT（100ごとに1つ） */
export function remnantFrom(depth: number): number {
  return Math.floor(depth / REMNANT_DEPTH_STEP);
}

/** これまでに手に入れた REMNANT の合計（同じ深度で何度も稼げないよう、惑星ごとの記録から数える） */
export function remnantEarned(save: SaveData): number {
  return PLANETS.reduce((sum, p) => sum + remnantFrom(planetRecord(save, p.id)), 0);
}

/** 持っている REMNANT */
export function remnantOwned(save: SaveData): number {
  return Math.max(0, remnantEarned(save) - save.cosmic.remnantSpent);
}

/** その惑星の文明を滅ぼしたか（地球はアポカリプス） */
export function isDestroyed(save: SaveData, id: PlanetId): boolean {
  return id === 'earth' ? save.sing.apocalypse : save.cosmic.destroyed.includes(id);
}

/** CHAOS の最大所持量 */
export function chaosMax(save: SaveData): number {
  return CHAOS_MAX + (save.cosmic.destroyed.includes('eden') ? CHAOS_EDEN_BONUS : 0);
}

/** 惑星が解放されているか。されていなければ、解放条件の種類を返す */
export function planetLock(save: SaveData, id: PlanetId): 'apocalypse' | 'eden' | 'later' | null {
  const g = PLANET_BY_ID[id].group;
  if (g === 0) return null;
  if (!save.sing.apocalypse) return 'apocalypse';
  if (g === 1) return null;
  if (g === 2) return isDestroyed(save, 'eden') ? null : 'eden';
  // 5つ目以降の解放条件はまだ決めていない
  return 'later';
}

/** 出発できるか（今いる惑星・解放されていない惑星・まだ作っていない惑星には行けない） */
export function canTravel(save: SaveData, id: PlanetId): boolean {
  return id !== save.cosmic.planet && !planetLock(save, id) && PLANET_BY_ID[id].ready;
}

/**
 * 惑星を移動する。シンギュラリティより前の進み具合も、シンギュラリティの層のものもすべてリセットする。
 * 残るもの: 実績・図鑑・辞典・統計の累計・オプションとテーマパック・REMNANT・STARSHIP・惑星ごとの最大到達深度
 * （一度開いたタブも鍵付きに戻さない。DOPA RUSH のタイマー、自動化などの切り替えの設定も残す）
 */
export function travelTo(save: SaveData, to: PlanetId): void {
  const from = save.cosmic.planet;
  const c = save.cosmic;
  c.records[from] = planetRecord(save, from);
  const fresh = newSave();
  const p = save.prestige;
  const sg = save.sing;
  const st = save.addons;
  Object.assign(save, {
    ...fresh,
    settings: save.settings,
    stats: { ...save.stats, smNodes: 0, smMissionClears: 0, smRunClears: 0 },
    achievements: save.achievements,
    missionsUnlocked: save.missionsUnlocked,
    prestigeUnlocked: save.prestigeUnlocked,
    story: save.story,
    tabGlow: save.tabGlow,
    glossary: save.glossary,
    rush: save.rush,
    cosmic: c,
  });
  // アドオン: 持ち物はなくなる。解放・図鑑・インベントリの容量・スロットの数・自動合成の設定は残す
  save.addons = {
    ...fresh.addons,
    unlocked: st.unlocked, discovered: st.discovered, capacity: st.capacity, autoMerge: st.autoMerge, nextUid: st.nextUid,
    equipped: st.equipped.map(() => null),
  };
  // 切り替えの設定は残す（機能そのものが使えるかは、それぞれの解放条件のまま）
  save.prestige = {
    ...fresh.prestige,
    compress: p.compress, compressLevel: p.compressLevel, autoBuy: p.autoBuy, autoPrestige: p.autoPrestige, autoPrestigeDepth: p.autoPrestigeDepth,
  };
  save.sing = {
    ...fresh.sing,
    presets: sg.presets, autoSing: sg.autoSing, autoToken: sg.autoToken, skillAuto: sg.skillAuto, autoUpdate: sg.autoUpdate,
    apocalypse: sg.apocalypse, lastSeen: sg.lastSeen,
  };
  // EDEN の最初の訪問だけ、CALAMITY のピックの候補を固定する（チュートリアル）
  c.tutorial = to === 'eden' && !c.visited.includes('eden');
  c.planet = to;
  if (to !== 'earth' && !c.visited.includes(to)) c.visited.push(to);
  // CALAMITY は惑星ごとに持ち直す。CHAOS は最大所持量の半分を持って着く（地球では使えない）
  c.calamities = [];
  c.active = {};
  c.protostar = { hits: 0, log: 0 };
  c.chaos = to === 'earth' ? 0 : Math.floor(chaosMax(save) / 2);
  // 着いたらすぐに、無料ピックをする（地球では CALAMITY が使えない）
  c.pick = freePick(save, 'arrival');
  syncGravity(c);
}

/** 今いる惑星の文明を、今滅ぼしたか（深度1000に初めて届いたとき true。地球はアポカリプスで扱う） */
export function checkDestroyed(save: SaveData): boolean {
  const id = save.cosmic.planet;
  if (id === 'earth' || save.cosmic.destroyed.includes(id) || save.maxDepth < CIVILIZATION_DEPTH) return false;
  save.cosmic.destroyed.push(id);
  return true;
}
