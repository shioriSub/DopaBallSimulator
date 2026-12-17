/**
 * 実績。難しさ順に1行5個ずつ並べ、1行そろえると強力な恩恵が得られる。
 * 達成した実績はプレステージやシンギュラリティでもリセットされない。
 * 12行目からは、1つずつに強い効果がつく（効果は singularity.ts などで実績の id を見て効かせる）。
 */
import type { Mods } from './mods';
import type { SaveData } from './save';
import { ADDONS } from './addons';
import { UPGRADES } from './upgrades';
import { tr } from './i18n';
import { COSMIC_ENABLED } from './features';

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

/** 大型DLC の実績が始まる行（0 から数える。画面では17行目） */
export const DLC_FIRST_ROW = 16;
/** 実績 BREAK INFINITY: ボールの威力 1.8e308 と、報酬（DOPA RUSH 中の獲得データ量の倍率） */
export const BREAK_INFINITY = 'break_infinity';
const BREAK_INFINITY_LOG = Math.log10(1.8) + 308;
export const BREAK_INFINITY_DATA = 10;
/** 実績 MASTER KEY: 1回のプレステージでもらうキー（100T） */
export const MASTER_KEY_KEYS = 1e14;
/** 実績 CONTAINMENT BREACH: QUARANTINE 中に1つのステージで出す過剰複製の数（2K） */
export const CONTAINMENT_OVERFLOW = 2000;
/** 実績 MANUAL OVERRIDE: 通常ミッションのレベルの総数（7種類 × レベル1〜5） */
export const ALL_MISSION_LEVELS = 35;
/** 実績 SCALING LAW: トークン1つごとのボール威力・獲得データ量の倍率 */
export const SCALING_LAW_MULT = 1.2;
/** 実績 WARM START: シンギュラリティミッション中に買うプレステージスキルの数 */
export const WARM_START_NODES = 7;
/** 実績 LOADOUT: シンギュラリティミッション中にクリアする通常ミッションの数 */
export const LOADOUT_CLEARS = 10;

const row1Reward = { reward: { powerPct: 0.05 }, rewardText: tr('ボール威力 +5%') };
const row2Reward = { reward: { dataPct: 0.05 }, rewardText: tr('獲得データ量 +5%') };
const row3Reward = { reward: { critChance: 0.01 }, rewardText: tr('クリティカル率 +1%') };
const row4Reward = { reward: { hitGainPct: 0.1 }, rewardText: tr('衝突ごとの威力上昇 +10%') };
const missionsCleared = (s: SaveData) => Object.values(s.missions.cleared);
const row5Reward = { reward: { traceRedPct: 0.02 }, rewardText: tr('逆探知速度 -2%') };
const row6Reward = { reward: { powerPct: 0.1 }, rewardText: tr('ボール威力 +10%') };
const clearedCount = (s: SaveData) => missionsCleared(s).filter((c) => c >= 1).length;
/** 累計データ 1 GB / 1 TB（1KB = 1,000B） */
const GIGABYTE = 1e9;
const TERABYTE = 1e12;
/** 累計データ 100 PB */
const PETABYTE_100 = 1e17;
const row7Reward = { reward: { doubleCrit: 0.01 }, rewardText: tr('ダブルクリティカル率 +1%') };
const row8Reward = { reward: { dataPct: 0.1 }, rewardText: tr('獲得データ量 +10%') };
const row9Reward = { reward: { keyPct: 0.05 }, rewardText: tr('もらえるキー +5%') };
/** キーで買う強化のうち、買ったマスの数（prestige.ts を import すると循環するのでここで数える） */
const nodesBought = (s: SaveData) => Object.values(s.prestige.nodes).filter((v) => (v ?? 0) > 0).length;
/** 図鑑に登録したアドオンの種類数 */
const discoveredCount = (s: SaveData) => ADDONS.filter((a) => s.addons.discovered.includes(a.id)).length;
const levelsCleared =(s: SaveData) => missionsCleared(s).reduce((a, b) => a + b, 0);
const row10Reward = { reward: { keyPct: 0.1 }, rewardText: tr('もらえるキー +10%') };
const row11Reward = { reward: { powerPct: 0.1 }, rewardText: tr('ボール威力 +10%') };
/** シンギュラリティミッションの記録（singularity.ts を import すると循環するのでここで読む） */
const best = (s: SaveData, id: 'entropy' | 'quarantine' | 'deadlock' | 'honeypot') => s.sing.best[id];
const bestMax = (s: SaveData) => Math.max(best(s, 'entropy'), best(s, 'quarantine'), best(s, 'deadlock'), best(s, 'honeypot'));
const bestSum = (s: SaveData) => best(s, 'entropy') + best(s, 'quarantine') + best(s, 'deadlock') + best(s, 'honeypot');
const SM_IDS = ['entropy', 'quarantine', 'deadlock', 'honeypot'] as const;
const bestMin = (s: SaveData) => Math.min(...SM_IDS.map((id) => best(s, id)));
/** SUPERINTELLIGENCE: すべてのシンギュラリティミッションで到達する深度 */
export const SUPER_DEPTH = 160;
/** MILLENNIUM: クリアする深度（2026-12-11 に「到達」から変更） */
export const MILLENNIUM_DEPTH = 1000;
/** MILLENNIUM: 深度1つごとに、ボール威力 ×これ（2026-12-17 に ×1,000 から変更） */
export const MILLENNIUM_POWER_PER_DEPTH = 1.02;
/** THE END: ボール威力 ×これ（2026-12-17 に ×1,000,000 → 深度1つごとに ×1.03 → ×100 に変更） */
export const THE_END_POWER = 100;
/** HEAT DEATH: 深度1つごとに、衝突ごとの威力上昇 ×これ（2026-12-17 に ×1,000 から変更） */
export const HEAT_DEATH_PER_DEPTH = 1.02;
/** OVERPRODUCTION: 深度1つごとに、獲得データ量 ×これ（2026-12-17 に ×1,000 から変更） */
export const OVERPRODUCTION_PER_DEPTH = 1.02;
/** TRICENTENNIAL: この深度をクリアする（2026-12-12 に500から変更） */
export const TRICENTENNIAL_DEPTH = 300;
/** MANUAL OVERRIDE で、シンギュラリティミッションを記録の何深度手前から始めるか */
export const SM_START_BACK = 50;
/** HEAT DEATH: ENTROPY 中のボールの威力（log10。1e35） */
export const HEAT_DEATH_LOG = 35;
/** OVERPRODUCTION: 1つのステージで出す過剰複製の数（5M。2026-12-10 に100Kから10M、2026-12-12 に5Mへ） */
export const OVERPRODUCTION = 5e6;
/** ZERO-DAY EXPLOIT: 装備する ZERO-DAY + の数 */
export const ZERO_DAY_PLUS_COUNT = 5;
/** 装備中の ZERO-DAY +（レア度4の + のアドオン）の数 */
const equippedZeroDayPlus = (s: SaveData) =>
  s.addons.equipped.filter((u) => s.addons.items.some((i) => i.uid === u && i.plus && i.rarity >= 4)).length;
const formatCount = (n: number) => (n >= 1e6 ? `${n / 1e6}M` : n >= 1000 ? `${n / 1000}K` : String(n));
/** シンギュラリティミッションの記録の実績 */
/** シンギュラリティミッションの表示名（id は deadlock のまま、名前は STARVATION） */
const SM_NAME = { entropy: 'ENTROPY', quarantine: 'QUARANTINE', deadlock: 'STARVATION', honeypot: 'HONEYPOT' } as const;
const smAch = (id: string, row: number, name: string, mission: 'entropy' | 'quarantine' | 'deadlock' | 'honeypot', depth: number, rewardText: string, reward: Partial<Mods> = {}): AchievementDef => ({
  id, row, name, desc: tr('シンギュラリティミッション {0} で深度{1}に到達する', SM_NAME[mission], depth), reward, rewardText,
  check: (s) => best(s, mission) >= depth, progress: (s) => [Math.min(depth, best(s, mission)), depth],
});

export const ACHIEVEMENTS: AchievementDef[] = [
  // 1行目: 深度20を突破するまでに自然にそろう
  {
    id: 'first_contact', row: 0, name: 'FIRST CONTACT', desc: tr('深度1をクリアする'), ...row1Reward,
    check: (s) => s.maxDepth >= 2,
  },
  {
    id: 'breacher', row: 0, name: 'BREACHER', desc: tr('ファイアウォールを累計100枚破壊する'), ...row1Reward,
    check: (s) => s.stats.layersBroken >= 100, progress: (s) => [s.stats.layersBroken, 100],
  },
  {
    id: 'kilobyte', row: 0, name: 'KILOBYTE', desc: tr('データを累計 1 KB 獲得する'), ...row1Reward,
    check: (s) => s.stats.totalData.gte(1000), progress: (s) => [Math.min(1000, s.stats.totalData.toNumber()), 1000],
  },
  {
    id: 'tuned_up', row: 0, name: 'TUNED UP', desc: tr('いずれかの強化を Lv.10 にする'), ...row1Reward,
    // 内部のレベルは 0 から数えるので、Lv.10 は 9
    check: (s) => UPGRADES.some((u) => s.levels[u.id] >= 9),
    progress: (s) => [Math.max(...UPGRADES.map((u) => s.levels[u.id])) + 1, 10],
  },
  {
    id: 'gatekeeper', row: 0, name: 'GATEKEEPER DOWN', desc: tr('深度20（初めてのボス）をクリアする'), ...row1Reward,
    check: (s) => s.maxDepth >= 21,
  },
  // 2行目: 深度40までの目標
  {
    id: 'loot_drop', row: 1, name: 'LOOT DROP', desc: tr('ステージクリアでアドオンを初めて入手する'), ...row2Reward,
    check: (s) => s.stats.addonDrops >= 1,
  },
  {
    id: 'compiler', row: 1, name: 'COMPILER', desc: tr('アドオンを初めて合成する'), ...row2Reward,
    check: (s) => s.stats.merges >= 1,
  },
  {
    id: 'deep_dive', row: 1, name: 'DEEP DIVE', desc: tr('深度30に到達する'), ...row2Reward,
    check: (s) => s.maxDepth >= 30,
  },
  {
    id: 'wall_crusher', row: 1, name: 'WALL CRUSHER', desc: tr('ファイアウォールを累計1,000枚破壊する'), ...row2Reward,
    check: (s) => s.stats.layersBroken >= 1000, progress: (s) => [s.stats.layersBroken, 1000],
  },
  {
    id: 'double_gate', row: 1, name: 'DOUBLE GATE', desc: tr('深度40（2体目のボス）をクリアする'), ...row2Reward,
    check: (s) => s.maxDepth >= 41,
  },
  // 3行目: 深度50前後までの目標
  {
    id: 'side_quest', row: 2, name: 'SIDE QUEST', desc: tr('ミッションを初めてクリアする'), ...row3Reward,
    check: (s) => missionsCleared(s).some((c) => c >= 1),
  },
  {
    id: 'critical_mass', row: 2, name: 'CRITICAL MASS', desc: tr('クリティカルを累計10,000回出す'), ...row3Reward,
    check: (s) => s.stats.crits >= 10000, progress: (s) => [s.stats.crits, 10000],
  },
  {
    id: 'half_century', row: 2, name: 'HALF CENTURY', desc: tr('深度50に到達する'), ...row3Reward,
    check: (s) => s.maxDepth >= 50,
  },
  {
    id: 'gigabyte', row: 2, name: 'GIGABYTE', desc: tr('データを累計 1 GB 獲得する'), ...row3Reward,
    check: (s) => s.stats.totalData.gte(GIGABYTE), progress: (s) => [Math.min(GIGABYTE, s.stats.totalData.toNumber()), GIGABYTE],
  },
  {
    id: 'collector', row: 2, name: 'COLLECTOR', desc: tr('アドオンを累計50個入手する（ドロップ・合成・ミッション）'), ...row3Reward,
    check: (s) => s.stats.addonsGot >= 50, progress: (s) => [s.stats.addonsGot, 50],
  },
  // 4行目: 深度60までの目標
  {
    id: 'all_rounder', row: 3, name: 'ALL ROUNDER', desc: tr('レベル1のミッションを3種類クリアする'), ...row4Reward,
    check: (s) => clearedCount(s) >= 3,
    progress: (s) => [Math.min(3, clearedCount(s)), 3],
  },
  {
    id: 'hardened', row: 3, name: 'HARDENED', desc: tr('いずれかのミッションをレベル3でクリアする'), ...row4Reward,
    check: (s) => missionsCleared(s).some((c) => c >= 3),
  },
  {
    id: 'legend', row: 3, name: 'LEGEND', desc: tr('LEGENDARY のアドオンを入手する'), ...row4Reward,
    check: (s) => s.stats.bestRarity >= 3,
  },
  {
    id: 'full_capacity', row: 3, name: 'FULL CAPACITY', desc: tr('ボールを同時に500個にする'), ...row4Reward,
    check: (s) => s.stats.maxBalls >= 500, progress: (s) => [s.stats.maxBalls, 500],
  },
  {
    id: 'triple_gate', row: 3, name: 'TRIPLE GATE', desc: tr('深度60（3体目のボス）をクリアする'), ...row4Reward,
    check: (s) => s.maxDepth >= 61,
  },
  // 5行目: 深度70前後までの目標
  {
    id: 'new_frontier', row: 4, name: 'INDEXER', desc: tr('12種類のアドオンを図鑑に登録する'), ...row5Reward,
    check: (s) => discoveredCount(s) >= 12, progress: (s) => [discoveredCount(s), 12],
  },
  {
    id: 'new_routes', row: 4, name: 'NEW ROUTES', desc: tr('ミッション BANDWIDTH CAP と ENCRYPTION をどちらもレベル1をクリアする'), ...row5Reward,
    check: (s) => s.missions.cleared.bandwidth >= 1 && s.missions.cleared.encryption >= 1,
  },
  {
    id: 'spillover', row: 4, name: 'SPILLOVER', desc: tr('1つのステージで過剰複製を2,000個出す'), ...row5Reward,
    check: (s) => s.stats.maxOverflow >= 2000, progress: (s) => [s.stats.maxOverflow, 2000],
  },
  {
    id: 'terabyte', row: 4, name: 'TERABYTE', desc: tr('データを累計 1 TB 獲得する'), ...row5Reward,
    check: (s) => s.stats.totalData.gte(TERABYTE), progress: (s) => [Math.min(TERABYTE, s.stats.totalData.toNumber()), TERABYTE],
  },
  {
    id: 'seventy', row: 4, name: 'SEVENTY', desc: tr('深度70に到達する'), ...row5Reward,
    check: (s) => s.maxDepth >= 70,
  },
  // 6行目: 深度80までの目標
  {
    id: 'specialist', row: 5, name: 'SPECIALIST', desc: tr('いずれかのミッションをレベル5でクリアする'), ...row6Reward,
    check: (s) => missionsCleared(s).some((c) => c >= 5),
  },
  {
    // ミッションの報酬でもらえる ZERO-DAY では達成しない
    id: 'zero_day', row: 5, name: 'ZERO-DAY', desc: tr('合成で ZERO-DAY のアドオンを作る'), ...row6Reward,
    check: (s) => s.stats.bestMergedRarity >= 4,
  },
  {
    id: 'full_house', row: 5, name: 'FULL HOUSE', desc: tr('装備スロットのすべてに LEGENDARY 以上のアドオンを装備する'), ...row6Reward,
    check: (s) => s.addons.equipped.every((u) => (s.addons.items.find((i) => i.uid === u)?.rarity ?? -1) >= 3),
  },
  {
    id: 'critical_storm', row: 5, name: 'CRITICAL STORM', desc: tr('クリティカルを累計500,000回出す'), ...row6Reward,
    check: (s) => s.stats.crits >= 5e5, progress: (s) => [s.stats.crits, 5e5],
  },
  {
    id: 'quad_gate', row: 5, name: 'QUAD GATE', desc: tr('深度80（4体目のボス）をクリアする'), ...row6Reward,
    check: (s) => s.maxDepth >= 81,
  },
  // 7行目: 深度90前後までの目標
  {
    id: 'deep_web', row: 6, name: 'SALVAGER', desc: tr('フラグメントを100所持する'), ...row7Reward,
    check: (s) => s.addons.fragments >= 100, progress: (s) => [Math.floor(s.addons.fragments), 100],
  },
  {
    id: 'back_doors', row: 6, name: 'BACK DOORS', desc: tr('ミッション TIME BOMB と LOCKDOWN をどちらもレベル1をクリアする'), ...row7Reward,
    check: (s) => s.missions.cleared.timebomb >= 1 && s.missions.cleared.lockdown >= 1,
  },
  {
    id: 'hoarder', row: 6, name: 'HOARDER', desc: tr('アドオンを累計200個入手する'), ...row7Reward,
    check: (s) => s.stats.addonsGot >= 200, progress: (s) => [s.stats.addonsGot, 200],
  },
  {
    id: 'veteran', row: 6, name: 'VETERAN', desc: tr('ミッションのレベルを合計15個クリアする'), ...row7Reward,
    check: (s) => levelsCleared(s) >= 15, progress: (s) => [levelsCleared(s), 15],
  },
  {
    id: 'double_trouble', row: 6, name: 'DOUBLE TROUBLE', desc: tr('ダブルクリティカルを累計10,000回出す'), ...row7Reward,
    check: (s) => s.stats.doubleCrits >= 10000, progress: (s) => [s.stats.doubleCrits, 10000],
  },
  // 8行目: 深度100までの目標
  {
    id: 'triple_threat', row: 7, name: 'TRIPLE THREAT', desc: tr('3種類のミッションをレベル5でクリアする'), ...row8Reward,
    check: (s) => missionsCleared(s).filter((c) => c >= 5).length >= 3,
    progress: (s) => [missionsCleared(s).filter((c) => c >= 5).length, 3],
  },
  {
    id: 'petabyte', row: 7, name: 'PETABYTE', desc: tr('データを累計 100 PB 獲得する'), ...row8Reward,
    check: (s) => s.stats.totalData.gte(PETABYTE_100), progress: (s) => [Math.min(PETABYTE_100, s.stats.totalData.toNumber()), PETABYTE_100],
  },
  {
    id: 'master_compiler', row: 7, name: 'MASTER COMPILER', desc: tr('アドオンを累計50回合成する（自動合成も含む）'), ...row8Reward,
    check: (s) => s.stats.merges >= 50, progress: (s) => [s.stats.merges, 50],
  },
  {
    id: 'arsenal', row: 7, name: 'ARSENAL', desc: tr('{0}種類のアドオンを図鑑に登録する', ADDONS.length), ...row8Reward,
    check: (s) => discoveredCount(s) >= ADDONS.length,
    progress: (s) => [discoveredCount(s), ADDONS.length],
  },
  {
    id: 'century', row: 7, name: 'CENTURY', desc: tr('深度100（5体目のボス）をクリアする'), ...row8Reward,
    check: (s) => s.maxDepth >= 101,
  },
  // 9行目: プレステージを2回しないとそろわない
  {
    id: 'reboot', row: 8, name: 'REBOOT', desc: tr('プレステージを1回する'), ...row9Reward,
    check: (s) => s.prestige.count >= 1,
  },
  {
    id: 'second_wave', row: 8, name: 'SECOND WAVE', desc: tr('プレステージを2回する'), ...row9Reward,
    check: (s) => s.prestige.count >= 2, progress: (s) => [s.prestige.count, 2],
  },
  {
    id: 'keyring', row: 8, name: 'KEYRING', desc: tr('キーを累計25個手に入れる'), ...row9Reward,
    check: (s) => s.prestige.keysTotal >= 25, progress: (s) => [s.prestige.keysTotal, 25],
  },
  {
    id: 'grid_lock', row: 8, name: 'GRID LOCK', desc: tr('キーで買う強化を4つ買う'), ...row9Reward,
    check: (s) => nodesBought(s) >= 4, progress: (s) => [nodesBought(s), 4],
  },
  {
    id: 'deeper_still', row: 8, name: 'DEEPER STILL', desc: tr('深度110に到達する'), ...row9Reward,
    check: (s) => s.maxDepth >= 110,
  },
  // 10行目: プレステージの中盤
  {
    id: 'reboot_loop', row: 9, name: 'REBOOT LOOP', desc: tr('プレステージを10回する'), ...row10Reward,
    check: (s) => s.prestige.count >= 10, progress: (s) => [s.prestige.count, 10],
  },
  {
    id: 'keymaster', row: 9, name: 'KEYMASTER', desc: tr('キーを累計300個手に入れる'), ...row10Reward,
    check: (s) => s.prestige.keysTotal >= 300, progress: (s) => [s.prestige.keysTotal, 300],
  },
  {
    id: 'half_grid', row: 9, name: 'HALF GRID', desc: tr('プレステージスキルを8つ買う'), ...row10Reward,
    check: (s) => nodesBought(s) >= 8, progress: (s) => [nodesBought(s), 8],
  },
  {
    id: 'challenger', row: 9, name: 'CHALLENGER', desc: tr('プレステージミッションを3つクリアする'), ...row10Reward,
    check: (s) => s.prestige.cleared.length >= 3, progress: (s) => [s.prestige.cleared.length, 3],
  },
  {
    id: 'sesquicentennial', row: 9, name: 'SESQUICENTENNIAL', desc: tr('深度150に到達する'), ...row10Reward,
    check: (s) => s.maxDepth >= 150,
  },
  // 11行目: プレステージの終盤（そろえるとシンギュラリティの解放）
  {
    id: 'clean_sweep', row: 10, name: 'CLEAN SWEEP', desc: tr('プレステージミッションを7つすべてクリアする'), ...row11Reward,
    check: (s) => s.prestige.cleared.length >= 7, progress: (s) => [s.prestige.cleared.length, 7],
  },
  {
    id: 'full_grid', row: 10, name: 'FULL GRID', desc: tr('プレステージスキルを16マスすべて買う'), ...row11Reward,
    check: (s) => nodesBought(s) >= 16, progress: (s) => [nodesBought(s), 16],
  },
  {
    id: 'jackpot', row: 10, name: 'JACKPOT', desc: tr('1回のプレステージでキーを500個もらう'), ...row11Reward,
    check: (s) => s.stats.bestKeyGain >= 500, progress: (s) => [s.stats.bestKeyGain, 500],
  },
  {
    id: 'bicentennial', row: 10, name: 'BICENTENNIAL', desc: tr('深度200に到達する'), ...row11Reward,
    check: (s) => s.maxDepth >= 200,
  },
  {
    id: 'autopilot', row: 10, name: 'AUTOPILOT', desc: tr('前のプレステージから300秒以内にプレステージする'), ...row11Reward,
    check: (s) => s.stats.autopilot,
  },
  // 12行目: シンギュラリティの序盤（1つずつに強い効果。そろえるとシンギュラリティミッションの解放）
  {
    id: 'event_horizon', row: 11, name: 'EVENT HORIZON', desc: tr('シンギュラリティを1回する'), reward: {}, rewardText: tr('プロンプトとオートマトンを解放'),
    check: (s) => s.sing.count >= 1,
  },
  {
    id: 'persistence', row: 11, name: 'PERSISTENCE', desc: tr('シンギュラリティしたあと、プレステージを1回する'), reward: {},
    rewardText: tr('プレステージ・シンギュラリティのとき、装備中のアドオンが消えない'),
    check: (s) => s.sing.count >= 1 && s.prestige.count >= 1,
  },
  {
    id: 'patch_notes', row: 11, name: 'PATCH NOTES', desc: tr('シンギュラリティしたあと、プレステージを5回する'), reward: {}, rewardText: tr('アップデートを解放'),
    check: (s) => s.sing.count >= 1 && s.prestige.count >= 5, progress: (s) => [s.sing.count >= 1 ? s.prestige.count : 0, 5],
  },
  {
    id: 'tokenizer', row: 11, name: 'TOKENIZER', desc: tr('トークンを3つ手に入れる'), reward: {},
    rewardText: tr('プレステージ・シンギュラリティのとき、フラグメントが消えない'),
    check: (s) => s.sing.tokens >= 3, progress: (s) => [s.sing.tokens, 3],
  },
  {
    id: 'second_singularity', row: 11, name: 'SECOND SINGULARITY', desc: tr('シンギュラリティを2回する'), reward: {}, rewardText: tr('圧縮の段階を選べるようになる'),
    check: (s) => s.sing.count >= 2, progress: (s) => [s.sing.count, 2],
  },
  // 13行目: シンギュラリティミッション（条件が簡単。そろえるとアップデートを同時に2つ）
  smAch('salvage_mode', 12, 'SALVAGE MODE', 'entropy', 25, tr('+ のついたアドオンを分解したときのフラグメントが100倍')),
  smAch('safe_harbor', 12, 'SAFE HARBOR', 'quarantine', 25, tr('シンギュラリティのとき、アドオンが消えない（プレステージのときは消える）')),
  smAch('backlog', 12, 'BACKLOG', 'deadlock', 25, tr('10分ごとに、一番上の未クリアの通常ミッションがクリアした状態になる')),
  {
    id: 'skill_script', row: 12, name: 'SKILL SCRIPT', desc: tr('4つのシンギュラリティミッションの記録の合計が深度100になる'), reward: {},
    rewardText: tr('プレステージスキルの自動購入'),
    check: (s) => bestSum(s) >= 100, progress: (s) => [Math.min(100, bestSum(s)), 100],
  },
  {
    id: 'hotfix', row: 12, name: 'HOTFIX', desc: tr('LEGENDARY のアップデート済みアドオン（LEGENDARY +）を手に入れる'), reward: {}, rewardText: tr('アップデートの時間が半分になる'),
    check: (s) => s.stats.bestPlusRarity >= 3 || s.addons.items.some((i) => i.plus && i.rarity >= 3),
  },
  // 14行目: 条件はふつう（そろえるとシンギュラリティミッションの効果 ×2）
  {
    id: 'loadout', row: 13, name: 'LOADOUT', desc: tr('シンギュラリティミッション中に、通常ミッションを自力で{0}個クリアする', LOADOUT_CLEARS), reward: {},
    rewardText: tr('プロンプトの割り当てを、プリセットとして3つまで保存できる'),
    check: (s) => !!s.sing.mission && s.stats.smMissionClears >= LOADOUT_CLEARS,
    progress: (s) => [s.sing.mission ? Math.min(LOADOUT_CLEARS, s.stats.smMissionClears) : 0, LOADOUT_CLEARS],
  },
  smAch('background_task', 13, 'BACKGROUND TASK', 'honeypot', 50, tr('ゲームを閉じている間もアップデートが進む')),
  {
    id: 'warm_start', row: 13, name: 'WARM START', desc: tr('シンギュラリティミッション中に、プレステージスキルを{0}つ買う', WARM_START_NODES), reward: {},
    rewardText: tr('シンギュラリティの直後、前の周回で1回のプレステージでもらった最大のキーの10%をもらう'),
    check: (s) => !!s.sing.mission && s.stats.smNodes >= WARM_START_NODES,
    progress: (s) => [s.sing.mission ? Math.min(WARM_START_NODES, s.stats.smNodes) : 0, WARM_START_NODES],
  },
  {
    id: 'auto_tokenize', row: 13, name: 'AUTO TOKENIZE', desc: tr('トークンを20個持つ'), reward: {}, rewardText: tr('トークンの購入の自動化'),
    check: (s) => s.sing.tokens >= 20, progress: (s) => [s.sing.tokens, 20],
  },
  {
    id: 'scaling_law', row: 13, name: 'SCALING LAW', desc: tr('いずれかのシンギュラリティミッションで深度100に到達する'), reward: {},
    rewardText: tr('持っているトークン1つごとに、ボール威力 ×{0}・獲得データ量 ×{0}', SCALING_LAW_MULT),
    check: (s) => bestMax(s) >= 100, progress: (s) => [Math.min(100, bestMax(s)), 100],
  },
  // 15行目: 条件が難しい（そろえるとインベントリ +10個）
  {
    id: 'recursion', row: 14, name: 'MASTER KEY', desc: tr('1回のプレステージでキーを100T個もらう'), reward: {},
    rewardText: tr('シンギュラリティの自動化（条件を満たしたらすぐシンギュラリティする）'),
    check: (s) => s.stats.bestKeyGain >= MASTER_KEY_KEYS, progress: (s) => [Math.min(MASTER_KEY_KEYS, s.stats.bestKeyGain), MASTER_KEY_KEYS],
  },
  {
    // 2026-12-10: ENTROPY だけから、4つすべてに変更（達成済みのセーブはそのまま）
    id: 'superintelligence', row: 14, name: 'SUPERINTELLIGENCE', desc: tr('すべてのシンギュラリティミッションで深度{0}に到達する', SUPER_DEPTH),
    // 2026-12-12: 報酬を「ボール威力の指数 +0.1」から、MANUAL OVERRIDE の報酬だったものに変更
    reward: {}, rewardText: tr('シンギュラリティのとき、プレステージスキルがリセットされない'),
    check: (s) => bestMin(s) >= SUPER_DEPTH,
    progress: (s) => [SM_IDS.filter((id) => best(s, id) >= SUPER_DEPTH).length, SM_IDS.length],
  },
  {
    id: 'cicd', row: 14, name: 'CONTAINMENT BREACH', desc: tr('シンギュラリティミッション QUARANTINE 中に、1つのステージで過剰複製を2K個出す'), reward: {},
    rewardText: tr('アップデートの自動化: 5秒以内にアップデートが終わるアドオンを、自動ですぐに + にする'),
    check: (s) => s.stats.quarantineOverflow >= CONTAINMENT_OVERFLOW,
    progress: (s) => [Math.min(CONTAINMENT_OVERFLOW, s.stats.quarantineOverflow), CONTAINMENT_OVERFLOW],
  },
  {
    id: 'root_access', row: 14, name: 'MANUAL OVERRIDE', desc: tr('シンギュラリティミッション中に、通常ミッションのすべてのレベルを自力でクリアする（プレステージするとやり直し）'), reward: {},
    // 2026-12-12: 報酬を「プレステージスキルがリセットされない」（SUPERINTELLIGENCE へ移動）から変更
    rewardText: tr('シンギュラリティミッションを始めると、そのミッションの記録より{0}浅い深度からスタートする', SM_START_BACK),
    check: (s) => !!s.sing.mission && s.stats.smRunClears >= ALL_MISSION_LEVELS,
    progress: (s) => [s.sing.mission ? Math.min(ALL_MISSION_LEVELS, s.stats.smRunClears) : 0, ALL_MISSION_LEVELS],
  },
  {
    id: 'warp_drive', row: 14, name: 'TRICENTENNIAL', desc: tr('深度{0}をクリアする', TRICENTENNIAL_DEPTH), reward: {},
    rewardText: tr('シンギュラリティミッションをしていないとき、ステージをクリアすると深度が10進む（ボスの深度で止まる）'),
    check: (s) => s.maxDepth > TRICENTENNIAL_DEPTH,
  },
  // 16行目: 最終局面（そろえるとアポカリプス）
  // 2026-12-10 に条件を変更（id はセーブに残るのでそのまま。達成済みのセーブはそのまま）
  {
    id: 'absolute_zero', row: 15, name: 'MILLENNIUM', desc: tr('深度{0}をクリアする', MILLENNIUM_DEPTH), reward: {}, rewardText: tr('深度1つごとに、ボール威力 ×{0}', MILLENNIUM_POWER_PER_DEPTH),
    check: (s) => s.maxDepth > MILLENNIUM_DEPTH, progress: (s) => [Math.min(MILLENNIUM_DEPTH, s.maxDepth - 1), MILLENNIUM_DEPTH],
  },
  {
    // ボールの威力は、すべての倍率と指数をかけたあとの値（画面上部の「威力」と同じ）
    id: 'solitude', row: 15, name: 'HEAT DEATH', desc: tr('シンギュラリティミッション ENTROPY 中に、ボールの威力を 1e35 にする'), reward: {}, rewardText: tr('深度1つごとに、衝突ごとの威力上昇 ×{0}', HEAT_DEATH_PER_DEPTH),
    check: (s) => s.stats.entropyPowerLog >= HEAT_DEATH_LOG,
  },
  {
    id: 'gridlock', row: 15, name: 'OVERPRODUCTION', desc: tr('1つのステージで過剰複製を{0}個出す', formatCount(OVERPRODUCTION)), reward: {}, rewardText: tr('深度1つごとに、獲得データ量 ×{0}', OVERPRODUCTION_PER_DEPTH),
    check: (s) => s.stats.maxOverflow >= OVERPRODUCTION, progress: (s) => [Math.min(OVERPRODUCTION, s.stats.maxOverflow), OVERPRODUCTION],
  },
  {
    id: 'maelstrom', row: 15, name: 'ZERO-DAY EXPLOIT', desc: tr('アップデート済みの ZERO-DAY のアドオン（ZERO-DAY +）を{0}つ装備する', ZERO_DAY_PLUS_COUNT), reward: {},
    rewardText: tr('アップデートに必要なパッチの数が半分になる'),
    check: (s) => equippedZeroDayPlus(s) >= ZERO_DAY_PLUS_COUNT, progress: (s) => [equippedZeroDayPlus(s), ZERO_DAY_PLUS_COUNT],
  },
  {
    id: 'the_end', row: 15, name: 'THE END', desc: tr('ほかのすべての実績を集める'), reward: {}, rewardText: tr('ボール威力 ×{0}', THE_END_POWER),
    check: (s) => mainAchievements().every((a) => a.id === 'the_end' || s.achievements.includes(a.id)),
    progress: (s) => [mainAchievements().filter((a) => a.id !== 'the_end' && s.achievements.includes(a.id)).length, mainAchievements().length - 1],
  },
  // ---------- 17行目から: 大型DLC「COSMIC BREACH」（アポカリプスのあと、DLC を持っている人にだけ出す） ----------
  ...(!COSMIC_ENABLED ? [] : [
    {
      id: BREAK_INFINITY, row: DLC_FIRST_ROW, name: 'BREAK INFINITY', desc: tr('ボールの威力を 1.8e308 にする'), reward: {},
      rewardText: tr('DOPA RUSH 中は、獲得データ量 ×{0}', BREAK_INFINITY_DATA),
      check: (s: SaveData) => s.stats.maxPowerLog >= BREAK_INFINITY_LOG,
    },
  ]),
];

/** 本編の実績（THE END の「ほかのすべて」は、DLC の実績を数えない） */
function mainAchievements(): AchievementDef[] {
  return ACHIEVEMENTS.filter((a) => a.row < DLC_FIRST_ROW);
}

export const ROWS: RowDef[] = [
  { row: 0, rewardText: tr('アドオンの機能を解放') },
  { row: 1, rewardText: tr('ミッションを解放') },
  { row: 2, rewardText: tr('アドオンの装備スロット +1（4つ目）') },
  { row: 3, rewardText: tr('アドオンのインベントリ +10個') },
  { row: 4, rewardText: tr('アドオンの自動合成を解放') },
  { row: 5, rewardText: tr('アドオンのインベントリ +10個') },
  { row: 6, rewardText: tr('アドオンの装備スロット +1（5つ目）') },
  { row: 7, rewardText: tr('プレステージを解放') },
  { row: 8, rewardText: tr('プレステージミッションを解放') },
  { row: 9, rewardText: tr('アドオンのインベントリ +10個') },
  { row: 10, rewardText: tr('シンギュラリティを解放') },
  { row: 11, rewardText: tr('シンギュラリティミッションを解放') },
  { row: 12, rewardText: tr('アップデートを同時に2つ進められる') },
  { row: 13, rewardText: tr('シンギュラリティミッションの効果 ×2') },
  { row: 14, rewardText: tr('アドオンのインベントリ +10個') },
  { row: 15, rewardText: tr('アポカリプスを解放') },
  // 17行目のほかの実績と、そろえたときの報酬は、まだ決まっていない
  ...(!COSMIC_ENABLED ? [] : [{ row: DLC_FIRST_ROW, rewardText: tr('このあとの進行で決まります') }]),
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
