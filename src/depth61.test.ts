import { afterEach, describe, expect, it } from 'vitest';
import { Decimal } from './big';
import { checkAchievements, rowDone } from './achievements';
import { ADDONS, poolFor } from './addons';
import { SIM_HZ } from './config';
import { addItem, autoMerge, newItem, rollDrop } from './inventory';
import { canChallenge, missionStage, newMissionState, recordClear, syncFormula } from './missions';
import { emptyMods, type Mods } from './mods';
import { makeRng } from './rng';
import { newSave } from './save';
import { StageSim } from './sim';
import { buildStats, emptyLevels, isMaxed, UPGRADE_BY_ID } from './upgrades';

afterEach(() => syncFormula(newMissionState()));

const stats = (mods: Partial<Mods>, levels = emptyLevels()) => buildStats(levels, { ...emptyMods(), ...mods });
const run = (sim: StageSim, seconds: number) => {
  for (let i = 0; i < SIM_HZ * seconds && sim.state === 'running'; i++) sim.step(1 / SIM_HZ);
};

describe('深度61〜80のアドオン', () => {
  it('深度61〜70と71〜80で落ちる3種類', () => {
    expect(poolFor(65).map((a) => a.id).sort()).toEqual(['botnet', 'cryptojacker', 'ddos']);
    expect(poolFor(75).map((a) => a.id).sort()).toEqual(['keylogger', 'privesc', 'sqli']);
  });
  it('Botnet: ボールが上限の間だけ衝突ごとの威力上昇が上がる', () => {
    const st = stats({ capHitGainPct: 1 }, { ...emptyLevels(), hitGain: 10 });
    const sim = new StageSim(5, st, 3, 1);
    expect(sim.balls.length).toBe(1);
    expect(sim.hitGain).toBeCloseTo(0.5);
    sim.balls.push({ ...sim.balls[0] }, { ...sim.balls[0] });
    expect(sim.hitGain).toBeCloseTo(1);
  });
  it('PrivilegeEscalation: 同じ層にいる間、威力が上がり続け、層を壊すと戻る', () => {
    const sim = new StageSim(30, stats({ timePowerPct: 0.1 }), 500, 1);
    const before = sim.powerMult;
    run(sim, 5);
    expect(sim.cur).toBe(0);
    expect(sim.powerMult).toBeCloseTo(before + 0.5, 1);
  });
  it('SQLInjection: クリティカルのダメージ倍率が上がる', () => {
    expect(stats({ critMultAdd: 1.5 }, emptyLevels()).critMult).toBeCloseTo(4.5);
  });
  it('Cryptojacker: 上限でクリアしたら、クリアボーナスに倍率がかかる', () => {
    const bonus = (capClearPct: number, cap: number) => {
      const sim = new StageSim(1, stats({ capClearPct }, { ...emptyLevels(), power: 60, startBalls: 5 }), cap, 1);
      let b = 0;
      for (let i = 0; i < SIM_HZ * 30 && sim.state === 'running'; i++) b += sim.step(1 / SIM_HZ).bonus.toNumber();
      return b;
    };
    expect(bonus(1, 3) / bonus(0, 3)).toBeCloseTo(2);
    expect(bonus(1, 5000)).toBeCloseTo(bonus(0, 5000));
  });
  it('Keylogger: 落ちたアドオンのレア度が上がることがある', () => {
    const st = newSave().addons;
    const rand = makeRng(9);
    let up = 0;
    let base = 0;
    for (let i = 0; i < 3000; i++) {
      up += rollDrop(st, 75, 1, rand, 1)!.rarity;
      base += rollDrop(st, 75, 1, rand, 0)!.rarity;
    }
    expect(up - base).toBeCloseTo(3000, -2);
  });
  it('過剰複製の倍率 +% で、上限を超えたボール1個あたりの威力が上がる', () => {
    const sim = new StageSim(1, stats({ overflowPct: 1 }), 500, 1);
    sim.overflow = 500;
    expect(sim.overflowMult).toBeCloseTo(3);
  });
});

describe('深度60クリアで解放されるミッション', () => {
  it('深度60をクリアするまで挑めない', () => {
    const save = newSave();
    save.maxDepth = 60;
    expect(canChallenge(save, 'bandwidth', 1)).toBe(false);
    save.maxDepth = 61;
    expect(canChallenge(save, 'encryption', 1)).toBe(true);
  });
  it('BANDWIDTH CAP: ボールの上限が下がる', () => {
    const sim = new StageSim(61, stats({}, { ...emptyLevels(), startBalls: 50 }), 500, 1, missionStage('bandwidth', 5));
    expect(sim.balls.length).toBe(20);
    expect(sim.ballCap).toBe(20);
    expect(sim.layers[0].max).toEqual(new StageSim(85, stats({}), 500, 1).layers[0].max);
  });
  it('ENCRYPTION: クリティカル以外は削れない（レベル5）', () => {
    const none = new StageSim(61, stats({}, { ...emptyLevels(), power: 50 }), 500, 1, missionStage('encryption', 5));
    run(none, 3);
    expect(none.layers[0].hp).toBe(none.layers[0].max);
    const crit = new StageSim(61, stats({ critChance: 0.5 }, { ...emptyLevels(), power: 50 }), 500, 1, missionStage('encryption', 5));
    run(crit, 3);
    expect(crit.layers[0].hp.lt(crit.layers[0].max)).toBe(true);
  });
  it('ダブルクリティカルは、クリティカルにもう一度倍率をかける', () => {
    const dmg = (doubleCrit: number) => {
      const sim = new StageSim(85, stats({ critChance: 1, doubleCrit }, { ...emptyLevels(), power: 50 }), 500, 1);
      run(sim, 3);
      return sim.layers[0].max.sub(sim.layers[0].hp).toNumber();
    };
    expect(dmg(1) / dmg(0)).toBeCloseTo(3, 1);
  });
  it('報酬: 初期ボール数の式と、ボール速度の最大レベル', () => {
    const save = newSave();
    save.maxDepth = 61;
    for (let d = 1; d <= 3; d++) {
      recordClear(save, 'bandwidth', d);
      recordClear(save, 'encryption', d);
    }
    expect(UPGRADE_BY_ID.startBalls.value(10)).toBe(31);
    expect(isMaxed(UPGRADE_BY_ID.speed, 20)).toBe(false);
    expect(isMaxed(UPGRADE_BY_ID.speed, 25)).toBe(true);
  });
});

describe('実績5行目・6行目と自動合成', () => {
  it('条件を満たすと行がそろう', () => {
    const save = newSave();
    save.maxDepth = 81;
    save.stats = { ...save.stats, totalData: new Decimal(2e12), crits: 1e6, bestRarity: 4, bestMergedRarity: 4, maxOverflow: 10000 };
    save.missions.cleared = { packet: 5, repair: 1, rate: 1, bandwidth: 1, encryption: 1, timebomb: 0, lockdown: 0 };
    const item = newItem(save.addons, 'boost', 3, makeRng(1));
    addItem(save.addons, item);
    save.addons.equipped = [item.uid];
    save.addons.discovered = ADDONS.slice(0, 12).map((a) => a.id);
    checkAchievements(save);
    expect(rowDone(save, 4)).toBe(true);
    expect(rowDone(save, 5)).toBe(true);
  });
  it('ZERO-DAY の実績は、合成で作ったときだけ達成する', () => {
    const save = newSave();
    save.stats.bestRarity = 4;
    checkAchievements(save);
    expect(save.achievements).not.toContain('zero_day');
    save.stats.bestMergedRarity = 4;
    checkAchievements(save);
    expect(save.achievements).toContain('zero_day');
  });
  it('自動合成は指定したレア度までを、続けて合成する', () => {
    const st = newSave().addons;
    const rand = makeRng(2);
    for (let i = 0; i < 9; i++) addItem(st, newItem(st, 'boost', 0, rand));
    addItem(st, newItem(st, 'miner', 0, rand));
    const made = autoMerge(st, 1, rand);
    expect(made.map((m) => m.rarity)).toEqual([1, 1, 1, 2]);
    expect(st.items.map((i) => `${i.id}${i.rarity}`).sort()).toEqual(['boost2', 'miner0']);
    // RARE までしか使わないので、EPIC は合成しない
    expect(autoMerge(st, 0, rand)).toEqual([]);
  });
});
