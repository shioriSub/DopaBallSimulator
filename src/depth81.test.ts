import { afterEach, describe, expect, it } from 'vitest';
import { checkAchievements, rowDone } from './achievements';
import { ADDONS, compareItems, fragmentsFor, itemName, migrateItems, perks, PLUS_VALUES, poolFor, rollRarity } from './addons';
import { SIM_HZ } from './config';
import { addItem, currentStats, merge, noteItem, newItem, reroll } from './inventory';
import { canChallenge, missionStage, newMissionState, recordClear, syncFormula } from './missions';
import { emptyMods, type Mods } from './mods';
import { makeRng } from './rng';
import { newSave } from './save';
import { StageSim } from './sim';
import { layerHp } from './stage';
import { buildStats, emptyLevels, UPGRADE_BY_ID } from './upgrades';

afterEach(() => syncFormula(newMissionState()));

const stats = (mods: Partial<Mods>, levels = emptyLevels(), maxDepth = 1) => buildStats(levels, { ...emptyMods(), ...mods }, maxDepth);
const run = (sim: StageSim, seconds: number) => {
  for (let i = 0; i < SIM_HZ * seconds && sim.state === 'running'; i++) sim.step(1 / SIM_HZ);
};
/** ボールが当たらないようにする */
const noBalls = (sim: StageSim) => {
  sim.balls.length = 0;
  sim.balls.push({ x: 100, y: 0, vx: 0, vy: -1e7 });
};

describe('深度81〜100のアドオン', () => {
  it('深度81〜90と91〜100（101以降も）で落ちる3種類', () => {
    expect(poolFor(85).map((a) => a.id).sort()).toEqual(['exfiltration', 'payload', 'persistence']);
    expect(poolFor(95).map((a) => a.id).sort()).toEqual(['daemon', 'rowhammer', 'typosquatting']);
  });
  it('深度101以降は100階層ごとにループする', () => {
    const ids = (d: number) => poolFor(d).map((a) => a.id).sort();
    expect(ids(101)).toEqual(ids(1));
    expect(ids(110)).toEqual(ids(10));
    expect(ids(135)).toEqual(ids(35));
    expect(ids(200)).toEqual(ids(100));
    expect(ids(201)).toEqual(ids(1));
    expect(ids(1295)).toEqual(ids(95));
  });
  it('Payload: クリアしたミッションのレベルの数だけ威力が上がる', () => {
    const save = newSave();
    save.addons.unlocked = true;
    const item = newItem(save.addons, 'payload', 0, makeRng(1), 1);
    addItem(save.addons, item);
    save.addons.equipped = [item.uid];
    expect(currentStats(save).powerMult).toBeCloseTo(1);
    save.missions.cleared.bandwidth = 5;
    save.missions.cleared.encryption = 3;
    expect(currentStats(save).powerMult).toBeCloseTo(1 + 0.1 * 8);
  });
  it('古い Payload は、ぶれを保ったまま新しい表の値になる', () => {
    const items = [{ uid: 1, id: 'payload' as const, rarity: 1 as const, main: 3.2 * 1.1, extras: [] }];
    migrateItems(items, 2);
    expect(items[0].main).toBeCloseTo(0.16 * 1.1);
  });
  it('ステージ開始から10秒間だけ威力が上がる（TIME BOMB の報酬、追加効果）', () => {
    const sim = new StageSim(85, stats({ startPowerPct: 2 }), 500, 1);
    expect(sim.powerMult).toBeCloseTo(3);
    sim.time = 10.5;
    expect(sim.powerMult).toBeCloseTo(1);
  });
  it('Persistence: ゲージが満タンになると1回だけ戻る', () => {
    const sim = new StageSim(85, stats({ reviveDrop: 0.4 }), 500, 1);
    noBalls(sim);
    sim.trace = 0.999;
    sim.step(0.1);
    expect(sim.state).toBe('running');
    expect(sim.trace).toBeCloseTo(0.6, 1);
    sim.trace = 0.999;
    sim.step(0.1);
    expect(sim.state).toBe('failed');
  });
  it('Exfiltration: クリア済みの深度だけクリアボーナスが増える', () => {
    const bonus = (depth: number) => {
      const sim = new StageSim(depth, stats({ shallowClearPct: 1 }, { ...emptyLevels(), power: 200 }, 50), 500, 1);
      for (const l of sim.layers) l.hp = 1e-9;
      let b = 0;
      for (let i = 0; i < SIM_HZ * 10 && sim.state === 'running'; i++) b += sim.step(1 / SIM_HZ).bonus;
      return b;
    };
    const base = (depth: number) => {
      const sim = new StageSim(depth, stats({}, { ...emptyLevels(), power: 200 }, 50), 500, 1);
      for (const l of sim.layers) l.hp = 1e-9;
      let b = 0;
      for (let i = 0; i < SIM_HZ * 10 && sim.state === 'running'; i++) b += sim.step(1 / SIM_HZ).bonus;
      return b;
    };
    expect(bonus(10) / base(10)).toBeCloseTo(2);
    expect(bonus(50) / base(50)).toBeCloseTo(1);
  });
  it('Rowhammer: 層の最大耐久値の割合のダメージ', () => {
    const a = new StageSim(95, stats({ pctHpDmg: 0.01 }), 500, 1);
    const b = new StageSim(95, stats({}), 500, 1);
    run(a, 2);
    run(b, 2);
    const lost = (s: StageSim) => s.layers[0].max - s.layers[0].hp;
    expect(lost(a)).toBeGreaterThan(lost(b) + a.layers[0].max * 0.01);
  });
  it('Daemon: 所持データの4乗根に応じて衝突ごとの威力上昇が増える（% もかかる）', () => {
    const save = newSave();
    save.addons.unlocked = true;
    const item = newItem(save.addons, 'daemon', 0, makeRng(1), 1);
    addItem(save.addons, item);
    save.addons.equipped = [item.uid];
    save.data = 0;
    expect(currentStats(save).hitGain).toBe(0);
    save.data = 1e12; // 4乗根は 1,000
    expect(currentStats(save).hitGain).toBeCloseTo(0.05 * 1000);
    expect(buildStats(emptyLevels(), { ...emptyMods(), heldDataHitGain: 0.05, hitGainPct: 1 }, 1, 0, 1e12).hitGain).toBeCloseTo(100);
  });
  it('古い Daemon は、ぶれを保ったまま新しい表の値になる', () => {
    const items = [{ uid: 1, id: 'daemon' as const, rarity: 2 as const, main: 2.5 * 0.9, extras: [] }];
    migrateItems(items, 3);
    expect(items[0].main).toBeCloseTo(0.12 * 0.9);
  });
  it('最後の3枚だけダメージが増える（SIEGE の追加効果）', () => {
    const st = stats({ bottomLayersPct: 3 }, { ...emptyLevels(), power: 30 });
    const hit = (cur: number) => {
      const sim = new StageSim(95, st, 500, 1);
      for (let i = 0; i < cur; i++) sim.layers[i].hp = 0;
      sim.cur = cur;
      // ボールを今の層のすぐ上に置く
      for (const b of sim.balls) b.y = sim.layers[cur].y - 40;
      const before = sim.layers[cur].hp;
      run(sim, 1);
      return before - sim.layers[cur].hp;
    };
    const n = new StageSim(95, st, 500, 1).layers.length;
    expect(hit(n - 3) / hit(0)).toBeGreaterThan(3.5);
  });
  it('Typosquatting: 衝突するたびに決まった量のデータ。壊せなくても手に入る（Heartbleed の代償では0）', () => {
    expect(stats({ hitDataFlat: 5000 }).hitDataFlat).toBe(5000);
    expect(stats({ hitDataFlat: 5000, noData: 1 }).hitDataFlat).toBe(0);
    // 威力0で1枚も壊せない深い層でも、衝突の回数 × 決まった量が手に入る
    const sim = new StageSim(90, stats({ hitDataFlat: 5000 }), 500, 1);
    let data = 0;
    let hits = 0;
    for (let i = 0; i < SIM_HZ * 5 && sim.state === 'running'; i++) {
      const ev = sim.step(1 / SIM_HZ);
      data += ev.data;
      hits += ev.hits;
    }
    expect(sim.cur).toBe(0);
    expect(hits).toBeGreaterThan(0);
    expect(data).toBe(hits * 5000);
    const none = new StageSim(5, stats({ hitDataFlat: 5000, noData: 1 }, { ...emptyLevels(), power: 100 }), 500, 1);
    let d0 = 0;
    for (let i = 0; i < SIM_HZ * 5 && none.state === 'running'; i++) d0 += none.step(1 / SIM_HZ).data;
    expect(d0).toBe(0);
  });
});

describe('深度81〜100のミッション', () => {
  it('深度80をクリアすると挑める', () => {
    const save = newSave();
    save.maxDepth = 80;
    expect(canChallenge(save, 'timebomb', 1)).toBe(false);
    save.maxDepth = 81;
    expect(canChallenge(save, 'timebomb', 1)).toBe(true);
    expect(canChallenge(save, 'lockdown', 1)).toBe(true);
  });
  it('TIME BOMB: 逆探知までの秒数が短い', () => {
    const sim = new StageSim(81, stats({}), 500, 1, missionStage('timebomb', 5));
    noBalls(sim);
    run(sim, 8);
    expect(sim.state).toBe('failed');
    expect(sim.time).toBeCloseTo(7, 1);
  });
  it('LOCKDOWN: 1枚ごとの耐久値の上がり幅が大きい', () => {
    const sim = new StageSim(81, stats({}), 500, 1, missionStage('lockdown', 4));
    expect(sim.layers[5].max).toBe(layerHp(97, 5, 6));
    expect(sim.layers[5].max).toBeGreaterThan(layerHp(97, 5));
  });
  it('TIME BOMB の報酬: 過剰複製のボールにも衝突ごとの威力上昇がかかる', () => {
    const save = newSave();
    save.maxDepth = 81;
    for (let d = 1; d <= 3; d++) recordClear(save, 'timebomb', d);
    expect(currentStats(save).overflowHitGain).toBe(true);
    // 上限100個に対して過剰複製が300個なら、1回の衝突で4回分上がる
    const gain = (overflowHitGain: number) => {
      const sim = new StageSim(95, stats({ overflowHitGain }, { ...emptyLevels(), hitGain: 10 }), 100, 1);
      sim.overflow = 300;
      sim.balls.length = 1;
      sim.balls[0] = { x: 100, y: sim.layers[0].y, vx: 0, vy: 10 };
      sim.step(1 / SIM_HZ);
      return sim.shared;
    };
    expect(gain(0)).toBeGreaterThan(0);
    expect(gain(1)).toBeCloseTo(gain(0) * 4);
  });
  it('TIME BOMB の報酬: 余ったダメージの持ち越し', () => {
    const sim = new StageSim(5, stats({ overkill: 1 }), 500, 1);
    noBalls(sim);
    sim.layers[0].hp = -100;
    sim.step(1 / SIM_HZ);
    expect(sim.layers[1].hp).toBeCloseTo(sim.layers[1].max - 100);
  });
  it('LOCKDOWN の報酬: アドオンまわりが変わる', () => {
    const save = newSave();
    save.maxDepth = 81;
    for (let d = 1; d <= 5; d++) recordClear(save, 'lockdown', d);
    expect(perks).toMatchObject({ mergeRollMin: 0.95, fragMult: 2, betterRarity: true, plusItems: true });
    expect(fragmentsFor(2)).toBe(20);
    const rand = makeRng(5);
    let common = 0;
    for (let i = 0; i < 10000; i++) if (rollRarity(rand) === 0) common++;
    expect(common / 10000).toBeCloseTo(0.5, 1);
    syncFormula(newMissionState());
    expect(perks.fragMult).toBe(1);
  });
});

describe('実績7行目・8行目と図鑑', () => {
  it('手に入れたアドオンは図鑑に載る', () => {
    const save = newSave();
    const item = newItem(save.addons, 'payload', 0, makeRng(1));
    addItem(save.addons, item);
    noteItem(save, item);
    expect(save.addons.discovered).toEqual(['payload']);
  });
  it('条件を満たすと行がそろう', () => {
    const save = newSave();
    save.maxDepth = 101;
    save.stats = { ...save.stats, addonsGot: 500, doubleCrits: 10000, totalData: 1e17, merges: 100 };
    save.missions.cleared = { packet: 5, repair: 5, rate: 5, bandwidth: 0, encryption: 0, timebomb: 1, lockdown: 1 };
    save.addons.discovered = ADDONS.map((a) => a.id);
    checkAchievements(save);
    expect(rowDone(save, 6)).toBe(true);
    expect(rowDone(save, 7)).toBe(true);
  });
});

describe('強化されたアドオン（+）', () => {
  it('LOCKDOWN レベル5のあとは、新しく手に入るものが + になり、+ の表の値になる', () => {
    const save = newSave();
    const before = newItem(save.addons, 'boost', 0, makeRng(1), 1);
    expect(before.plus).toBeUndefined();
    expect(itemName(before)).toBe('Boost.sh');
    save.maxDepth = 81;
    for (let d = 1; d <= 5; d++) recordClear(save, 'lockdown', d);
    const after = newItem(save.addons, 'boost', 0, makeRng(1), 1);
    expect(after.plus).toBe(true);
    expect(itemName(after)).toBe('Boost.sh+');
    expect(after.main).toBeCloseTo(PLUS_VALUES.boost[0]);
  });
  it('すでに持っているものはそのまま。合成すると + になり、リロールでは + かどうかは変わらない', () => {
    const save = newSave();
    const st = save.addons;
    const rand = makeRng(2);
    const olds = [0, 1, 2].map(() => newItem(st, 'daemon', 0, rand));
    olds.forEach((i) => addItem(st, i));
    const keep = newItem(st, 'daemon', 3, rand);
    addItem(st, keep);
    save.maxDepth = 81;
    for (let d = 1; d <= 5; d++) recordClear(save, 'lockdown', d);
    expect(olds.every((i) => !i.plus)).toBe(true);
    const made = merge(st, olds[0].uid, rand);
    if (typeof made === 'string') throw new Error(made);
    expect(made.plus).toBe(true);
    expect(made.main).toBeGreaterThan(PLUS_VALUES.daemon[1] * 0.85 - 1e-9);
    st.fragments = 1000;
    reroll(st, keep.uid, rand);
    expect(keep.plus).toBeUndefined();
    expect(keep.main).toBeLessThan(0.18 * 1.15 + 1e-9);
  });
  it('+ の値は、どれも元の値より大きい（Persistence は戻す先が低くなる）', () => {
    for (const a of ADDONS) for (let r = 0; r < 5; r++) expect(PLUS_VALUES[a.id][r]).toBeGreaterThan(a.values[r]);
  });
  it('整列では、同じ種類・同じレア度なら + が先', () => {
    const a = { uid: 1, id: 'boost' as const, rarity: 0 as const, main: 1, extras: [] };
    const b = { ...a, uid: 2, plus: true };
    expect([a, b].sort(compareItems)[0].uid).toBe(2);
  });
});

describe('衝突ごとの威力上昇の節目', () => {
  it('画面上のレベル25ごとに ×3。RATE LIMIT レベル3のあとなら Lv.124 で約1,000', () => {
    expect(UPGRADE_BY_ID.hitGain.value(24) / (0.05 * 24)).toBeCloseTo(3);
    const save = newSave();
    for (let d = 1; d <= 3; d++) recordClear(save, 'rate', d);
    expect(UPGRADE_BY_ID.hitGain.value(123)).toBeGreaterThan(950);
    expect(UPGRADE_BY_ID.hitGain.value(123)).toBeLessThan(1050);
  });
});
