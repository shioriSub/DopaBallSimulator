/**
 * シンギュラリティ（プレステージの上の段階）。
 * - その周回で手に入れたキーの累計が一定に達すると、プレステージスキルとプレステージミッションごとリセットできる
 * - トークン（3つのボタンで1つずつ）をプロンプトに割り当てて、強い効果を得る
 * - コンピュートでオートマトンを作り、ミッションをリセットの直後にクリアした状態にする
 * - シンギュラリティミッション: 強い弱体化を受けて、どこまで深く潜れるかの記録で効果が決まる
 * - アップデート: アドオンにパッチを当てて、レア度が2段階下がった + のアドオンにする
 */
import { ACHIEVEMENTS, HEAT_DEATH_PER_DEPTH, MILLENNIUM_POWER_PER_DEPTH, OVERPRODUCTION_PER_DEPTH, rowDone, SCALING_LAW_MULT, SM_START_BACK, THE_END_POWER } from './achievements';
import { D, Decimal, log10 } from './big';
import { ADDON_BY_ID, bonusDefs, hasRoll, mainEffect, makeItem, ROLL_MAX, ROLL_MIN, valuesOf, type AddonId, type AddonItem, type Rarity } from './addons';
import { grantZeroDay, inventory } from './inventory';
import { MISSIONS, recordClear, type MissionId } from './missions';
import { emptyMods, type Mods } from './mods';
import { PMISSIONS, resetRun, syncPrestige, type PMissionId, type ResetResult } from './prestige';
import type { SaveData } from './save';
import { QUARANTINE_BOSS_LAYERS, QUARANTINE_LAYERS, STARVATION_VANISH_PER_SEC } from './stage';
import { UPGRADES } from './upgrades';
import { tr } from './i18n';

// ---------- 実績の id（効果を持つもの） ----------

export const ACH = {
  eventHorizon: 'event_horizon',
  persistence: 'persistence',
  patchNotes: 'patch_notes',
  tokenizer: 'tokenizer',
  secondSingularity: 'second_singularity',
  salvageMode: 'salvage_mode',
  safeHarbor: 'safe_harbor',
  backlog: 'backlog',
  skillScript: 'skill_script',
  hotfix: 'hotfix',
  loadout: 'loadout',
  backgroundTask: 'background_task',
  warmStart: 'warm_start',
  autoTokenize: 'auto_tokenize',
  scalingLaw: 'scaling_law',
  recursion: 'recursion',
  superintelligence: 'superintelligence',
  cicd: 'cicd',
  rootAccess: 'root_access',
  warpDrive: 'warp_drive',
  absoluteZero: 'absolute_zero',
  solitude: 'solitude',
  gridlock: 'gridlock',
  maelstrom: 'maelstrom',
  theEnd: 'the_end',
} as const;

export const hasAch = (save: SaveData, id: string) => save.achievements.includes(id);

/** 実績の行（0 始まり）。11行目でシンギュラリティ、12行目でシンギュラリティミッション、13行目でアップデート2つ、14行目でミッションの効果 ×2、16行目でアポカリプス */
export const ROW_SINGULARITY = 10;
export const ROW_SMISSION = 11;
export const ROW_DUAL_UPDATE = 12;
export const ROW_SM_BOOST = 13;
export const ROW_APOCALYPSE = 15;

// ---------- シンギュラリティ ----------

/** シンギュラリティできる、その周回のキーの累計 */
export const SING_KEYS = 20000;

export function singUnlocked(save: SaveData): boolean {
  return rowDone(save, ROW_SINGULARITY);
}

export function canSingularity(save: SaveData): boolean {
  return singUnlocked(save) && save.sing.runKeys >= SING_KEYS
    && !save.prestige.mission && !save.sing.mission && !save.missions.active;
}

/** シンギュラリティできないときの理由 */
export function singBlocker(save: SaveData): string {
  if (save.prestige.mission) return tr('プレステージミッションに挑戦中はできません');
  if (save.sing.mission) return tr('シンギュラリティミッションに挑戦中はできません');
  if (save.missions.active) return tr('ミッションに挑戦中はできません');
  if (save.sing.runKeys < SING_KEYS) return tr('この周回でキーを累計 {0} 個手に入れるとできます', SING_KEYS.toLocaleString());
  return '';
}

/**
 * シンギュラリティと同じリセット（トークンなどはもらえない）。
 * プレステージでリセットされるものに加えて、キー・プレステージスキル・プレステージ回数・プレステージミッションのクリア状況
 */
export function resetSingularity(save: SaveData, rand: () => number = Math.random): ResetResult {
  const p = save.prestige;
  const sg = save.sing;
  p.keys = 0;
  p.count = 0;
  p.mission = null;
  p.cleared = [];
  // SUPERINTELLIGENCE: プレステージスキルはリセットされない
  if (!hasAch(save, ACH.superintelligence)) p.nodes = {};
  sg.runKeys = 0;
  sg.bestGainRun = 0;
  sg.sincePrestige = -1;
  const result = resetRun(save, rand, 'singularity');
  syncPrestige(save);
  return result;
}

/** シンギュラリティする。できないときは null */
export function doSingularity(save: SaveData, rand: () => number = Math.random): (ResetResult & { warmKeys: number }) | null {
  if (!canSingularity(save)) return null;
  const sg = save.sing;
  const prevBest = sg.bestGainRun;
  sg.count++;
  const result = resetSingularity(save, rand);
  // WARM START: 前の周回で1回のプレステージでもらった最大のキーの10%
  let warmKeys = 0;
  if (hasAch(save, ACH.warmStart)) {
    warmKeys = Math.floor(prevBest * 0.1);
    save.prestige.keys += warmKeys;
    save.prestige.keysTotal += warmKeys;
    sg.runKeys += warmKeys;
  }
  return { ...result, warmKeys };
}

// ---------- トークン ----------

/** ボタン1〜3の条件（n = そのボタンで手に入れた数） */
export const TOKEN_BUTTONS = [
  { name: tr('データ'), need: (n: number) => 1e30 * Math.pow(1000, n), have: (s: SaveData) => s.data },
  { name: tr('キー'), need: (n: number) => 20000 * Math.pow(3, n), have: (s: SaveData) => s.prestige.keys },
  // 1回 → 2回 → 4回 → 7回 → 11回 …（必要な回数の増え方を1ずつ大きくする）
  { name: tr('シンギュラリティ'), need: (n: number) => 1 + (n * (n + 1)) / 2, have: (s: SaveData) => s.sing.count },
] as const;

export function tokenNeed(save: SaveData, i: number): number {
  return TOKEN_BUTTONS[i].need(save.sing.tokenPress[i]);
}

/** 必要な量（データは 1.8e308 を超えることがあるので Decimal で計算する） */
export function tokenNeedBig(save: SaveData, i: number): Decimal {
  if (i === 0) return Decimal.pow(1000, save.sing.tokenPress[0]).mul(1e30);
  return new Decimal(tokenNeed(save, i));
}

export function canPressToken(save: SaveData, i: number): boolean {
  return save.sing.count >= 1 && D(TOKEN_BUTTONS[i].have(save)).gte(tokenNeedBig(save, i));
}

/** トークンを1つ手に入れる（データやキーは減らない） */
export function pressToken(save: SaveData, i: number): boolean {
  if (!canPressToken(save, i)) return false;
  save.sing.tokenPress[i]++;
  save.sing.tokens++;
  return true;
}

/** AUTO TOKENIZE: 押せるボタンをすべて押す。手に入れた数を返す */
export function autoTokens(save: SaveData): number {
  if (!hasAch(save, ACH.autoTokenize) || !save.sing.autoToken) return 0;
  let got = 0;
  for (let guard = 0; guard < 100; guard++) {
    let any = false;
    for (let i = 0; i < TOKEN_BUTTONS.length; i++) if (pressToken(save, i)) { got++; any = true; }
    if (!any) break;
  }
  return got;
}

// ---------- プロンプト ----------

export type PromptId =
  | 'amplify' | 'summarize' | 'parallelize' | 'finetune'
  | 'distill' | 'cot' | 'simulation' | 'batch'
  | 'selfimprove' | 'attention' | 'pruning' | 'deeplearning';

export interface PromptDef {
  id: PromptId;
  /** 0: ノーマル、1: プレステージ、2: シンギュラリティ */
  row: 0 | 1 | 2;
  name: string;
  sub: string;
  desc: string;
  /** 今の効果（説明のうしろに付ける。状況で変わるものだけ） */
  now?(save: SaveData): string;
}

/** PARALLELIZE: 1 + 累計データの桁数 × 0.1 */
export const parallelizeMult = (save: SaveData) => 1 + 0.1 * Math.floor(Math.max(0, log10(save.stats.totalData)));
/** SELF-IMPROVE: (1 + シンギュラリティ回数)³ */
export const selfImproveMult = (save: SaveData) => Math.pow(1 + save.sing.count, 3);
const fmtPromptMult = (v: number) => (v >= 1e6 ? v.toExponential(2).replace('e+', 'e') : String(Math.round(v * 100) / 100));

export const PROMPT_ROWS = [tr('ノーマルプロンプト'), tr('プレステージプロンプト'), tr('シンギュラリティプロンプト')];
/** 行ごとの最初のコスト */
export const PROMPT_BASE_COST = [1, 3, 5];
/** 1つ割り当てるごとに、ほかの行のコストがこれだけ上がる */
export const PROMPT_COST_STEP = 2;

export const PROMPTS: PromptDef[] = [
  { id: 'amplify', row: 0, name: 'AMPLIFY', sub: tr('増幅'), desc: tr('ボール威力 ×100') },
  { id: 'summarize', row: 0, name: 'SUMMARIZE', sub: tr('要約'), desc: tr('獲得データ量 ×100') },
  { id: 'parallelize', row: 0, name: 'PARALLELIZE', sub: tr('並列化'), desc: tr('今までに手に入れたデータの累計の桁数1つごとに、初期ボール数・増殖数 +10%'), now: (s) => tr('今 ×{0}', fmtPromptMult(parallelizeMult(s))) },
  { id: 'finetune', row: 0, name: 'FINE-TUNE', sub: tr('微調整'), desc: tr('強化「衝突ごとの威力上昇」で得られる値を2乗する（100以下のときは ×100。Daemon で足される分にはかからない）') },
  { id: 'distill', row: 1, name: 'DISTILL', sub: tr('蒸留'), desc: tr('もらえるキーが 1.5 乗') },
  { id: 'cot', row: 1, name: 'CHAIN OF THOUGHT', sub: tr('思考の連鎖'), desc: tr('クリティカルのダメージ倍率 ×3、ダブルクリティカル率 +20%') },
  { id: 'simulation', row: 1, name: 'SIMULATION', sub: tr('シミュレーション'), desc: tr('効果の計算に使うプレステージ回数が64倍になる（実績や表示の回数は変わらない）') },
  { id: 'batch', row: 1, name: 'BATCH', sub: tr('バッチ処理'), desc: tr('アップデートの時間が半分になる（パッチを当てる速さ ×2）') },
  { id: 'selfimprove', row: 2, name: 'SELF-IMPROVE', sub: tr('自己改善'), desc: tr('ボール威力 ×(1 + シンギュラリティ回数)³'), now: (s) => tr('今 ×{0}', fmtPromptMult(selfImproveMult(s))) },
  { id: 'attention', row: 2, name: 'ATTENTION', sub: tr('注意機構'), desc: tr('プレステージスキルの4行目の効果が1.5倍になる') },
  { id: 'pruning', row: 2, name: 'PRUNING', sub: tr('剪定'), desc: tr('アップデートに必要なパッチの数 ÷ √(1 + プレステージ回数 ÷ 64)') },
  { id: 'deeplearning', row: 2, name: 'DEEP LEARNING', sub: tr('深層学習'), desc: tr('深度が深いほど獲得データ量が増える（深度200まで ×(1 + 深度 ÷ 100)、その先は ×3 × 1.1^(深度 − 200)）') },
];
export const PROMPT_BY_ID = Object.fromEntries(PROMPTS.map((p) => [p.id, p])) as Record<PromptId, PromptDef>;

export const hasPrompt = (save: SaveData, id: PromptId) => save.sing.prompts.includes(id);

/** プロンプトとオートマトンが解放されているか（EVENT HORIZON） */
export function promptsUnlocked(save: SaveData): boolean {
  return hasAch(save, ACH.eventHorizon);
}

/** その行のプロンプトを、今割り当てるときのコスト */
export function promptCost(save: SaveData, row: number): number {
  const others = save.sing.prompts.filter((id) => PROMPT_BY_ID[id].row !== row).length;
  return PROMPT_BASE_COST[row] + PROMPT_COST_STEP * others;
}

export const freeTokens = (save: SaveData) => save.sing.tokens - save.sing.spent;

/** 空いているトークンで割り当てる（リセットは起きない）。できないときは理由を返す */
export function assignPrompt(save: SaveData, id: PromptId): string | null {
  if (!promptsUnlocked(save)) return tr('まだ解放されていません');
  if (hasPrompt(save, id)) return tr('すでに割り当てています');
  const cost = promptCost(save, PROMPT_BY_ID[id].row);
  if (freeTokens(save) < cost) return tr('トークンが足りません（{0} 必要）', cost);
  save.sing.spent += cost;
  save.sing.prompts.push(id);
  syncPrestige(save);
  return null;
}

/** 割り当てのリセット。シンギュラリティと同じものがリセットされる */
export function resetPrompts(save: SaveData, rand: () => number = Math.random): ResetResult {
  save.sing.prompts = [];
  save.sing.spent = 0;
  return resetSingularity(save, rand);
}

/** LOADOUT: プリセットを保存する */
export function savePreset(save: SaveData, i: number): void {
  save.sing.presets[i] = [...save.sing.prompts];
}

/** LOADOUT: プリセットに切り替える（割り当てのリセットと同じ扱い）。割り当てられた数を返す */
export function loadPreset(save: SaveData, i: number, rand: () => number = Math.random): { result: ResetResult; assigned: number } | null {
  const list = save.sing.presets[i];
  if (!list) return null;
  const result = resetPrompts(save, rand);
  let assigned = 0;
  for (const id of list) if (assignPrompt(save, id) === null) assigned++;
  return { result, assigned };
}

// ---------- シンギュラリティミッション ----------

export type SMissionId = 'entropy' | 'quarantine' | 'deadlock' | 'honeypot';

export interface SMissionDef {
  id: SMissionId;
  name: string;
  sub: string;
  debuff: string;
  /** 効果の説明（d = 効果に使う深度） */
  effect(d: number): string;
  /** 攻略のヒント（ミッションの画面で、押したときだけ出す） */
  hint: string;
  icon: string;
}

/** ENTROPY: 最終的なダメージ（クリティカルや層への倍率をかけたあと）にかける指数 */
export const ENTROPY_EXP = 0.25;
/** QUARANTINE: 通常のステージの耐久値を、この深度だけ深いものにする（データは元の深度のまま） */
export const QUARANTINE_HP_DEPTH = 120;
/** STARVATION（id は deadlock のまま）: 通常のステージの耐久値を、この深度だけ深いものにする */
export const STARVATION_HP_DEPTH = 85;
/** HONEYPOT: 通常のステージの耐久値を、この深度だけ深いものにする */
export const HONEYPOT_HP_DEPTH = 120;
/** HONEYPOT: 衝突1回ごとに逆探知ゲージが進む量（満タンが1。逆探知の倍率をかける） */
export const HONEYPOT_TRACE_PER_HIT = 0.04;
/** 1つのミッションで、記録10深度ごとにもらえるコンピュートの上限 */
export const COMPUTE_PER_MISSION = 16;
/** 最初に持っているコンピュート */
export const START_COMPUTE = 6;
/** 次のミッションが解放される、前のミッションの記録 */
export const SM_CHAIN_DEPTH = 25;

export const SMISSIONS: SMissionDef[] = [
  {
    id: 'entropy', name: 'ENTROPY', sub: tr('エントロピー'),
    debuff: tr('ダメージが {0} 乗になる（クリティカルや層への倍率をかけたあとの、最終的なダメージにかかる）', ENTROPY_EXP),
    effect: (d) => tr('ボール威力 ×(1 + {0})² = ×{1}', d, fmtBig((1 + d) ** 2)),
    hint: tr('とにかくボールの威力を上げる手段を確保しよう。圧縮の使用や、アドオンの倍率をよく吟味しよう。'),
    icon: '<path d="M4 18c3-8 5 4 8-4s5 4 8-6"/><circle cx="6" cy="6" r="1.5"/><circle cx="18" cy="19" r="1.5"/>',
  },
  {
    id: 'quarantine', name: 'QUARANTINE', sub: tr('隔離'),
    // 弱体化は通常のステージだけ（通常ミッションのステージは変わらない）
    debuff: tr('ファイアウォールが {0} 枚（ボス戦は {1} 枚、通常ミッションは {0} 枚）になるが、耐久値が{2}階層分深いものになる', QUARANTINE_LAYERS, QUARANTINE_BOSS_LAYERS, QUARANTINE_HP_DEPTH),
    effect: (d) => tr('初期ボール数 +{0} 個、増殖数 +{1} 個', d, Math.floor(d / 10)),
    hint: tr('ふつうの方法では深度1のファイアウォール1枚すら壊せない。ファイアウォールを壊さずにデータを集める方法を探そう。'),
    icon: '<rect x="4" y="4" width="16" height="16"/><circle cx="12" cy="12" r="3"/><path d="M4 9h3M17 15h3"/>',
  },
  {
    id: 'deadlock', name: 'STARVATION', sub: tr('資源枯渇'),
    debuff: tr('毎秒{0}個のボールが消え、ファイアウォールの耐久値が{1}階層分深いものになる', STARVATION_VANISH_PER_SEC, STARVATION_HP_DEPTH),
    effect: (d) => tr('データで買う強化のレベル1つごとに、獲得データ量 +{0}%', fmtPct(d / 100)),
    hint: tr('ボールが大量に消えていく。それに対抗するため、ボールを増やす手段をフル活用しよう。'),
    icon: '<circle cx="8" cy="12" r="4"/><circle cx="16" cy="12" r="4"/><path d="M8 8l8 8M16 8l-8 8"/>',
  },
  {
    id: 'honeypot', name: 'HONEYPOT', sub: tr('ハニーポット'),
    debuff: tr('ボールがファイアウォールに当たるたびに逆探知ゲージが{0}%進む。ファイアウォールの耐久値が{1}層分深いものになる', HONEYPOT_TRACE_PER_HIT * 100, HONEYPOT_HP_DEPTH),
    effect: (d) => tr('アップデートの速度 +{0}%', d),
    hint: tr('少ないボールでも火力を出せる手段を確保しよう。逆探知ゲージを回復する手段を探すのもよい。'),
    icon: '<path d="M7 7h10l2 4-2 9H7l-2-9z"/><path d="M9 4h6M12 11v5"/>',
  },
];
export const SMISSION_BY_ID = Object.fromEntries(SMISSIONS.map((m) => [m.id, m])) as Record<SMissionId, SMissionDef>;

function fmtBig(v: number): string {
  return v >= 1e6 ? v.toExponential(2).replace('e+', 'e') : Math.round(v).toLocaleString();
}
function fmtPct(v: number): string {
  return String(Math.round(v * 100) / 100);
}

/** 12行目をそろえると解放 */
export function smUnlocked(save: SaveData): boolean {
  return rowDone(save, ROW_SMISSION);
}

/** そのミッションが解放されているか（1つ目から順に。前のミッションで深度25に到達すると次） */
export function smOpen(save: SaveData, id: SMissionId): boolean {
  if (!smUnlocked(save)) return false;
  const i = SMISSIONS.findIndex((m) => m.id === id);
  return i === 0 || save.sing.best[SMISSIONS[i - 1].id] >= SM_CHAIN_DEPTH;
}

export function canStartSMission(save: SaveData, id: SMissionId): boolean {
  return smOpen(save, id) && !save.sing.mission && !save.prestige.mission && !save.missions.active;
}

/** 始める（シンギュラリティと同じものがリセットされる） */
export function startSMission(save: SaveData, id: SMissionId, rand: () => number = Math.random): ResetResult | null {
  if (!canStartSMission(save, id)) return null;
  const result = resetSingularity(save, rand);
  save.sing.mission = id;
  // MANUAL OVERRIDE: 記録より SM_START_BACK 浅い深度から始める（そこより浅い深度にも戻れる）
  save.depth = save.maxDepth = smStartDepth(save, id);
  // WARM START・LOADOUT の条件は、ミッションを始めるたびに数え直す
  save.stats.smNodes = 0;
  save.stats.smMissionClears = 0;
  syncPrestige(save);
  return result;
}

/** シンギュラリティミッションを始めたときの深度（MANUAL OVERRIDE がないときは 1） */
export function smStartDepth(save: SaveData, id: SMissionId): number {
  return hasAch(save, ACH.rootAccess) ? Math.max(1, save.sing.best[id] - SM_START_BACK) : 1;
}

/** 終了: 弱体化が解けるだけで、リセットされた状態は戻らない（記録は残る） */
export function endSMission(save: SaveData): void {
  recordSMission(save);
  save.sing.mission = null;
  syncPrestige(save);
}

/** 挑戦中のミッションの記録を、今の到達深度で更新する。更新したら true */
export function recordSMission(save: SaveData): boolean {
  const id = save.sing.mission;
  if (!id || save.maxDepth <= save.sing.best[id]) return false;
  save.sing.best[id] = save.maxDepth;
  return true;
}

/** 効果に使う深度（14行目をそろえると ×2） */
export function smDepth(save: SaveData, id: SMissionId): number {
  return save.sing.best[id] * (rowDone(save, ROW_SM_BOOST) ? 2 : 1);
}

// ---------- コンピュートとオートマトン ----------

export function computeTotal(save: SaveData): number {
  if (!promptsUnlocked(save)) return 0;
  return START_COMPUTE + SMISSIONS.reduce((a, m) => a + Math.min(COMPUTE_PER_MISSION, Math.floor(save.sing.best[m.id] / 10)), 0);
}

export function computeUsed(save: SaveData): number {
  const a = save.sing.automaton;
  return Object.values(a.normal).reduce((x, y) => x + y, 0) + AUTOMATON_PM_COST * a.prestige.length;
}

export const AUTOMATON_PM_COST = 5;
export const freeCompute = (save: SaveData) => computeTotal(save) - computeUsed(save);

/** 通常ミッションのオートマトンを1レベル分作る（レベル1から順に） */
export function buildNormalAutomaton(save: SaveData, id: MissionId): string | null {
  if (!promptsUnlocked(save)) return tr('まだ解放されていません');
  const a = save.sing.automaton;
  if (a.normal[id] >= 5) return tr('すべてのレベルを作りました');
  if (freeCompute(save) < 1) return tr('コンピュートが足りません');
  a.normal[id]++;
  return null;
}

export function buildPMissionAutomaton(save: SaveData, id: PMissionId): string | null {
  if (!promptsUnlocked(save)) return tr('まだ解放されていません');
  const a = save.sing.automaton;
  if (a.prestige.includes(id)) return tr('すでに作りました');
  if (freeCompute(save) < AUTOMATON_PM_COST) return tr('コンピュートが足りません（{0} 必要）', AUTOMATON_PM_COST);
  a.prestige.push(id);
  return null;
}

/** オートマトンのリセット（使ったコンピュートが戻る）。シンギュラリティと同じものがリセットされる */
export function resetAutomaton(save: SaveData, rand: () => number = Math.random): ResetResult {
  save.sing.automaton = newAutomaton();
  return resetSingularity(save, rand);
}

export function newAutomaton(): SingularityState['automaton'] {
  return { normal: { packet: 0, repair: 0, rate: 0, bandwidth: 0, encryption: 0, timebomb: 0, lockdown: 0 }, prestige: [] };
}

/** BACKLOG: 何秒ごとに通常ミッションを1レベルクリアした状態にするか */
export const BACKLOG_SECONDS = 600;

/** BACKLOG: 一番上の未クリアのレベルを、クリアした状態にする。クリアしたものを返す */
export function backlogClear(save: SaveData, rand: () => number = Math.random): { id: MissionId; diff: number; item: AddonItem | null } | null {
  for (const m of MISSIONS) {
    const diff = save.missions.cleared[m.id] + 1;
    if (diff > 5) continue;
    const reward = recordClear(save, m.id, diff);
    const item = reward?.addon ? grantZeroDay(save, reward.addon, rand) : null;
    return { id: m.id, diff, item };
  }
  return null;
}

// ---------- アップデート ----------

export interface UpdateSlot {
  item: AddonItem;
  /** 当て終わったパッチの数 */
  done: number;
  /** 今のパッチに使った秒数 */
  t: number;
  /** 終わって + になったか（クリックでインベントリへ） */
  ready: boolean;
}

export const UPDATE_SLOTS_MAX = 2;

export function updatesUnlocked(save: SaveData): boolean {
  return hasAch(save, ACH.patchNotes);
}

/** 使えるアップデート枠の数（13行目をそろえると2つ） */
export function updateSlotCount(save: SaveData): number {
  if (!updatesUnlocked(save)) return 0;
  return rowDone(save, ROW_DUAL_UPDATE) ? 2 : 1;
}

/** 手に入る深度の段階（1〜10） */
export function addonStage(id: AddonId): number {
  return Math.floor((ADDON_BY_ID[id].band[0] - 1) / 10) + 1;
}

/** 強化なしのパッチの数 = 25 × 1.275^(段階 − 1) */
export function basePatches(id: AddonId): number {
  return Math.round(25 * Math.pow(1.275, addonStage(id) - 1));
}

/** 効果の計算に使うプレステージ回数（SIMULATION で ×64） */
export function effPrestigeCount(save: SaveData): number {
  return save.prestige.count * (hasPrompt(save, 'simulation') ? 64 : 1);
}

/** プロンプトや実績で減らしたあとのパッチの数（端数は切り上げ、最低1） */
export function patchesFor(save: SaveData, id: AddonId): number {
  let n = basePatches(id);
  if (hasPrompt(save, 'pruning')) n /= Math.sqrt(1 + effPrestigeCount(save) / 64);
  // ZERO-DAY EXPLOIT（id は maelstrom）: パッチの数が半分
  if (hasAch(save, ACH.maelstrom)) n /= 2;
  return Math.max(1, Math.ceil(n - 1e-9));
}

/** パッチを当てる速さの倍率 */
export function patchSpeed(save: SaveData): number {
  let v = 1;
  if (hasPrompt(save, 'batch')) v *= 2;
  if (hasAch(save, ACH.hotfix)) v *= 2;
  v *= 1 + smDepth(save, 'honeypot') / 100;
  return v;
}

/** i 個目（1 始まり）のパッチにかかる秒数 */
export function patchSeconds(save: SaveData, i: number): number {
  return (0.1 * i * i) / patchSpeed(save);
}

/** 残りの秒数 */
export function updateRemaining(save: SaveData, slot: UpdateSlot): number {
  const n = patchesFor(save, slot.item.id);
  let sum = -slot.t;
  for (let i = slot.done + 1; i <= n; i++) sum += patchSeconds(save, i);
  return Math.max(0, sum);
}

/** アップデートできるアドオンか（COMMON・RARE と、すでに + のものはできない） */
export function canUpdateItem(item: AddonItem): boolean {
  return item.rarity >= 2 && !item.plus;
}

/** アップデート後のアドオンを作る（レア度が2段階下がった + のアドオン。uid はそのまま） */
export function updatedItem(item: AddonItem, rand: () => number): AddonItem {
  const made = makeItem(item.uid, item.id, (item.rarity - 2) as Rarity, rand, undefined, undefined, true);
  // Blueprint の使った時間は、アップデートしても元に戻らない
  if (item.used) made.used = item.used;
  return made;
}

/** 2つの説明文を「共通部分 + A 〜 B」にまとめる（数字の途中では切らない） */
function rangeText(a: string, b: string): string {
  if (a === b) return a;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  while (i > 0 && /[0-9.,]/.test(a[i - 1])) i--;
  // うしろの共通部分（「%（代償: …）」など）も1つにまとめる。数字や単位の途中では切らない
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  while (j > 0 && /[0-9.,%A-Za-z]/.test(a[a.length - j])) j--;
  const tail = a.slice(a.length - j);
  return `${a.slice(0, i)}${a.slice(i, a.length - j)}${tr(' 〜 ')}${b.slice(i, b.length - j)}${tail}`;
}

/**
 * アップデートしたあとの効果の見込み（主効果は抽選なので幅で出す）。
 * レア度が2段階下がるので、追加効果は付かない
 */
export function updatePreview(item: AddonItem): string[] {
  const def = mainEffect(item.id, true);
  const v = valuesOf(item.id, true)[item.rarity - 2];
  const lines = [hasRoll(item.id) ? rangeText(def.text(v * ROLL_MIN), def.text(v * ROLL_MAX)) : def.text(v)];
  // 2つ目以降の効果（+ だけのもの、+ でないものにも付くもの）
  for (const b of bonusDefs(item.id, true)) {
    const bv = b.values[item.rarity - 2];
    lines.push(b.fixed ? b.text(bv) : rangeText(b.text(bv * ROLL_MIN), b.text(bv * ROLL_MAX)));
  }
  if (item.extras.length > 0) lines.push(tr('追加効果はなくなります'));
  return lines;
}

/** 今当てているパッチの進み具合（0〜1） */
export function patchProgress(save: SaveData, slot: UpdateSlot): number {
  if (slot.ready) return 1;
  return Math.min(1, Math.max(0, slot.t / patchSeconds(save, slot.done + 1)));
}

/** インベントリのアドオンをアップデート枠に入れる */
export function startUpdate(save: SaveData, uid: number, slot: number): string | null {
  if (slot < 0 || slot >= updateSlotCount(save)) return tr('そのアップデート枠は使えません');
  if (save.sing.updates[slot]) return tr('そのアップデート枠は使用中です');
  const st = save.addons;
  const item = st.items.find((i) => i.uid === uid);
  if (!item) return tr('アドオンが見つかりません');
  if (st.equipped.includes(uid)) return tr('装備中のアドオンは外してから入れてください');
  if (!canUpdateItem(item)) return item.plus ? tr('+ のアドオンはアップデートできません') : tr('COMMON と RARE はアップデートできません');
  st.items = st.items.filter((i) => i.uid !== uid);
  save.sing.updates[slot] = { item, done: 0, t: 0, ready: false };
  return null;
}

/** アップデート枠から取り出す（終わっていなければパッチはリセット）。インベントリがいっぱいなら取り出せない */
export function takeUpdate(save: SaveData, slot: number): string | null {
  const u = save.sing.updates[slot];
  if (!u) return null;
  const st = save.addons;
  if (inventory(st).length >= st.capacity) return tr('インベントリがいっぱいです');
  st.items.push(u.item);
  save.sing.updates[slot] = null;
  return null;
}

/** パッチを進める。終わったアップデートの数を返す */
export function tickUpdates(save: SaveData, dt: number, rand: () => number = Math.random): AddonItem[] {
  const done: AddonItem[] = [];
  const slots = updateSlotCount(save);
  for (let k = 0; k < slots; k++) {
    const u = save.sing.updates[k];
    if (!u || u.ready) continue;
    const n = patchesFor(save, u.item.id);
    u.t += dt;
    while (u.done < n && u.t >= patchSeconds(save, u.done + 1)) {
      u.t -= patchSeconds(save, u.done + 1);
      u.done++;
    }
    if (u.done >= n) {
      u.item = updatedItem(u.item, rand);
      u.ready = true;
      u.t = 0;
      done.push(u.item);
    }
  }
  return done;
}

/** CONTAINMENT BREACH の報酬: アップデートが最初からこの秒数以内に終わるアドオンを、自動ですぐに + にする（アップデート後のレア度が高いものから） */
export const CICD_SECONDS = 5;

/** アップデートを最初から最後までするのにかかる秒数 */
export function updateSeconds(save: SaveData, id: AddonId): number {
  let sum = 0;
  for (let i = 1; i <= patchesFor(save, id); i++) sum += patchSeconds(save, i);
  return sum;
}
export function runCiCd(save: SaveData, rand: () => number = Math.random): AddonItem[] {
  if (!hasAch(save, ACH.cicd) || !save.sing.autoUpdate) return [];
  const st = save.addons;
  const targets = inventory(st)
    .filter((i) => canUpdateItem(i) && updateSeconds(save, i.id) <= CICD_SECONDS + 1e-9)
    .sort((a, b) => b.rarity - a.rarity);
  const made: AddonItem[] = [];
  for (const t of targets) {
    const next = updatedItem(t, rand);
    st.items = st.items.map((i) => (i.uid === t.uid ? next : i));
    made.push(next);
  }
  return made;
}

// ---------- 効果 ----------

/** 能力値に最後に掛け算でかかるもの（シンギュラリティの分） */
export interface SingMults {
  power: number;
  data: number;
  hitGain: number;
  /** FINE-TUNE: 1 より大きいと、強化「衝突ごとの威力上昇」の値 v を v × max(この値, v) にする */
  hitGainBase: number;
  balls: number;
  critMult: number;
  /** 逆探知ゲージのたまる速さの倍率 */
  trace: number;
  /** 初期ボール数に足す個数（QUARANTINE の効果） */
  startBallsAdd: number;
}

/** DEEP LEARNING の倍率（d = 今の深度） */
export function deepLearningMult(d: number): number {
  return d <= 200 ? 1 + d / 100 : 3 * Math.pow(1.1, d - 200);
}

export function singMults(save: SaveData): SingMults {
  const r: SingMults = { power: 1, data: 1, hitGain: 1, hitGainBase: 1, balls: 1, critMult: 1, trace: 1, startBallsAdd: 0 };
  if (hasPrompt(save, 'amplify')) r.power *= 100;
  if (hasPrompt(save, 'summarize')) r.data *= 100;
  if (hasPrompt(save, 'parallelize')) r.balls *= parallelizeMult(save);
  if (hasPrompt(save, 'finetune')) r.hitGainBase *= 100;
  if (hasPrompt(save, 'cot')) r.critMult *= 3;
  if (hasPrompt(save, 'selfimprove')) r.power *= selfImproveMult(save);
  if (hasPrompt(save, 'deeplearning')) r.data *= deepLearningMult(save.depth);
  // シンギュラリティミッションの効果
  r.power *= Math.pow(1 + smDepth(save, 'entropy'), 2);
  r.startBallsAdd += smDepth(save, 'quarantine');
  // 実績
  if (hasAch(save, ACH.scalingLaw)) {
    const m = Math.pow(SCALING_LAW_MULT, save.sing.tokens);
    r.power *= m;
    r.data *= m;
  }
  // MILLENNIUM と THE END: 今の深度1つごとに（序盤は弱く、深いほど強い）
  if (hasAch(save, ACH.absoluteZero)) r.power *= Math.pow(MILLENNIUM_POWER_PER_DEPTH, save.depth);
  if (hasAch(save, ACH.solitude)) r.hitGain *= Math.pow(HEAT_DEATH_PER_DEPTH, save.depth);
  if (hasAch(save, ACH.gridlock)) r.data *= Math.pow(OVERPRODUCTION_PER_DEPTH, save.depth);
  if (hasAch(save, ACH.theEnd)) r.power *= THE_END_POWER;
  return r;
}

/** 足し算で効くもの */
export function singMods(save: SaveData): Mods {
  const m = emptyMods();
  if (hasPrompt(save, 'cot')) m.doubleCrit += 0.2;
  m.splitAdd += Math.floor(smDepth(save, 'quarantine') / 10);
  const dl = smDepth(save, 'deadlock');
  if (dl > 0) m.dataPct += (UPGRADES.reduce((a, u) => a + save.levels[u.id], 0) * dl) / 10000;
  return m;
}

// ---------- 状態 ----------

export interface SingularityState {
  /** シンギュラリティした回数 */
  count: number;
  /** この周回（前のシンギュラリティから）で手に入れたキーの累計 */
  runKeys: number;
  /** この周回で1回のプレステージでもらった最大のキー（WARM START） */
  bestGainRun: number;
  /** 前のプレステージからの秒数（-1 = この周回でまだプレステージしていない。AUTOPILOT） */
  sincePrestige: number;
  /** 今までに手に入れたトークン */
  tokens: number;
  /** それぞれのボタンで手に入れた数 */
  tokenPress: [number, number, number];
  /** 割り当てたプロンプト（割り当てた順） */
  prompts: PromptId[];
  /** 割り当てに使ったトークン */
  spent: number;
  /** LOADOUT のプリセット */
  presets: (PromptId[] | null)[];
  automaton: { normal: Record<MissionId, number>; prestige: PMissionId[] };
  /** 挑戦中のシンギュラリティミッション */
  mission: SMissionId | null;
  /** それぞれのミッションで到達した最も深い深度 */
  best: Record<SMissionId, number>;
  updates: (UpdateSlot | null)[];
  /** BACKLOG のタイマー（秒） */
  backlog: number;
  /** シンギュラリティの自動化（MASTER KEY） */
  autoSing: boolean;
  /** トークンの購入の自動化（AUTO TOKENIZE） */
  autoToken: boolean;
  /** プレステージスキルの自動購入（SKILL SCRIPT） */
  skillAuto: boolean;
  /** アップデートの自動化（CONTAINMENT BREACH） */
  autoUpdate: boolean;
  /** アポカリプスを見たか */
  apocalypse: boolean;
  /** 最後に保存した時刻（BACKGROUND TASK） */
  lastSeen: number;
}

export function newSingularityState(): SingularityState {
  return {
    count: 0, runKeys: 0, bestGainRun: 0, sincePrestige: -1,
    tokens: 0, tokenPress: [0, 0, 0], prompts: [], spent: 0, presets: [null, null, null],
    automaton: newAutomaton(), mission: null, best: { entropy: 0, quarantine: 0, deadlock: 0, honeypot: 0 },
    updates: [null, null], backlog: 0,
    autoSing: false, autoToken: true, skillAuto: true, autoUpdate: true, apocalypse: false, lastSeen: 0,
  };
}

/** 読み込んだセーブの足りないところを埋める */
export function mergeSingularity(base: SingularityState, raw: Partial<SingularityState> | undefined): SingularityState {
  const r = raw ?? {};
  return {
    ...base, ...r,
    tokenPress: [...(r.tokenPress ?? base.tokenPress)] as [number, number, number],
    presets: Array.from({ length: 3 }, (_, i) => r.presets?.[i] ?? null),
    automaton: {
      normal: { ...base.automaton.normal, ...(r.automaton?.normal ?? {}) },
      prestige: [...(r.automaton?.prestige ?? [])],
    },
    best: { ...base.best, ...(r.best ?? {}) },
    updates: Array.from({ length: UPDATE_SLOTS_MAX }, (_, i) => r.updates?.[i] ?? null),
  };
}

/** オートマトンでクリアしたことにするレベル（resetRun から使う） */
export function automatonLevels(save: SaveData): Record<MissionId, number> {
  return save.sing.automaton.normal;
}
export function automatonPMissions(save: SaveData): PMissionId[] {
  return save.sing.automaton.prestige.filter((id) => PMISSIONS.some((m) => m.id === id));
}

/** すべての実績のうち、THE END 以外 */
export function allButTheEnd(save: SaveData): boolean {
  return ACHIEVEMENTS.every((a) => a.id === ACH.theEnd || save.achievements.includes(a.id));
}
