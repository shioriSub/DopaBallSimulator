/**
 * 実績。難しさ順に1行5個ずつ並べ、1行そろえると強力な恩恵が得られる。
 * 達成した実績はプレステージやアセンションでもリセットされない（今後追加）。
 */
import type { Mods } from './mods';
import type { SaveData } from './save';
import { ADDONS } from './addons';
import { UPGRADES } from './upgrades';

export interface AchievementDef {
  id: string;
  row: number;
  name: string;
  desc: string;
  /** 1つずつの小さな報酬 */
  reward: Partial<Mods>;
  rewardText: string;
  check(s: SaveData): boolean;
  /** 進み具合の表示（数で数えられるものだけ） */
  progress?(s: SaveData): [number, number];
}

export interface RowDef {
  row: number;
  rewardText: string;
}

const row1Reward = { reward: { powerPct: 0.05 }, rewardText: 'ボール威力 +5%' };
const row2Reward = { reward: { dataPct: 0.05 }, rewardText: '獲得データ量 +5%' };
const row3Reward = { reward: { critChance: 0.01 }, rewardText: 'クリティカル率 +1%' };
const row4Reward = { reward: { hitGainPct: 0.1 }, rewardText: '衝突ごとの威力上昇 +10%' };
const missionsCleared = (s: SaveData) => Object.values(s.missions.cleared);
const row5Reward = { reward: { traceRedPct: 0.02 }, rewardText: '逆探知速度 -2%' };
const row6Reward = { reward: { powerPct: 0.1 }, rewardText: 'ボール威力 +10%' };
const clearedCount = (s: SaveData) => missionsCleared(s).filter((c) => c >= 1).length;
/** 累計データ 1 GB / 1 TB（1KB = 1,000B） */
const GIGABYTE = 1e9;
const TERABYTE = 1e12;
/** 累計データ 100 PB */
const PETABYTE_100 = 1e17;
const row7Reward = { reward: { doubleCrit: 0.01 }, rewardText: 'ダブルクリティカル率 +1%' };
const row8Reward = { reward: { dataPct: 0.1 }, rewardText: '獲得データ量 +10%' };
const row9Reward = { reward: { keyPct: 0.05 }, rewardText: 'もらえるキー +5%' };
/** キーで買う強化のうち、買ったマスの数（prestige.ts を import すると循環するのでここで数える） */
const nodesBought = (s: SaveData) => Object.values(s.prestige.nodes).filter((v) => (v ?? 0) > 0).length;
const levelsCleared = (s: SaveData) => missionsCleared(s).reduce((a, b) => a + b, 0);

export const ACHIEVEMENTS: AchievementDef[] = [
  // 1行目: 深度20を突破するまでに自然にそろう
  {
    id: 'first_contact', row: 0, name: 'FIRST CONTACT', desc: '深度1をクリアする', ...row1Reward,
    check: (s) => s.maxDepth >= 2,
  },
  {
    id: 'breacher', row: 0, name: 'BREACHER', desc: 'ファイアウォールを累計100枚破壊する', ...row1Reward,
    check: (s) => s.stats.layersBroken >= 100, progress: (s) => [s.stats.layersBroken, 100],
  },
  {
    id: 'kilobyte', row: 0, name: 'KILOBYTE', desc: 'データを累計 1 KB 獲得する', ...row1Reward,
    check: (s) => s.stats.totalData >= 1000, progress: (s) => [s.stats.totalData, 1000],
  },
  {
    id: 'tuned_up', row: 0, name: 'TUNED UP', desc: 'いずれかの強化を Lv.10 にする', ...row1Reward,
    // 内部のレベルは 0 から数えるので、Lv.10 は 9
    check: (s) => UPGRADES.some((u) => s.levels[u.id] >= 9),
    progress: (s) => [Math.max(...UPGRADES.map((u) => s.levels[u.id])) + 1, 10],
  },
  {
    id: 'gatekeeper', row: 0, name: 'GATEKEEPER DOWN', desc: '深度20（初めてのボス）をクリアする', ...row1Reward,
    check: (s) => s.maxDepth >= 21,
  },
  // 2行目: 深度40までの目標
  {
    id: 'loot_drop', row: 1, name: 'LOOT DROP', desc: 'ステージクリアでアドオンを初めて入手する', ...row2Reward,
    check: (s) => s.stats.addonDrops >= 1,
  },
  {
    id: 'compiler', row: 1, name: 'COMPILER', desc: 'アドオンを初めて合成する', ...row2Reward,
    check: (s) => s.stats.merges >= 1,
  },
  {
    id: 'deep_dive', row: 1, name: 'DEEP DIVE', desc: '深度30に到達する', ...row2Reward,
    check: (s) => s.maxDepth >= 30,
  },
  {
    id: 'wall_crusher', row: 1, name: 'WALL CRUSHER', desc: 'ファイアウォールを累計1,000枚破壊する', ...row2Reward,
    check: (s) => s.stats.layersBroken >= 1000, progress: (s) => [s.stats.layersBroken, 1000],
  },
  {
    id: 'double_gate', row: 1, name: 'DOUBLE GATE', desc: '深度40（2体目のボス）をクリアする', ...row2Reward,
    check: (s) => s.maxDepth >= 41,
  },
  // 3行目: 深度50前後までの目標
  {
    id: 'side_quest', row: 2, name: 'SIDE QUEST', desc: 'ミッションを初めてクリアする', ...row3Reward,
    check: (s) => missionsCleared(s).some((c) => c >= 1),
  },
  {
    id: 'critical_mass', row: 2, name: 'CRITICAL MASS', desc: 'クリティカルを累計10,000回出す', ...row3Reward,
    check: (s) => s.stats.crits >= 10000, progress: (s) => [s.stats.crits, 10000],
  },
  {
    id: 'half_century', row: 2, name: 'HALF CENTURY', desc: '深度50に到達する', ...row3Reward,
    check: (s) => s.maxDepth >= 50,
  },
  {
    id: 'gigabyte', row: 2, name: 'GIGABYTE', desc: 'データを累計 1 GB 獲得する', ...row3Reward,
    check: (s) => s.stats.totalData >= GIGABYTE, progress: (s) => [s.stats.totalData, GIGABYTE],
  },
  {
    id: 'collector', row: 2, name: 'COLLECTOR', desc: 'アドオンを累計50個入手する（ドロップ・合成・ミッション）', ...row3Reward,
    check: (s) => s.stats.addonsGot >= 50, progress: (s) => [s.stats.addonsGot, 50],
  },
  // 4行目: 深度60までの目標
  {
    id: 'all_rounder', row: 3, name: 'ALL ROUNDER', desc: 'レベル1のミッションを3種類クリアする', ...row4Reward,
    check: (s) => clearedCount(s) >= 3,
    progress: (s) => [Math.min(3, clearedCount(s)), 3],
  },
  {
    id: 'hardened', row: 3, name: 'HARDENED', desc: 'いずれかのミッションをレベル3でクリアする', ...row4Reward,
    check: (s) => missionsCleared(s).some((c) => c >= 3),
  },
  {
    id: 'legend', row: 3, name: 'LEGEND', desc: 'LEGENDARY のアドオンを入手する', ...row4Reward,
    check: (s) => s.stats.bestRarity >= 3,
  },
  {
    id: 'full_capacity', row: 3, name: 'FULL CAPACITY', desc: 'ボールを同時に500個にする', ...row4Reward,
    check: (s) => s.stats.maxBalls >= 500, progress: (s) => [s.stats.maxBalls, 500],
  },
  {
    id: 'triple_gate', row: 3, name: 'TRIPLE GATE', desc: '深度60（3体目のボス）をクリアする', ...row4Reward,
    check: (s) => s.maxDepth >= 61,
  },
  // 5行目: 深度70前後までの目標
  {
    id: 'new_frontier', row: 4, name: 'NEW FRONTIER', desc: '深度61に到達する', ...row5Reward,
    check: (s) => s.maxDepth >= 61,
  },
  {
    id: 'new_routes', row: 4, name: 'NEW ROUTES', desc: 'BANDWIDTH CAP と ENCRYPTION をどちらもレベル1でクリアする', ...row5Reward,
    check: (s) => s.missions.cleared.bandwidth >= 1 && s.missions.cleared.encryption >= 1,
  },
  {
    id: 'spillover', row: 4, name: 'SPILLOVER', desc: '1つのステージで過剰複製を2,000個出す', ...row5Reward,
    check: (s) => s.stats.maxOverflow >= 2000, progress: (s) => [s.stats.maxOverflow, 2000],
  },
  {
    id: 'terabyte', row: 4, name: 'TERABYTE', desc: 'データを累計 1 TB 獲得する', ...row5Reward,
    check: (s) => s.stats.totalData >= TERABYTE, progress: (s) => [s.stats.totalData, TERABYTE],
  },
  {
    id: 'seventy', row: 4, name: 'SEVENTY', desc: '深度70に到達する', ...row5Reward,
    check: (s) => s.maxDepth >= 70,
  },
  // 6行目: 深度80までの目標
  {
    id: 'specialist', row: 5, name: 'SPECIALIST', desc: 'いずれかのミッションをレベル5でクリアする', ...row6Reward,
    check: (s) => missionsCleared(s).some((c) => c >= 5),
  },
  {
    // ミッションの報酬でもらえる ZERO-DAY では達成しない
    id: 'zero_day', row: 5, name: 'ZERO-DAY', desc: '合成で ZERO-DAY のアドオンを作る', ...row6Reward,
    check: (s) => s.stats.bestMergedRarity >= 4,
  },
  {
    id: 'full_house', row: 5, name: 'FULL HOUSE', desc: '装備スロットのすべてに LEGENDARY 以上のアドオンを装備する', ...row6Reward,
    check: (s) => s.addons.equipped.every((u) => (s.addons.items.find((i) => i.uid === u)?.rarity ?? -1) >= 3),
  },
  {
    id: 'critical_storm', row: 5, name: 'CRITICAL STORM', desc: 'クリティカルを累計1,000,000回出す', ...row6Reward,
    check: (s) => s.stats.crits >= 1e6, progress: (s) => [s.stats.crits, 1e6],
  },
  {
    id: 'quad_gate', row: 5, name: 'QUAD GATE', desc: '深度80（4体目のボス）をクリアする', ...row6Reward,
    check: (s) => s.maxDepth >= 81,
  },
  // 7行目: 深度90前後までの目標
  {
    id: 'deep_web', row: 6, name: 'DEEP WEB', desc: '深度81に到達する', ...row7Reward,
    check: (s) => s.maxDepth >= 81,
  },
  {
    id: 'back_doors', row: 6, name: 'BACK DOORS', desc: 'TIME BOMB と LOCKDOWN をどちらもレベル1でクリアする', ...row7Reward,
    check: (s) => s.missions.cleared.timebomb >= 1 && s.missions.cleared.lockdown >= 1,
  },
  {
    id: 'hoarder', row: 6, name: 'HOARDER', desc: 'アドオンを累計200個入手する', ...row7Reward,
    check: (s) => s.stats.addonsGot >= 200, progress: (s) => [s.stats.addonsGot, 200],
  },
  {
    id: 'veteran', row: 6, name: 'VETERAN', desc: 'ミッションのレベルを合計15個クリアする', ...row7Reward,
    check: (s) => levelsCleared(s) >= 15, progress: (s) => [levelsCleared(s), 15],
  },
  {
    id: 'double_trouble', row: 6, name: 'DOUBLE TROUBLE', desc: 'ダブルクリティカルを累計10,000回出す', ...row7Reward,
    check: (s) => s.stats.doubleCrits >= 10000, progress: (s) => [s.stats.doubleCrits, 10000],
  },
  // 8行目: 深度100までの目標
  {
    id: 'triple_threat', row: 7, name: 'TRIPLE THREAT', desc: '3種類のミッションをレベル5でクリアする', ...row8Reward,
    check: (s) => missionsCleared(s).filter((c) => c >= 5).length >= 3,
    progress: (s) => [missionsCleared(s).filter((c) => c >= 5).length, 3],
  },
  {
    id: 'petabyte', row: 7, name: 'PETABYTE', desc: 'データを累計 100 PB 獲得する', ...row8Reward,
    check: (s) => s.stats.totalData >= PETABYTE_100, progress: (s) => [s.stats.totalData, PETABYTE_100],
  },
  {
    id: 'master_compiler', row: 7, name: 'MASTER COMPILER', desc: 'アドオンを累計50回合成する（自動合成も含む）', ...row8Reward,
    check: (s) => s.stats.merges >= 50, progress: (s) => [s.stats.merges, 50],
  },
  {
    id: 'arsenal', row: 7, name: 'ARSENAL', desc: `${ADDONS.length}種類のアドオンをすべて一度は入手する`, ...row8Reward,
    check: (s) => ADDONS.every((a) => s.addons.discovered.includes(a.id)),
    progress: (s) => [ADDONS.filter((a) => s.addons.discovered.includes(a.id)).length, ADDONS.length],
  },
  {
    id: 'century', row: 7, name: 'CENTURY', desc: '深度100（5体目のボス）をクリアする', ...row8Reward,
    check: (s) => s.maxDepth >= 101,
  },
  // 9行目: プレステージを2回しないとそろわない
  {
    id: 'reboot', row: 8, name: 'REBOOT', desc: 'プレステージを1回する', ...row9Reward,
    check: (s) => s.prestige.count >= 1,
  },
  {
    id: 'second_wave', row: 8, name: 'SECOND WAVE', desc: 'プレステージを2回する', ...row9Reward,
    check: (s) => s.prestige.count >= 2, progress: (s) => [s.prestige.count, 2],
  },
  {
    id: 'keyring', row: 8, name: 'KEYRING', desc: 'キーを累計30個手に入れる', ...row9Reward,
    check: (s) => s.prestige.keysTotal >= 30, progress: (s) => [s.prestige.keysTotal, 30],
  },
  {
    id: 'grid_lock', row: 8, name: 'GRID LOCK', desc: 'キーで買う強化を4つ買う', ...row9Reward,
    check: (s) => nodesBought(s) >= 4, progress: (s) => [nodesBought(s), 4],
  },
  {
    id: 'deeper_still', row: 8, name: 'DEEPER STILL', desc: '深度110に到達する', ...row9Reward,
    check: (s) => s.maxDepth >= 110,
  },
];

export const ROWS: RowDef[] = [
  { row: 0, rewardText: 'アドオンの機能を解放' },
  { row: 1, rewardText: 'ミッションを解放' },
  { row: 2, rewardText: 'アドオンの装備スロット +1（4つ目）' },
  { row: 3, rewardText: 'アドオンのインベントリ +10個' },
  { row: 4, rewardText: 'アドオンの自動合成を解放' },
  { row: 5, rewardText: 'アドオンのインベントリ +10個' },
  { row: 6, rewardText: 'アドオンの装備スロット +1（5つ目）' },
  { row: 7, rewardText: 'プレステージを解放' },
  { row: 8, rewardText: 'プレステージミッションを解放' },
];

export function rowDone(s: SaveData, row: number): boolean {
  return ACHIEVEMENTS.filter((a) => a.row === row).every((a) => s.achievements.includes(a.id));
}

/** 新しく達成した実績を記録して返す */
export function checkAchievements(s: SaveData): AchievementDef[] {
  const got: AchievementDef[] = [];
  for (const a of ACHIEVEMENTS) {
    if (!s.achievements.includes(a.id) && a.check(s)) {
      s.achievements.push(a.id);
      got.push(a);
    }
  }
  return got;
}
