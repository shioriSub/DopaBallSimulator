/**
 * セーブデータ。ブラウザの localStorage に保存する。
 * 保存できない環境（プライベートウィンドウなど）でも、ゲーム自体は動くようにする。
 */
import { ADDON_VALUES_VERSION, INVENTORY_CAP, migrateItems, START_SLOTS, type AddonId, type AddonItem } from './addons';
import { newMissionState, type MissionState } from './missions';
import { newPrestigeState, type PrestigeState } from './prestige';
import { emptyLevels, type Levels } from './upgrades';

/** 数値の調整で古いセーブと釣り合わなくなったため v2 に切り替えた（v1 は読み込まない） */
const KEY = 'dopaball.save.v2';

export interface Settings {
  autoAdvance: boolean;
  /** 0〜1 */
  volume: number;
  shake: boolean;
  flash: boolean;
  /** プレステージミッションを始める前に確認を出すか */
  pmWarn: boolean;
}

export interface SaveData {
  version: 1;
  data: number;
  depth: number;
  maxDepth: number;
  levels: Levels;
  settings: Settings;
  stats: {
    totalData: number; layersBroken: number; clears: number; addonDrops: number; merges: number; crits: number;
    /** 手に入れたアドオンの数（ドロップ・合成・ミッションの報酬） */
    addonsGot: number;
    /** 手に入れたアドオンの最も高いレア度（-1 = まだない） */
    bestRarity: number;
    /** 1つのステージで同時にいたボールの最大数 */
    maxBalls: number;
    /** 合成で作ったアドオンの最も高いレア度（-1 = まだない） */
    bestMergedRarity: number;
    /** 1つのステージで出た過剰複製の最大数 */
    maxOverflow: number;
    /** ダブルクリティカルの回数 */
    doubleCrits: number;
  };
  /** 達成した実績の id */
  achievements: string[];
  addons: AddonState;
  /** ミッションが解放されたか（実績2行目の報酬） */
  missionsUnlocked: boolean;
  missions: MissionState;
  /** プレステージが解放されたか（実績8行目の報酬） */
  prestigeUnlocked: boolean;
  prestige: PrestigeState;
}

export interface AddonState {
  /** アドオンの機能が解放されたか（実績1行目の報酬） */
  unlocked: boolean;
  /** 持っているアドオンすべて（装備中のものも含む） */
  items: AddonItem[];
  /** 装備スロット（アドオンの uid、空きは null） */
  equipped: (number | null)[];
  fragments: number;
  nextUid: number;
  /** 解放されたことを知らせるため、アドオンのタブを光らせるか */
  glow: boolean;
  /** アドオンの数値の版（表を変えたときに持ち物の値を合わせるため） */
  valuesVersion: number;
  /** インベントリ（装備していないもの）の容量 */
  capacity: number;
  /** 自動合成（実績5行目で解放）。upTo 以下のレア度を3つそろったら合成する */
  autoMerge: { on: boolean; upTo: number };
  /** 一度でも手に入れたアドオンの種類（図鑑） */
  discovered: AddonId[];
}

export function newAddonState(): AddonState {
  return { unlocked: false, items: [], equipped: Array(START_SLOTS).fill(null), fragments: 0, nextUid: 1, glow: false, valuesVersion: ADDON_VALUES_VERSION, capacity: INVENTORY_CAP, autoMerge: { on: true, upTo: 2 }, discovered: [] };
}

export function newSave(): SaveData {
  return {
    version: 1,
    data: 0,
    depth: 1,
    maxDepth: 1,
    levels: emptyLevels(),
    settings: { autoAdvance: true, volume: 0.7, shake: true, flash: true, pmWarn: true },
    stats: { totalData: 0, layersBroken: 0, clears: 0, addonDrops: 0, merges: 0, crits: 0, addonsGot: 0, bestRarity: -1, bestMergedRarity: -1, maxBalls: 0, maxOverflow: 0, doubleCrits: 0 },
    achievements: [],
    addons: newAddonState(),
    missionsUnlocked: false,
    missions: newMissionState(),
    prestigeUnlocked: false,
    prestige: newPrestigeState(),
  };
}

export function loadSave(): SaveData {
  const base = newSave();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const save: SaveData = {
      ...base,
      ...parsed,
      levels: { ...base.levels, ...(parsed.levels ?? {}) },
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      stats: { ...base.stats, ...(parsed.stats ?? {}) },
      prestige: { ...base.prestige, ...(parsed.prestige ?? {}) },
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      addons: migrateAddons({ ...base.addons, ...(parsed.addons ?? {}) }, parsed.addons?.valuesVersion ?? 1),
      missions: {
        ...base.missions, ...(parsed.missions ?? {}),
        cleared: { ...base.missions.cleared, ...(parsed.missions?.cleared ?? {}) },
      },
      version: 1,
    };
    // 記録を追加する前のセーブは、持ち物から埋める
    if (parsed.stats?.addonsGot === undefined) save.stats.addonsGot = save.stats.addonDrops + save.stats.merges;
    if (parsed.stats?.bestRarity === undefined) save.stats.bestRarity = Math.max(-1, ...save.addons.items.map((i) => i.rarity));
    // 図鑑: 今持っているものは入手済みにする
    if (!Array.isArray(save.addons.discovered)) save.addons.discovered = [];
    for (const i of save.addons.items) if (!save.addons.discovered.includes(i.id)) save.addons.discovered.push(i.id);
    return save;
  } catch {
    return base;
  }
}

function migrateAddons(st: AddonState, from: number): AddonState {
  migrateItems(st.items, from);
  st.valuesVersion = ADDON_VALUES_VERSION;
  return st;
}

export function writeSave(save: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // 保存できなくてもゲームは続ける
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 何もしない
  }
}
