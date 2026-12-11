import { afterEach, describe, expect, it } from 'vitest';
import { Decimal } from './big';
import { checkAchievements, rowDone } from './achievements';
import { SIM_HZ } from './config';
import { addItem, currentStats, merge, newItem, reroll, substituteCost } from './inventory';
import {
  canChallenge, hasUnlock, missionMods, missionStage, MISSIONS, recordClear, syncFormula,
} from './missions';
import { emptyMods } from './mods';
import { makeRng } from './rng';
import { newMissionState } from './missions';
import { newSave } from './save';
import { StageSim } from './sim';
import { buildStats, emptyLevels, formula, UPGRADE_BY_ID } from './upgrades';

afterEach(() => syncFormula(newMissionState()));

const run = (sim: StageSim, seconds: number) => {
  for (let i = 0; i < SIM_HZ * seconds && sim.state === 'running'; i++) sim.step(1 / SIM_HZ);
};

describe('ミッションのステージ', () => {
  it('層はレベル1で10枚、レベルが上がるごとに2枚増える', () => {
    const stats = buildStats(emptyLevels());
    expect([1, 2, 3, 4, 5].map((d) => new StageSim(41, stats, 500, 1, missionStage('rate', d)).layers.length)).toEqual([10, 12, 14, 16, 18]);
  });
  it('層は10枚、固さはレベルごとの深度の層と同じ', () => {
    const stats = buildStats(emptyLevels());
    const sim = new StageSim(41, stats, 2000, 1, missionStage('repair', 1));
    expect(sim.layers.length).toBe(10);
    expect(sim.boss).toBe(false);
    expect(sim.layers[0].max).toEqual(new StageSim(38, stats, 2000, 1).layers[0].max);
  });
  it('PACKET LOSS: 1秒に決まった数のボールが消える', () => {
    const stats = buildStats({ ...emptyLevels(), startBalls: 50 });
    const sim = new StageSim(41, stats, 2000, 1, missionStage('packet', 3));
    run(sim, 2);
    expect(sim.balls.length).toBe(51 - 8);
  });
  it('SELF-REPAIR: 今の層の耐久値が回復する（最大値は超えない）', () => {
    const sim = new StageSim(41, buildStats(emptyLevels()), 2000, 1, missionStage('repair', 5));
    sim.layers[0].hp = sim.layers[0].max.mul(0.2);
    sim.balls.length = 0;
    sim.balls.push({ x: 100, y: 0, vx: 0, vy: -10000 }); // 当たらないように上へ飛ばす
    sim.step(0.5);
    expect(sim.layers[0].hp.div(sim.layers[0].max).toNumber()).toBeCloseTo(0.45, 2);
  });
  it('RATE LIMIT: 衝突ごとの威力上昇が固定される（最高レベルは 0）', () => {
    const stats = buildStats({ ...emptyLevels(), hitGain: 40 });
    const a = new StageSim(41, stats, 2000, 1, missionStage('rate', 1));
    expect(a.hitGain.toNumber()).toBe(1);
    const e = new StageSim(41, stats, 2000, 1, missionStage('rate', 5));
    run(e, 3);
    expect(e.shared.toNumber()).toBe(0);
  });
});

describe('ミッションの報酬', () => {
  it('レベルは1つ下をクリアすると挑める。報酬は初めてのときだけ', () => {
    const save = newSave();
    expect(canChallenge(save, 'packet', 1)).toBe(true);
    expect(canChallenge(save, 'packet', 2)).toBe(false);
    expect(recordClear(save, 'packet', 1)?.unlock).toBe('reroll');
    expect(recordClear(save, 'packet', 1)).toBeNull();
    expect(canChallenge(save, 'packet', 2)).toBe(true);
    expect(hasUnlock(save.missions, 'reroll')).toBe(true);
    expect(currentStats(save).split).toBe(1 + 3);
  });
  it('レベル3で強化の式が変わる', () => {
    const save = newSave();
    for (const m of MISSIONS) for (let d = 1; d <= 3; d++) recordClear(save, m.id, d);
    expect(formula).toMatchObject({ splitStep: 2, powerMilestone: 2.5, hitGainStep: 0.1 });
    expect(UPGRADE_BY_ID.split.value(10)).toBe(21);
    expect(UPGRADE_BY_ID.hitGain.value(10)).toBeCloseTo(1);
    // 画面上の Lv.25 で節目
    expect(UPGRADE_BY_ID.power.value(24) / UPGRADE_BY_ID.power.value(23)).toBeGreaterThan(2.4);
  });
  it('永続効果の合計', () => {
    const st = newMissionState();
    st.cleared = { packet: 0, repair: 4, rate: 2, bandwidth: 0, encryption: 0, timebomb: 0, lockdown: 0 };
    const m = missionMods(st);
    expect(m.powerPct).toBeCloseTo(0.5);
    expect(m.critChance).toBeCloseTo(0.05);
    expect(m.critMultAdd).toBe(1);
    expect(m.hitGainPct).toBeCloseTo(0.25);
    expect(m.startSharedHits).toBe(100);
  });
  it('ステージ開始時の共有の威力', () => {
    const stats = buildStats({ ...emptyLevels(), hitGain: 20 }, { ...emptyMods(), startSharedHits: 100 });
    expect(new StageSim(5, stats, 2000, 1).shared).toBeCloseTo(100);
  });
});

describe('フラグメントの使い道', () => {
  it('合成の不足分をフラグメントで補える', () => {
    const st = newSave().addons;
    const rand = makeRng(3);
    const a = newItem(st, 'boost', 1, rand);
    addItem(st, a);
    expect(substituteCost(st, a)).toEqual({ missing: 2, cost: 18 });
    st.fragments = 17;
    expect(typeof merge(st, a.uid, rand, true)).toBe('string');
    st.fragments = 20;
    const made = merge(st, a.uid, rand, true);
    expect(typeof made).not.toBe('string');
    expect(st.fragments).toBe(2);
  });
  it('リロールで数値が変わり、フラグメントが減る', () => {
    const st = newSave().addons;
    const rand = makeRng(4);
    const a = newItem(st, 'exploit', 3, rand);
    addItem(st, a);
    st.fragments = 100;
    const before = a.main;
    reroll(st, a.uid, rand);
    expect(a.main).not.toBe(before);
    expect(a.extras.length).toBe(1);
    expect(st.fragments).toBe(40);
  });
});

describe('実績3行目・4行目', () => {
  it('条件を満たすと行がそろう', () => {
    const save = newSave();
    save.maxDepth = 61;
    save.stats = { ...save.stats, layersBroken: 2000, totalData: new Decimal(2e9), addonDrops: 5, merges: 1, crits: 10000, addonsGot: 50, bestRarity: 3, maxBalls: 500 };
    save.levels.power = 12;
    save.missions.cleared = { packet: 3, repair: 1, rate: 1, bandwidth: 0, encryption: 0, timebomb: 0, lockdown: 0 };
    checkAchievements(save);
    expect(rowDone(save, 2)).toBe(true);
    expect(rowDone(save, 3)).toBe(true);
  });
});

describe('Rootkit', () => {
  it('ボス戦と通常ミッションで威力が上がり、通常のステージでは上がらない', () => {
    const mods = emptyMods();
    mods.bossMissionPowerPct = 1;
    const stats = buildStats(emptyLevels(), mods);
    const base = new StageSim(21, buildStats(emptyLevels()), 500, 1).powerMult;
    expect(new StageSim(21, stats, 500, 1).powerMult).toBe(base);
    expect(new StageSim(20, stats, 500, 1).powerMult).toBe(base + 1);
    expect(new StageSim(41, stats, 500, 1, missionStage('rate', 1)).powerMult).toBe(base + 1);
  });
});
