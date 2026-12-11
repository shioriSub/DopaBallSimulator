/**
 * セーブデータ。ブラウザの localStorage に保存する。
 * 保存できない環境（プライベートウィンドウなど）でも、ゲーム自体は動くようにする。
 */
import { Decimal, toBig, ZERO } from './big';
import { ADDON_VALUES_VERSION, INVENTORY_CAP, migrateItems, START_SLOTS, type AddonId, type AddonItem } from './addons';
import { newMissionState, type MissionState } from './missions';
import { newPrestigeState, type PrestigeState } from './prestige';
import { mergeSingularity, newSingularityState, type SingularityState } from './singularity';
import { emptyLevels, type Levels } from './upgrades';

/** 数値の調整で古いセーブと釣り合わなくなったため v2 に切り替えた（v1 は読み込まない） */
const KEY = 'dopaball.save.v2';

export interface Settings {
  autoAdvance: boolean;
  /** 0〜1 */
  volume: number;
  shake: boolean;
  flash: boolean;
  /** 実績以外の通知（アドオンの入手・合成・ミッションクリアなど）を出すか */
  otherToasts: boolean;
  /** 実績 BACKLOG の報酬（10分ごとに通常ミッションを自動でクリア）を使うか */
  backlogAuto: boolean;
  /** 確認メッセージを出すか（オプションの下のほうでまとめて切り替える） */
  /** LEGENDARY 以上のアドオンを分解するとき */
  warnDismantle: boolean;
  /** アップデート中のアドオンを取り出すとき */
  warnTakeUpdate: boolean;
  /** プレステージ・プレステージミッションの開始 */
  warnPrestige: boolean;
  /** シンギュラリティ・シンギュラリティミッションの開始 */
  warnSingularity: boolean;
  /** プロンプト・オートマトンのリセット */
  warnReset: boolean;
}

export interface SaveData {
  version: 1;
  /** 所持データ（大きな数。セーブには文字列で入る） */
  data: Decimal;
  depth: number;
  maxDepth: number;
  levels: Levels;
  settings: Settings;
  stats: {
    totalData: Decimal; layersBroken: number; clears: number; addonDrops: number; merges: number; crits: number;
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
    /** 1回のプレステージでもらった最大のキー（JACKPOT） */
    bestKeyGain: number;
    /** 前のプレステージから300秒以内にプレステージしたことがあるか（AUTOPILOT） */
    autopilot: boolean;
    /** 今のシンギュラリティミッション中に買ったプレステージスキルの数（WARM START。ミッションを始めると0に戻る） */
    smNodes: number;
    /** 今のシンギュラリティミッション中に初めてクリアした通常ミッションのレベルの数（LOADOUT。ミッションを始めると0に戻る） */
    smMissionClears: number;
    /** 手に入れたアップデート済み（+）のアドオンの最高のレア度（HOTFIX） */
    bestPlusRarity: number;
    /** QUARANTINE 中に1つのステージで出た過剰複製の最大数（CONTAINMENT BREACH） */
    quarantineOverflow: number;
    /** 今の周回で、シンギュラリティミッション中に自力で初めてクリアした通常ミッションのレベルの数（MANUAL OVERRIDE。プレステージなどで0に戻る） */
    smRunClears: number;
    /** ENTROPY 中のボールの威力（すべての倍率と指数をかけたあと）の最大値の log10（HEAT DEATH） */
    entropyPowerLog: number;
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
  /** シンギュラリティ（実績11行目で解放） */
  sing: SingularityState;
  /** 暗転ストーリーを見たか（最初の1回だけ流す） */
  story: { prestige: boolean; singularity: boolean };
  /** 新しく解放されたことを知らせるため、光らせるタブ（アドオンは addons.glow） */
  tabGlow: string[];
  /** 辞典に載った用語の id（一度載ったら消えない） */
  glossary: string[];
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
  return { unlocked: false, items: [], equipped: Array(START_SLOTS).fill(null), fragments: 0, nextUid: 1, glow: false, valuesVersion: ADDON_VALUES_VERSION, capacity: INVENTORY_CAP, autoMerge: { on: false, upTo: 2 }, discovered: [] };
}

export function newSave(): SaveData {
  return {
    version: 1,
    data: ZERO,
    depth: 1,
    maxDepth: 1,
    levels: emptyLevels(),
    settings: { autoAdvance: true, volume: 0.7, shake: true, flash: true, otherToasts: true, backlogAuto: true, warnDismantle: true, warnTakeUpdate: true, warnPrestige: true, warnSingularity: true, warnReset: true },
    stats: { totalData: ZERO, layersBroken: 0, clears: 0, addonDrops: 0, merges: 0, crits: 0, addonsGot: 0, bestRarity: -1, bestMergedRarity: -1, maxBalls: 0, maxOverflow: 0, doubleCrits: 0, bestKeyGain: 0, autopilot: false, smNodes: 0, smMissionClears: 0, bestPlusRarity: -1, quarantineOverflow: 0, smRunClears: 0, entropyPowerLog: 0 },
    achievements: [],
    addons: newAddonState(),
    missionsUnlocked: false,
    missions: newMissionState(),
    prestigeUnlocked: false,
    prestige: newPrestigeState(),
    sing: newSingularityState(),
    story: { prestige: false, singularity: false },
    tabGlow: [],
    glossary: [],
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
      sing: mergeSingularity(base.sing, parsed.sing),
      story: { ...base.story, ...(parsed.story ?? {}) },
      tabGlow: Array.isArray(parsed.tabGlow) ? parsed.tabGlow : [],
      glossary: Array.isArray(parsed.glossary) ? parsed.glossary : [],
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      addons: migrateAddons({ ...base.addons, ...(parsed.addons ?? {}) }, parsed.addons?.valuesVersion ?? 1),
      missions: {
        ...base.missions, ...(parsed.missions ?? {}),
        cleared: { ...base.missions.cleared, ...(parsed.missions?.cleared ?? {}) },
      },
      version: 1,
    };
    // 大きな数は文字列で保存している（前の版は number。∞ は null になっていたので 0 に戻す）
    // null は number のころに ∞ だったもの: number の上限（約 1.8e308）として読み込む
    const fromOld = (v: unknown) => (v === null ? new Decimal(Number.MAX_VALUE) : toBig(v));
    save.data = fromOld(parsed.data);
    save.stats.totalData = fromOld(parsed.stats?.totalData);
    // アップデート枠に入っているアドオンも、持ち物と同じように新しい表に合わせる
    for (const u of save.sing.updates) if (u) migrateItems([u.item], parsed.addons?.valuesVersion ?? 1);
    // 記録を追加する前のセーブは、持ち物から埋める
    if (parsed.stats?.addonsGot === undefined) save.stats.addonsGot = save.stats.addonDrops + save.stats.merges;
    // 前の「プレステージミッションの確認」（pmWarn）は、プレステージ・プレステージミッションの確認に引き継ぐ
    const oldSettings = parsed.settings as (Partial<Settings> & { pmWarn?: boolean }) | undefined;
    if (oldSettings?.pmWarn === false && oldSettings.warnPrestige === undefined) save.settings.warnPrestige = false;
    delete (save.settings as { pmWarn?: boolean }).pmWarn;
    if (parsed.stats?.bestPlusRarity === undefined) save.stats.bestPlusRarity = Math.max(-1, ...save.addons.items.filter((i) => i.plus).map((i) => i.rarity));
    if (parsed.stats?.bestRarity === undefined) save.stats.bestRarity = Math.max(-1, ...save.addons.items.map((i) => i.rarity));
    // 暗転ストーリーを入れる前のセーブ: もう実行したものは流さない
    if (parsed.story === undefined) {
      const sings = parsed.sing?.count ?? 0;
      save.story = { prestige: (parsed.prestige?.count ?? 0) > 0 || sings > 0, singularity: sings > 0 };
    }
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
  // Rowhammer は版10で Blueprint に置き換えた（図鑑も）
  st.discovered = (st.discovered ?? []).map((id) => ((id as string) === 'rowhammer' ? 'blueprint' : id));
  st.discovered = st.discovered.filter((id, i) => st.discovered.indexOf(id) === i);
  st.valuesVersion = ADDON_VALUES_VERSION;
  return st;
}

export function writeSave(save: SaveData): void {
  save.sing.lastSeen = Date.now();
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
