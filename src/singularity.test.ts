import { afterEach, describe, expect, it } from 'vitest';
import { Decimal } from './big';
import { ACHIEVEMENTS, ROWS, rowDone } from './achievements';
import { fragmentsFor, PLUS_FRAGMENT_COST, ZERO_DAY } from './addons';
import { addItem, currentStats, dismantle, dismantleUpTo, inventory, newItem, noteItem, rerollCost, substituteCost } from './inventory';
import { pfx } from './pfx';
import {
  applyAutomaton, autoBuyNodes, buyNode, doPrestige, keyGain, NODES, nodeCost, nodeLevel, pmCleared, prestigeMults, resetRun, startPMission, syncPrestige,
} from './prestige';
import { makeRng } from './rng';
import { newSave, type SaveData } from './save';
import {
  ACH, assignPrompt, backlogClear, basePatches, buildNormalAutomaton, buildPMissionAutomaton, canPressToken, canSingularity,
  computeTotal, deepLearningMult, doSingularity, endSMission, freeCompute, freeTokens, loadPreset, patchesFor, patchSeconds,
  pressToken, promptCost, recordSMission, resetPrompts, runCiCd, savePreset, SING_KEYS, smDepth, smOpen, startSMission,
  startUpdate, takeUpdate, tickUpdates, tokenNeed, updateRemaining, updateSeconds, updateSlotCount,
} from './singularity';
import { costAt, emptyLevels, UPGRADE_BY_ID } from './upgrades';

const fresh = () => {
  const s = newSave();
  syncPrestige(s);
  return s;
};
afterEach(() => syncPrestige(newSave()));

/** その行の実績をすべて達成したことにする */
const completeRow = (s: SaveData, row: number) => {
  for (const a of ACHIEVEMENTS) if (a.row === row && !s.achievements.includes(a.id)) s.achievements.push(a.id);
  syncPrestige(s);
};
const give = (s: SaveData, ...ids: string[]) => {
  for (const id of ids) if (!s.achievements.includes(id)) s.achievements.push(id);
  syncPrestige(s);
};
/** シンギュラリティできる状態にする */
const ready = (s: SaveData) => {
  completeRow(s, 10);
  s.sing.runKeys = SING_KEYS;
};

describe('実績10〜16行目', () => {
  it('本編は16行・80個あり、id が重ならない（17行目からは大型DLC）', () => {
    const main = ACHIEVEMENTS.filter((a) => a.row < 16);
    expect(ROWS.filter((r) => r.row < 16).length).toBe(16);
    expect(main.length).toBe(80);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (let r = 0; r < 16; r++) expect(ACHIEVEMENTS.filter((a) => a.row === r).length).toBe(5);
  });
  it('THE END は、ほかのすべての実績を集めると達成', () => {
    const s = fresh();
    const end = ACHIEVEMENTS.find((a) => a.id === ACH.theEnd)!;
    s.achievements = ACHIEVEMENTS.filter((a) => a.id !== ACH.theEnd).slice(1).map((a) => a.id);
    expect(end.check(s)).toBe(false);
    s.achievements = ACHIEVEMENTS.filter((a) => a.id !== ACH.theEnd).map((a) => a.id);
    expect(end.check(s)).toBe(true);
  });
  it('AUTOPILOT は前のプレステージから300秒以内のプレステージ、JACKPOT は1回で500キー', () => {
    const s = fresh();
    s.maxDepth = 101;
    doPrestige(s);
    expect(s.stats.autopilot).toBe(false);
    s.sing.sincePrestige = 301;
    s.maxDepth = 101;
    doPrestige(s);
    expect(s.stats.autopilot).toBe(false);
    s.sing.sincePrestige = 299;
    s.maxDepth = 250;
    doPrestige(s);
    expect(s.stats.autopilot).toBe(true);
    expect(s.stats.bestKeyGain).toBeGreaterThanOrEqual(500);
    expect(s.sing.runKeys).toBe(10 + 10 + s.stats.bestKeyGain);
  });
});

describe('シンギュラリティ', () => {
  it('11行目をそろえ、その周回でキーを累計20,000個手に入れるとできる', () => {
    const s = fresh();
    s.sing.runKeys = SING_KEYS;
    expect(canSingularity(s)).toBe(false);
    completeRow(s, 10);
    expect(canSingularity(s)).toBe(true);
    s.sing.runKeys = SING_KEYS - 1;
    expect(canSingularity(s)).toBe(false);
  });
  it('キー・プレステージスキル・回数・プレステージミッションもリセットし、トークンなどは残る', () => {
    const s = fresh();
    ready(s);
    s.prestige.keys = 5000;
    s.prestige.count = 12;
    s.prestige.nodes = { n11: 1, n12: 1 };
    s.prestige.cleared = ['manual', 'thin'];
    s.sing.tokens = 4;
    s.sing.best.entropy = 30;
    s.addons.unlocked = true;
    const item = newItem(s.addons, 'boost', 4, makeRng(1));
    addItem(s.addons, item);
    s.addons.equipped[0] = item.uid;
    expect(doSingularity(s)).not.toBeNull();
    expect(s.sing.count).toBe(1);
    expect(s.prestige).toMatchObject({ keys: 0, count: 0, nodes: {}, cleared: [] });
    expect(s.sing.runKeys).toBe(0);
    expect(s.sing.tokens).toBe(4);
    expect(s.sing.best.entropy).toBe(30);
    // 置き土産（プレステージスキル）はシンギュラリティでは効かない
    expect(s.addons.items.length).toBe(0);
  });
  it('PERSISTENCE で装備中が、SAFE HARBOR ですべてのアドオンが、TOKENIZER でフラグメントが残る。SUPERINTELLIGENCE でスキルが残る', () => {
    const s = fresh();
    ready(s);
    give(s, ACH.persistence, ACH.tokenizer, ACH.superintelligence);
    s.prestige.nodes = { n11: 1 };
    s.addons.fragments = 77;
    const a = newItem(s.addons, 'boost', 2, makeRng(1));
    const b = newItem(s.addons, 'miner', 2, makeRng(2));
    addItem(s.addons, a);
    addItem(s.addons, b);
    s.addons.equipped[0] = a.uid;
    doSingularity(s);
    expect(s.addons.items.map((i) => i.uid)).toEqual([a.uid]);
    // 残したフラグメント 77 ＋ 失った b（RARE）を分解したぶん 10
    expect(s.addons.fragments).toBe(87);
    expect(s.prestige.nodes.n11).toBe(1);
    s.sing.runKeys = SING_KEYS;
    give(s, ACH.safeHarbor);
    addItem(s.addons, b);
    doSingularity(s);
    expect(s.addons.items.length).toBe(2);
  });
  it('WARM START: 前の周回で1回にもらった最大のキーの10%', () => {
    const s = fresh();
    ready(s);
    give(s, ACH.warmStart);
    s.sing.bestGainRun = 1234;
    doSingularity(s);
    expect(s.prestige.keys).toBe(123);
  });
  it('プレステージミッション・シンギュラリティミッション・ミッションの挑戦中はできない', () => {
    const s = fresh();
    ready(s);
    s.prestige.mission = 'thin';
    expect(canSingularity(s)).toBe(false);
    s.prestige.mission = null;
    s.sing.mission = 'entropy';
    expect(canSingularity(s)).toBe(false);
  });
});

describe('トークン', () => {
  it('3つのボタン: データ 1e30 から ×1,000、キー 20,000 から ×3、シンギュラリティ 1・2・4・7・11回', () => {
    const s = fresh();
    expect([0, 1, 2].map((i) => tokenNeed(s, i))).toEqual([1e30, 20000, 1]);
    s.sing.tokenPress = [2, 2, 4];
    expect(tokenNeed(s, 0)).toBeCloseTo(1e36, -25);
    expect(tokenNeed(s, 1)).toBe(180000);
    expect(tokenNeed(s, 2)).toBe(11);
  });
  it('1回目のシンギュラリティのあとに押せる。押してもデータやキーは減らない', () => {
    const s = fresh();
    s.prestige.keys = 30000;
    expect(canPressToken(s, 1)).toBe(false);
    s.sing.count = 1;
    expect(pressToken(s, 1)).toBe(true);
    expect(s.prestige.keys).toBe(30000);
    expect(s.sing.tokens).toBe(1);
    expect(canPressToken(s, 1)).toBe(false);
    expect(pressToken(s, 2)).toBe(true);
    expect(canPressToken(s, 2)).toBe(false);
  });
});

describe('プロンプト', () => {
  const setup = (tokens: number) => {
    const s = fresh();
    give(s, ACH.eventHorizon);
    s.sing.tokens = tokens;
    return s;
  };
  it('1つ割り当てるごとに、ほかの行のコストが +2（同じ行は上がらない）', () => {
    const s = setup(30);
    expect([0, 1, 2].map((r) => promptCost(s, r))).toEqual([1, 3, 5]);
    expect(assignPrompt(s, 'amplify')).toBeNull();
    expect([0, 1, 2].map((r) => promptCost(s, r))).toEqual([1, 5, 7]);
    expect(assignPrompt(s, 'summarize')).toBeNull();
    expect([0, 1, 2].map((r) => promptCost(s, r))).toEqual([1, 7, 9]);
    expect(assignPrompt(s, 'distill')).toBeNull();
    expect(freeTokens(s)).toBe(30 - 1 - 1 - 7);
    expect(promptCost(s, 0)).toBe(3);
  });
  it('トークンが足りなければ割り当てられない。リセットするとシンギュラリティと同じものがリセットされ、コストも戻る', () => {
    const s = setup(2);
    expect(assignPrompt(s, 'distill')).not.toBeNull();
    expect(assignPrompt(s, 'amplify')).toBeNull();
    s.prestige.keys = 99;
    resetPrompts(s);
    expect(s.sing.prompts).toEqual([]);
    expect(freeTokens(s)).toBe(2);
    expect(s.prestige.keys).toBe(0);
  });
  it('AMPLIFY ×100、SUMMARIZE ×100、FINE-TUNE は強化の値 v を v × max(100, v) に、CHAIN OF THOUGHT はクリティカル倍率 ×3・ダブル +20%', () => {
    const s = setup(100);
    s.levels = { ...emptyLevels(), hitGain: 10 };
    const before = currentStats(s);
    for (const id of ['amplify', 'summarize', 'finetune', 'cot'] as const) assignPrompt(s, id);
    const after = currentStats(s);
    expect(after.finalPowerMult / before.finalPowerMult).toBeCloseTo(100);
    expect(after.dataMult / before.dataMult).toBeCloseTo(100);
    expect(after.hitGain.div(before.hitGain).toNumber()).toBeCloseTo(100);
    expect(after.critMult / before.critMult).toBeCloseTo(3);
    expect(after.doubleCrit - before.doubleCrit).toBeCloseTo(0.2);
    // 強化の値が 100 を超えると2乗
    s.levels = { ...emptyLevels(), hitGain: 123 };
    const v = UPGRADE_BY_ID.hitGain.value(123);
    expect(v).toBeGreaterThan(100);
    const sq = currentStats(s).hitGain.toNumber();
    s.sing.prompts = [];
    expect(sq / currentStats(s).hitGain.toNumber()).toBeCloseTo(v);
  });
  it('DISTILL はキーが 1.5 乗、SIMULATION はプレステージ回数 ×64、ATTENTION は4行目 ×1.5', () => {
    const s = setup(100);
    s.maxDepth = 101;
    s.prestige.nodes = { n11: 1, n41: 2 };
    s.prestige.count = 2;
    const p0 = prestigeMults(s).power;
    expect(p0).toBeCloseTo(3 * 4);
    expect(keyGain(s)).toBe(10);
    assignPrompt(s, 'distill');
    expect(keyGain(s)).toBe(Math.floor(10 ** 1.5));
    assignPrompt(s, 'simulation');
    expect(prestigeMults(s).power).toBeCloseTo((1 + 128) * 4);
    assignPrompt(s, 'attention');
    expect(prestigeMults(s).power).toBeCloseTo((1 + 128) * 9);
  });
  it('SELF-IMPROVE は ×(1 + シンギュラリティ回数)³、DEEP LEARNING は深度200から大きく', () => {
    const s = setup(100);
    s.sing.count = 2;
    assignPrompt(s, 'selfimprove');
    expect(prestigeMults(s).power).toBeCloseTo(27);
    expect(deepLearningMult(101)).toBeCloseTo(2.01);
    expect(deepLearningMult(200)).toBeCloseTo(3);
    expect(deepLearningMult(220)).toBeCloseTo(3 * 1.1 ** 20);
  });
  it('PARALLELIZE は累計データの桁数1つごとに初期ボール数・増殖数 +10%', () => {
    const s = setup(100);
    s.levels = { ...emptyLevels(), startBalls: 99, split: 99 };
    const before = currentStats(s);
    s.stats.totalData = new Decimal(1e18);
    assignPrompt(s, 'parallelize');
    const after = currentStats(s);
    expect(after.startBalls).toBe(Math.round(before.startBalls * 2.8));
    expect(after.split).toBe(Math.round(before.split * 2.8));
  });
  it('LOADOUT: プリセットに保存し、切り替えるとリセットして割り当て直す', () => {
    const s = setup(10);
    assignPrompt(s, 'amplify');
    assignPrompt(s, 'distill');
    savePreset(s, 0);
    resetPrompts(s);
    assignPrompt(s, 'summarize');
    const r = loadPreset(s, 0);
    expect(r?.assigned).toBe(2);
    expect(s.sing.prompts).toEqual(['amplify', 'distill']);
  });
});

describe('オートマトンとコンピュート', () => {
  it('EVENT HORIZON で6個。シンギュラリティミッションの記録10深度ごとに1個（1つで16個まで）', () => {
    const s = fresh();
    expect(computeTotal(s)).toBe(0);
    give(s, ACH.eventHorizon);
    expect(computeTotal(s)).toBe(6);
    s.sing.best = { entropy: 59, quarantine: 300, deadlock: 0, honeypot: 10 };
    expect(computeTotal(s)).toBe(6 + 5 + 16 + 0 + 1);
  });
  it('通常ミッションは1レベル1（レベル1から順に）、プレステージミッションは1つ5', () => {
    const s = fresh();
    give(s, ACH.eventHorizon);
    expect(buildNormalAutomaton(s, 'packet')).toBeNull();
    expect(buildPMissionAutomaton(s, 'thin')).toBeNull();
    expect(freeCompute(s)).toBe(0);
    expect(buildNormalAutomaton(s, 'packet')).not.toBeNull();
  });
  it('プレステージ・シンギュラリティの直後に、作ったミッションをクリアしたことになる（ZERO-DAY ももらえる）', () => {
    const s = fresh();
    give(s, ACH.eventHorizon);
    s.sing.best.entropy = 100;
    for (let i = 0; i < 5; i++) buildNormalAutomaton(s, 'packet');
    buildPMissionAutomaton(s, 'narrow');
    ready(s);
    s.addons.unlocked = true;
    doSingularity(s, makeRng(3));
    expect(s.missions.cleared.packet).toBe(5);
    expect(s.addons.items.some((i) => i.id === 'forkbomb' && i.rarity === ZERO_DAY)).toBe(true);
    expect(pmCleared(s, 'narrow')).toBe(true);
    s.maxDepth = 101;
    doPrestige(s);
    expect(s.missions.cleared.packet).toBe(5);
  });
  it('applyAutomaton: 作った直後（と読み込んだとき）にも、作ったミッションをクリアしたことにする。挑戦中のプレステージミッションは除く', () => {
    const s = fresh();
    give(s, ACH.eventHorizon);
    s.sing.best.entropy = 100;
    s.addons.unlocked = true;
    for (let i = 0; i < 3; i++) buildNormalAutomaton(s, 'packet');
    buildPMissionAutomaton(s, 'narrow');
    buildPMissionAutomaton(s, 'thin');
    s.prestige.mission = 'thin';
    const r = applyAutomaton(s, makeRng(1));
    expect(r.replayedLevels).toBe(3);
    expect(s.missions.cleared.packet).toBe(3);
    expect(pmCleared(s, 'narrow')).toBe(true);
    expect(pmCleared(s, 'thin')).toBe(false);
    // 2回目は何も起きない
    expect(applyAutomaton(s, makeRng(2)).replayedLevels).toBe(0);
  });
  it('BACKLOG: 一番上の未クリアのレベルをクリアした状態にする（まだ解放されていないミッションも対象）', () => {
    const s = fresh();
    s.missions.cleared.packet = 5;
    s.missions.cleared.repair = 2;
    expect(backlogClear(s)).toMatchObject({ id: 'repair', diff: 3 });
    for (const id of ['repair', 'rate', 'bandwidth', 'encryption', 'timebomb'] as const) s.missions.cleared[id] = 5;
    expect(backlogClear(s)).toMatchObject({ id: 'lockdown', diff: 1 });
  });
});

describe('シンギュラリティミッション', () => {
  it('12行目で解放。1つ目から順に（前のミッションで深度25に到達すると次）', () => {
    const s = fresh();
    expect(smOpen(s, 'entropy')).toBe(false);
    completeRow(s, 11);
    expect(smOpen(s, 'entropy')).toBe(true);
    expect(smOpen(s, 'quarantine')).toBe(false);
    s.sing.best.entropy = 24;
    expect(smOpen(s, 'quarantine')).toBe(false);
    s.sing.best.entropy = 25;
    expect(smOpen(s, 'quarantine')).toBe(true);
  });
  it('始めるとシンギュラリティと同じものがリセットされ、弱体化がかかる', () => {
    const s = fresh();
    completeRow(s, 11);
    s.sing.best = { entropy: 100, quarantine: 100, deadlock: 100, honeypot: 0 };
    s.prestige.keys = 50;
    startSMission(s, 'entropy');
    expect(s.prestige.keys).toBe(0);
    expect(pfx.damageExp).toBe(0.25);
    expect(currentStats(s).damageExp).toBeCloseTo(0.25);
    endSMission(s);
    startSMission(s, 'quarantine');
    // QUARANTINE: 層が3枚（ボスは6枚）、耐久値は120階層深いもの
    expect(pfx.quarantine).toBe(true);
    expect(pfx.smHpDepth).toBe(120);
    endSMission(s);
    expect(pfx.quarantine).toBe(false);
    expect(pfx.smHpDepth).toBe(0);
    const upCost = costAt(UPGRADE_BY_ID.power, 3);
    const skillCost = nodeCost(s, 'n11');
    startSMission(s, 'deadlock');
    // STARVATION: 毎秒ランダムなボールが消え、耐久値は85階層深いもの（値段は変わらない）
    expect(pfx.ballVanish).toBe(true);
    expect(pfx.smHpDepth).toBe(85);
    expect(costAt(UPGRADE_BY_ID.power, 3).toNumber()).toBeCloseTo(upCost.toNumber());
    expect(nodeCost(s, 'n11')).toBe(skillCost);
    endSMission(s);
    expect(pfx.ballVanish).toBe(false);
    const base = currentStats(s);
    startSMission(s, 'honeypot');
    // HONEYPOT: 当たるたびに逆探知ゲージが 4% 進み、耐久値は120階層深いもの（速度と逆探知の倍率は変わらない）
    expect(pfx.tracePerHit).toBe(0.04);
    expect(pfx.smHpDepth).toBe(120);
    expect(currentStats(s).speed).toBeCloseTo(base.speed);
    expect(currentStats(s).traceMult).toBeCloseTo(base.traceMult);
    endSMission(s);
    expect(pfx.tracePerHit).toBe(0);
  });
  it('記録は到達した最も深い深度（下がらない）。効果は14行目で ×2', () => {
    const s = fresh();
    completeRow(s, 11);
    startSMission(s, 'entropy');
    s.maxDepth = 42;
    expect(recordSMission(s)).toBe(true);
    s.maxDepth = 30;
    expect(recordSMission(s)).toBe(false);
    endSMission(s);
    expect(s.sing.best.entropy).toBe(42);
    expect(prestigeMults(s).power).toBeCloseTo(43 ** 2);
    completeRow(s, 13);
    expect(smDepth(s, 'entropy')).toBe(84);
    expect(prestigeMults(s).power).toBeCloseTo(85 ** 2);
  });
  it('挑戦中もプレステージはでき、プレステージミッションは受けられない', () => {
    const s = fresh();
    completeRow(s, 8);
    completeRow(s, 11);
    startSMission(s, 'entropy');
    s.maxDepth = 101;
    expect(doPrestige(s)).not.toBeNull();
    expect(s.sing.mission).toBe('entropy');
    expect(startPMission(s, 'thin')).toBeNull();
  });
  it('QUARANTINE の効果は初期ボール数 +d、増殖数 +d/10。STARVATION は強化のレベル1つごとにデータ +d/100%', () => {
    const s = fresh();
    s.levels = { ...emptyLevels(), dataGain: 50 };
    const before = currentStats(s);
    s.sing.best = { entropy: 0, quarantine: 35, deadlock: 40, honeypot: 0 };
    const after = currentStats(s);
    expect(after.startBalls - before.startBalls).toBe(35);
    expect(after.split - before.split).toBe(3);
    expect(after.dataMult / before.dataMult).toBeCloseTo((1 + 50 * 0.004) / 1, 5);
  });
});

describe('アップデート', () => {
  const setup = () => {
    const s = fresh();
    give(s, ACH.patchNotes);
    s.addons.unlocked = true;
    return s;
  };
  it('パッチの数は 25 × 1.275^(段階 − 1)（レア度では変わらない）。i 個目は 0.1秒 × i²', () => {
    expect(['boost', 'overclock', 'brute', 'exploit', 'overload', 'heartbleed', 'ddos', 'sqli', 'payload', 'blueprint'].map((id) => basePatches(id as never)))
      .toEqual([25, 32, 41, 52, 66, 84, 107, 137, 175, 223]);
    const s = setup();
    expect(patchSeconds(s, 1)).toBeCloseTo(0.1);
    expect(patchSeconds(s, 3)).toBeCloseTo(0.9);
  });
  it('PRUNING はパッチ ÷ √(1 + 回数 ÷ 64)、BATCH・HOTFIX は速さ ×2、HONEYPOT は +d%', () => {
    const s = setup();
    give(s, ACH.eventHorizon);
    s.sing.tokens = 100;
    s.prestige.count = 1;
    assignPrompt(s, 'pruning');
    assignPrompt(s, 'simulation');
    expect(patchesFor(s, 'boost')).toBe(Math.ceil(25 / Math.sqrt(2)));
    assignPrompt(s, 'batch');
    give(s, ACH.hotfix);
    s.sing.best.honeypot = 50;
    expect(patchSeconds(s, 1)).toBeCloseTo(0.1 / (4 * 1.5));
  });
  it('枠に入れてパッチを当て終わると、レア度が2段階下がった + になる。受け取るとインベントリへ', () => {
    const s = setup();
    const common = newItem(s.addons, 'boost', 1, makeRng(1));
    const item = newItem(s.addons, 'boost', 4, makeRng(2));
    addItem(s.addons, common);
    addItem(s.addons, item);
    expect(startUpdate(s, common.uid, 0)).not.toBeNull();
    expect(startUpdate(s, item.uid, 1)).not.toBeNull();
    expect(updateSlotCount(s)).toBe(1);
    expect(startUpdate(s, item.uid, 0)).toBeNull();
    expect(inventory(s.addons).some((i) => i.uid === item.uid)).toBe(false);
    const total = updateRemaining(s, s.sing.updates[0]!);
    expect(total).toBeCloseTo((0.1 * 25 * 26 * 51) / 6, 3);
    tickUpdates(s, total / 2);
    expect(s.sing.updates[0]!.ready).toBe(false);
    const done = tickUpdates(s, total);
    expect(done.length).toBe(1);
    const u = s.sing.updates[0]!;
    expect(u).toMatchObject({ ready: true, item: { rarity: 2, plus: true, uid: item.uid } });
    expect(takeUpdate(s, 0)).toBeNull();
    expect(s.sing.updates[0]).toBeNull();
    expect(inventory(s.addons).find((i) => i.uid === item.uid)?.plus).toBe(true);
  });
  it('途中で取り出すとパッチはリセット。インベントリがいっぱいなら取り出せない。13行目で枠が2つ', () => {
    const s = setup();
    const item = newItem(s.addons, 'boost', 3, makeRng(2));
    addItem(s.addons, item);
    startUpdate(s, item.uid, 0);
    tickUpdates(s, 5);
    expect(s.sing.updates[0]!.done).toBeGreaterThan(0);
    s.addons.capacity = 0;
    expect(takeUpdate(s, 0)).not.toBeNull();
    s.addons.capacity = 30;
    expect(takeUpdate(s, 0)).toBeNull();
    startUpdate(s, item.uid, 0);
    expect(s.sing.updates[0]!.done).toBe(0);
    completeRow(s, 12);
    expect(updateSlotCount(s)).toBe(2);
  });
  it('HOTFIX は LEGENDARY + を手に入れると条件を満たす（持っていれば記録がなくても満たす）', () => {
    const s = setup();
    const hot = ACHIEVEMENTS.find((a) => a.id === 'hotfix')!;
    const epic = newItem(s.addons, 'boost', 2, makeRng(2), undefined, undefined, true);
    noteItem(s, epic);
    expect(hot.check(s)).toBe(false);
    const leg = newItem(s.addons, 'boost', 3, makeRng(2), undefined, undefined, true);
    noteItem(s, leg);
    expect(s.stats.bestPlusRarity).toBe(3);
    expect(hot.check(s)).toBe(true);
    const t = setup();
    addItem(t.addons, newItem(t.addons, 'boost', 4, makeRng(3), undefined, undefined, true));
    expect(hot.check(t)).toBe(true);
  });
  it('WARM START はシンギュラリティミッション中にプレステージスキルを4つ買う（始めるたびに数え直す）', () => {
    const s = fresh();
    const warm = ACHIEVEMENTS.find((a) => a.id === 'warm_start')!;
    s.prestige.keys = 1e30;
    expect(buyNode(s, 'n11')).toBeNull();
    expect(s.stats.smNodes).toBe(0);
    s.sing.mission = 'entropy';
    expect(NODES.some((n) => buyNode(s, n.id) === null)).toBe(true);
    expect(s.stats.smNodes).toBe(1);
    s.stats.smNodes = 6;
    expect(warm.check(s)).toBe(false);
    s.stats.smNodes = 7;
    expect(warm.check(s)).toBe(true);
    s.sing.mission = null;
    expect(warm.check(s)).toBe(false);
  });
  it('SCALING LAW はいずれかのシンギュラリティミッションで深度100。LOADOUT はミッション中に通常ミッションを10個クリア', () => {
    const s = fresh();
    const scaling = ACHIEVEMENTS.find((a) => a.id === 'scaling_law')!;
    const loadout = ACHIEVEMENTS.find((a) => a.id === 'loadout')!;
    s.sing.best = { entropy: 99, quarantine: 0, deadlock: 0, honeypot: 0 };
    expect(scaling.check(s)).toBe(false);
    s.sing.best.honeypot = 100;
    expect(scaling.check(s)).toBe(true);
    s.stats.smMissionClears = 10;
    expect(loadout.check(s)).toBe(false);
    s.sing.mission = 'entropy';
    s.stats.smMissionClears = 9;
    expect(loadout.check(s)).toBe(false);
    s.stats.smMissionClears = 10;
    expect(loadout.check(s)).toBe(true);
  });
  it('まとめて分解は RARE 以下（+ と装備中は除く）', () => {
    const s = setup();
    const st = s.addons;
    for (const r of [0, 1, 2] as const) addItem(st, newItem(st, 'boost', r, makeRng(r)));
    addItem(st, newItem(st, 'boost', 0, makeRng(9), undefined, undefined, true));
    expect(dismantleUpTo(st, 1).count).toBe(2);
    expect(st.items.map((i) => [i.rarity, !!i.plus])).toEqual([[2, false], [0, true]]);
  });
  it('オプションで、まとめて分解は効果時間の残った Blueprint を残す', () => {
    const s = setup();
    const st = s.addons;
    const live = newItem(st, 'blueprint', 1, makeRng(1));
    const spent = newItem(st, 'blueprint', 1, makeRng(2));
    addItem(st, live);
    addItem(st, spent);
    spent.used = 1e9;
    expect(dismantleUpTo(st, 1, true).count).toBe(1);
    expect(st.items.map((i) => i.uid)).toEqual([live.uid]);
    expect(dismantleUpTo(st, 1, false).count).toBe(1);
  });
  it('オプションで、同じ種類の ZERO-DAY を持っているアドオンはすぐに分解する（+ と通常は別）', () => {
    const s = setup();
    const st = s.addons;
    addItem(st, newItem(st, 'boost', 4, makeRng(1)));
    const f = st.fragments;
    expect(addItem(st, newItem(st, 'boost', 1, makeRng(2)), true)).toBe('duplicate');
    expect(st.fragments).toBeGreaterThan(f);
    expect(addItem(st, newItem(st, 'boost', 1, makeRng(3), undefined, undefined, true), true)).toBe('added');
    expect(addItem(st, newItem(st, 'miner', 1, makeRng(4)), true)).toBe('added');
    expect(addItem(st, newItem(st, 'boost', 1, makeRng(5)), false)).toBe('added');
  });
  it('リセットで失ったアドオンは、分解したぶんのフラグメントとして受け取れる', () => {
    const s = setup();
    const st = s.addons;
    addItem(st, newItem(st, 'boost', 2, makeRng(1)));
    addItem(st, newItem(st, 'miner', 0, makeRng(2), undefined, undefined, true));
    st.fragments = 5;
    const expected = fragmentsFor(2) + fragmentsFor(0, true);
    const r = resetRun(s, makeRng(3), 'singularity');
    expect(st.items.length).toBe(0);
    expect(r).toMatchObject({ lost: 2, refund: expected });
    expect(st.fragments).toBe(expected);
  });
  it('CI/CD: 5秒以内にアップデートが終わるなら、インベントリのものをすぐに + にする', () => {
    const s = setup();
    give(s, ACH.cicd, ACH.eventHorizon);
    const item = newItem(s.addons, 'boost', 4, makeRng(2));
    addItem(s.addons, item);
    expect(runCiCd(s).length).toBe(0);
    s.sing.tokens = 100;
    assignPrompt(s, 'pruning');
    assignPrompt(s, 'simulation');
    s.prestige.count = 30;
    // パッチ5個は 0.1 + 0.4 + 0.9 + 1.6 + 2.5 = 5.5秒。HOTFIX（速さ ×2）で 2.75秒になり対象になる
    expect(patchesFor(s, 'boost')).toBe(5);
    expect(updateSeconds(s, 'boost')).toBeCloseTo(5.5);
    expect(runCiCd(s).length).toBe(0);
    give(s, ACH.hotfix);
    expect(updateSeconds(s, 'boost')).toBeCloseTo(2.75);
    expect(runCiCd(s).length).toBe(1);
    expect(s.addons.items.find((i) => i.uid === item.uid)).toMatchObject({ rarity: 2, plus: true });
  });
  it('+ の合成・リロールのフラグメントは100倍。SALVAGE MODE で + の分解が100倍', () => {
    const s = setup();
    const plus = newItem(s.addons, 'boost', 2, makeRng(1), undefined, undefined, true);
    const normal = newItem(s.addons, 'boost', 2, makeRng(1));
    addItem(s.addons, plus);
    addItem(s.addons, normal);
    expect(rerollCost(plus)).toBe(rerollCost(normal) * PLUS_FRAGMENT_COST);
    expect(substituteCost(s.addons, plus).cost).toBe(substituteCost(s.addons, normal).cost * PLUS_FRAGMENT_COST);
    expect(fragmentsFor(2, true)).toBe(fragmentsFor(2));
    give(s, ACH.salvageMode);
    expect(dismantle(s.addons, plus.uid)).toBe(fragmentsFor(2) * 100);
  });
});

describe('ほかの実績の効果', () => {
  it('SKILL SCRIPT: 安いものから、同じコストなら左の列から買う', () => {
    const s = fresh();
    give(s, ACH.skillScript);
    s.prestige.keys = 1 + 6 + 6;
    expect(autoBuyNodes(s)).toBe(3);
    expect(['n11', 'n21', 'n12'].every((id) => nodeLevel(s, id as never) === 1)).toBe(true);
    expect(NODES.filter((n) => nodeLevel(s, n.id) > 0).length).toBe(3);
  });
  it('SECOND SINGULARITY: 圧縮の段階を選べる（1段階ごとにボール 1/10・威力 ×30・衝突ごとの威力上昇 ×300）', () => {
    const s = fresh();
    s.prestige.cleared = ['narrow'];
    s.prestige.compress = true;
    s.prestige.compressLevel = 3;
    expect(prestigeMults(s).compress).toBe(1);
    give(s, ACH.secondSingularity);
    const px = prestigeMults(s);
    expect(px.compress).toBe(3);
    expect(px.power).toBeCloseTo(30 ** 3);
    s.levels = { ...emptyLevels(), startBalls: 3000 };
    expect(currentStats(s).startBalls).toBe(Math.ceil(currentStats(s).startBalls));
  });
  it('SCALING LAW・ABSOLUTE ZERO・SOLITUDE・GRIDLOCK・MAELSTROM・THE END・SUPERINTELLIGENCE', () => {
    const s = fresh();
    s.levels = { ...emptyLevels(), hitGain: 5 };
    const before = currentStats(s);
    s.sing.tokens = 3;
    give(s, ACH.scalingLaw, ACH.absoluteZero, ACH.solitude, ACH.gridlock, ACH.maelstrom, ACH.theEnd, ACH.superintelligence);
    const after = currentStats(s);
    // HEAT DEATH と OVERPRODUCTION も深度1つごとに ×1.02（2026-12-17 に ×1,000 から変更）
    expect(after.hitGain.div(before.hitGain).toNumber()).toBeCloseTo(1.02);
    // SCALING LAW はトークン1つごとに ×1.2（3つで ×1.728）
    // MILLENNIUM は深度1つごとに ×1.02、THE END は ×100（2026-12-17 に変更）
    expect(after.finalPowerMult / before.finalPowerMult / (1.2 ** 3 * 1.02 * 100)).toBeCloseTo(1);
    s.depth = 100;
    expect(currentStats(s).finalPowerMult / before.finalPowerMult / (1.2 ** 3 * 1.02 ** 100 * 100)).toBeCloseTo(1);
    expect(after.dataMult / before.dataMult / (1.2 ** 3 * 1.02)).toBeCloseTo(1);
    // MAELSTROM の逆探知 ×0.5 は 2026-12-10 にパッチ半分（ZERO-DAY EXPLOIT）へ変更
    expect(after.traceMult / before.traceMult).toBeCloseTo(1);
    // SUPERINTELLIGENCE の指数 +0.1 は 2026-12-12 にスキルが残る効果へ変更
    expect(after.powerExp).toBeCloseTo(1);
    expect(rowDone(s, 15)).toBe(true);
  });
  it('MANUAL OVERRIDE: 記録より50浅い深度から始まる（記録が浅ければ深度1）。スキルは残らない', () => {
    const s = fresh();
    completeRow(s, 11);
    s.sing.best = { entropy: 180, quarantine: 30, deadlock: 0, honeypot: 0 };
    s.prestige.nodes = { n11: 1 };
    startSMission(s, 'entropy');
    expect(s.depth).toBe(1);
    expect(s.prestige.nodes).toEqual({});
    endSMission(s);
    give(s, ACH.rootAccess);
    s.prestige.nodes = { n11: 1 };
    startSMission(s, 'entropy');
    expect([s.depth, s.maxDepth]).toEqual([130, 130]);
    expect(s.prestige.nodes).toEqual({});
    endSMission(s);
    startSMission(s, 'quarantine');
    expect([s.depth, s.maxDepth]).toEqual([1, 1]);
  });
});
