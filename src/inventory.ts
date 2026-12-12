/**
 * アドオンの持ち物の操作（入手・装備・分解・合成）と、効果の合計。
 */
import { ACHIEVEMENTS } from './achievements';
import {
  blueprintLeft, BLUEPRINT, compareItems, FRAGMENTS, fragmentsFor, itemMods, perks, makeItem, PLUS_FRAGMENT_COST, poolFor, rollRarity, ZERO_DAY,
  type AddonId, type AddonItem, type Rarity,
} from './addons';
import { clearedLevels, missionMods } from './missions';
import { pfx } from './pfx';
import { tr } from './i18n';
import { prestigeMods, prestigeMults } from './prestige';
import { addMods, emptyMods, type Mods } from './mods';
import type { AddonState, SaveData } from './save';
import { buildStats, type Stats } from './upgrades';

export function itemByUid(st: AddonState, uid: number): AddonItem | undefined {
  return st.items.find((i) => i.uid === uid);
}

export function isEquipped(st: AddonState, uid: number): boolean {
  return st.equipped.includes(uid);
}

/** 装備していないアドオン（インベントリ） */
export function inventory(st: AddonState): AddonItem[] {
  return st.items.filter((i) => !isEquipped(st, i.uid));
}

export function newItem(
  st: AddonState, id: AddonId, rarity: Rarity, rand: () => number, fixedRoll?: number, rollMin?: number, plus?: boolean,
): AddonItem {
  return makeItem(st.nextUid++, id, rarity, rand, fixedRoll, rollMin, plus);
}

/** 同じ種類の ZERO-DAY を持っているか（+ と通常は別のものとして数える。装備中も含む） */
export function hasZeroDayOf(st: AddonState, item: AddonItem): boolean {
  return st.items.some((i) => i.id === item.id && i.rarity === ZERO_DAY && !!i.plus === !!item.plus && i.uid !== item.uid);
}

/**
 * インベントリに入れる。満杯なら自動で分解してフラグメントにする。
 * dupZeroDay（オプション）なら、同じ種類の ZERO-DAY を持っているものもすぐに分解する
 */
export function addItem(st: AddonState, item: AddonItem, dupZeroDay = false): 'added' | 'dismantled' | 'duplicate' {
  if (dupZeroDay && hasZeroDayOf(st, item)) {
    st.fragments += fragmentsFor(item.rarity, !!item.plus);
    return 'duplicate';
  }
  if (inventory(st).length >= st.capacity) {
    st.fragments += fragmentsFor(item.rarity, !!item.plus);
    return 'dismantled';
  }
  st.items.push(item);
  return 'added';
}

/** ステージクリア時のドロップ抽選。落ちなければ null */
export function rollDrop(
  st: AddonState, depth: number, dropRate: number, rand: () => number, upgrade = 0,
): AddonItem | null {
  if (rand() >= dropRate) return null;
  const pool = poolFor(depth);
  const def = pool[Math.floor(rand() * pool.length)];
  let rarity = rollRarity(rand);
  // Keylogger: 一定の確率でレア度が1段階上がる
  if (upgrade > 0 && rarity < ZERO_DAY && rand() < upgrade) rarity = (rarity + 1) as Rarity;
  return newItem(st, def.id, rarity, rand);
}

/** スロットに装備する。すでに装備中のものを入れ替えることもできる。失敗したら理由を返す */
export function equip(st: AddonState, uid: number, slot: number): string | null {
  const item = itemByUid(st, uid);
  if (!item || slot < 0 || slot >= st.equipped.length || slot >= pfx.slotLimit) return tr('そのスロットには装備できません');
  const from = st.equipped.indexOf(uid);
  if (from === slot) return null;
  // 同じ名前のアドオンは2つ同時に装備できない（入れ替え先のものは除く）
  const dup = st.equipped.some((u, i) => u !== null && i !== slot && u !== uid && itemByUid(st, u)?.id === item.id);
  if (dup) return tr('同じアドオンは2つ同時に装備できません');
  const prev = st.equipped[slot];
  // スロット同士なら入れ替え。インベントリからなら、元のアドオンはインベントリに戻る（数は変わらない）
  if (from >= 0) st.equipped[from] = prev;
  else if (prev !== null) delete itemByUid(st, prev)?.worn;
  st.equipped[slot] = uid;
  return null;
}

export function unequip(st: AddonState, slot: number): string | null {
  if (st.equipped[slot] === null) return null;
  if (inventory(st).length >= st.capacity) return tr('インベントリがいっぱいで外せません');
  // DataMiner+ の上昇は外すと元に戻る
  const item = itemByUid(st, st.equipped[slot]!);
  if (item) delete item.worn;
  st.equipped[slot] = null;
  return null;
}

/** 分解してフラグメントにする（装備中は外してから） */
export function dismantle(st: AddonState, uid: number): number {
  const item = itemByUid(st, uid);
  if (!item || isEquipped(st, uid)) return 0;
  st.items = st.items.filter((i) => i.uid !== uid);
  const got = fragmentsFor(item.rarity, !!item.plus);
  st.fragments += got;
  return got;
}

/**
 * 指定したレア度以下の、装備していないものをまとめて分解する。
 * keepTimed（オプション）なら、効果時間が残っている時間制限つきのアドオン（Blueprint）は分解しない
 */
export function dismantleUpTo(st: AddonState, rarity: Rarity, keepTimed = false): { count: number; fragments: number } {
  let count = 0;
  let fragments = 0;
  for (const i of inventory(st)) {
    if (keepTimed && i.id === BLUEPRINT && blueprintLeft(i) > 0) continue;
    // + のアドオンは、まとめては分解しない
    if (i.rarity <= rarity && !i.plus) {
      fragments += dismantle(st, i.uid);
      count++;
    }
  }
  return { count, fragments };
}

/** 合成に使える仲間（装備していない、同じ種類・同じレア度のもの。自分を含む）。+ は + 同士でしか合成できない */
export function mergeGroup(st: AddonState, item: AddonItem): AddonItem[] {
  return inventory(st).filter((i) => i.id === item.id && i.rarity === item.rarity && !!i.plus === !!item.plus);
}

/** 合成で足りない1つ分を補うのに必要なフラグメント（分解で手に入る量の3倍） */
export const SUBSTITUTE_COST = FRAGMENTS.map((f) => f * 3);
/** リロール（数値と追加効果の抽選し直し）に必要なフラグメント（分解で手に入る量の2倍） */
export const REROLL_COST = FRAGMENTS.map((f) => f * 2);

/** 合成に足りない数と、それを補うのに必要なフラグメント */
export function substituteCost(st: AddonState, item: AddonItem): { missing: number; cost: number } {
  const missing = Math.max(0, 3 - mergeGroup(st, item).length);
  return { missing, cost: missing * SUBSTITUTE_COST[item.rarity] * (item.plus ? PLUS_FRAGMENT_COST : 1) };
}

/** リロールに必要なフラグメント（+ のアドオンは100倍） */
export function rerollCost(item: AddonItem): number {
  return REROLL_COST[item.rarity] * (item.plus ? PLUS_FRAGMENT_COST : 1);
}

/**
 * 同じもの3つを合成して、1つ上のレア度にする。数値は新しいレア度で抽選し直す。
 * substitute なら、足りない分をフラグメントで補う（ミッションの報酬で解放）。
 */
export function merge(st: AddonState, uid: number, rand: () => number, substitute = false): AddonItem | string {
  const item = itemByUid(st, uid);
  if (!item) return tr('アドオンが見つかりません');
  if (item.rarity >= ZERO_DAY) return tr('これ以上レア度は上がりません');
  if (isEquipped(st, uid)) return tr('装備中のアドオンは合成に使えません');
  const group = mergeGroup(st, item);
  if (group.length < 3) {
    if (!substitute) return tr('同じ種類・同じレア度のアドオンが3つ必要です');
    const { cost } = substituteCost(st, item);
    if (st.fragments < cost) return tr('フラグメントが足りません（{0} 必要）', cost);
    st.fragments -= cost;
  }
  const use = [item, ...group.filter((i) => i.uid !== uid).slice(0, 2)];
  st.items = st.items.filter((i) => !use.some((u) => u.uid === i.uid));
  // LOCKDOWN の報酬で、合成したときの数値のぶれの下限が上がる
  const made = newItem(st, item.id, (item.rarity + 1) as Rarity, rand, undefined, perks.mergeRollMin, !!item.plus);
  st.items.push(made);
  return made;
}

/** フラグメントを使って、数値と追加効果を抽選し直す（レア度と種類はそのまま。装備中でもよい） */
export function reroll(st: AddonState, uid: number, rand: () => number): AddonItem | string {
  const item = itemByUid(st, uid);
  if (!item) return tr('アドオンが見つかりません');
  const cost = rerollCost(item);
  if (st.fragments < cost) return tr('フラグメントが足りません（{0} 必要）', cost);
  st.fragments -= cost;
  // + かどうかはそのまま
  const made = makeItem(item.uid, item.id, item.rarity, rand, undefined, undefined, !!item.plus);
  item.main = made.main;
  item.extras = made.extras;
  return item;
}

/** アドオンを手に入れたときの記録（実績用） */
export function noteItem(save: SaveData, item: AddonItem, merged = false): void {
  save.stats.addonsGot++;
  save.stats.bestRarity = Math.max(save.stats.bestRarity, item.rarity);
  if (item.plus) save.stats.bestPlusRarity = Math.max(save.stats.bestPlusRarity, item.rarity);
  if (merged) save.stats.bestMergedRarity = Math.max(save.stats.bestMergedRarity, item.rarity);
  if (!save.addons.discovered.includes(item.id)) save.addons.discovered.push(item.id);
}

/**
 * ミッションの報酬の ZERO-DAY を渡す。同じ ZERO-DAY を持っていれば渡さず null を返す。
 * 報酬はインベントリが満杯でも必ず受け取れるようにする
 */
export function grantZeroDay(save: SaveData, id: AddonId, rand: () => number): AddonItem | null {
  const st = save.addons;
  if (st.items.some((i) => i.id === id && i.rarity === ZERO_DAY)) return null;
  const item = newItem(st, id, ZERO_DAY, rand);
  st.items.push(item);
  noteItem(save, item);
  return item;
}

/**
 * 自動合成: 装備していない同じ種類・同じレア度のものが3つそろっていたら合成する。
 * upTo 以下のレア度だけを使う。できたものがさらにそろえば続けて合成する。
 */
export function autoMerge(st: AddonState, upTo: number, rand: () => number): AddonItem[] {
  const made: AddonItem[] = [];
  for (let guard = 0; guard < 1000; guard++) {
    const inv = inventory(st);
    const base = inv
      .filter((i) => i.rarity <= upTo && i.rarity < ZERO_DAY)
      .sort((a, b) => a.rarity - b.rarity)
      .find((i) => mergeGroup(st, i).length >= 3);
    if (!base) break;
    const m = merge(st, base.uid, rand);
    if (typeof m === 'string') break;
    made.push(m);
  }
  return made;
}

/** インベントリを並べ替える（装備中のものはスロットに残る） */
export function sortItems(st: AddonState): void {
  st.items.sort(compareItems);
}

/** 効くスロット（THIN CLIENT の間は前のスロットだけ）の中身。空きは undefined */
function activeSlots(st: AddonState): (AddonItem | undefined)[] {
  return st.equipped.slice(0, pfx.slotLimit).map((u) => (u === null ? undefined : itemByUid(st, u)));
}

/**
 * 装備しているアドオンの効果の合計。
 * Blueprint は、効果時間が残っていれば左隣のスロットのアドオンの効果（追加効果と + の効果を含む。代償は重ねない）をコピーする。
 * 左隣が空き・Blueprint のときは何もしない
 */
export function equippedMods(st: AddonState): Mods {
  const m = emptyMods();
  const slots = activeSlots(st);
  slots.forEach((it, i) => {
    if (!it) return;
    if (it.id !== BLUEPRINT) {
      addMods(m, itemMods(it));
      return;
    }
    const left = i > 0 ? slots[i - 1] : undefined;
    if (left && left.id !== BLUEPRINT && blueprintLeft(it) > 0) addMods(m, itemMods(left, true));
  });
  return m;
}

/**
 * 装備しているアドオンの時間を進める（Blueprint の効果時間、DataMiner+ の上昇）。
 * 外したアドオンの DataMiner+ の上昇は元に戻す。効果が切れた Blueprint を返す
 */
export function tickEquipped(st: AddonState, dt: number): AddonItem[] {
  const ended: AddonItem[] = [];
  for (const it of activeSlots(st)) {
    if (!it) continue;
    if (it.id === 'miner' && it.plus) it.worn = (it.worn ?? 0) + dt;
    if (it.id !== BLUEPRINT || blueprintLeft(it) <= 0) continue;
    it.used = (it.used ?? 0) + dt;
    if (blueprintLeft(it) <= 0) ended.push(it);
  }
  for (const it of st.items) if (it.worn && !st.equipped.includes(it.uid)) delete it.worn;
  return ended;
}

/** 効果の合計（アドオンと実績を分けて返す） */
export function modsOf(save: SaveData): { addon: Mods; achievement: Mods; mission: Mods; prestige: Mods; total: Mods } {
  const addon = save.addons.unlocked ? equippedMods(save.addons) : emptyMods();
  const achievement = emptyMods();
  for (const a of ACHIEVEMENTS) if (save.achievements.includes(a.id)) addMods(achievement, a.reward);
  const mission = missionMods(save.missions);
  const prestige = prestigeMods(save);
  const total = addMods(addMods(addMods(addMods(emptyMods(), addon), achievement), mission), prestige);
  return { addon, achievement, mission, prestige, total };
}

export function currentStats(save: SaveData): Stats {
  return buildStats(save.levels, modsOf(save).total, save.maxDepth, clearedLevels(save.missions), save.data, prestigeMults(save));
}
