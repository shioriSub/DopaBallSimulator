import { afterEach, describe, expect, it } from 'vitest';
import { Decimal } from './big';
import { checkAchievements, rowDone } from './achievements';
import {
  ADDONS, blueprintLeft, compareItems, fragmentsFor, itemLines, itemMods, itemName, makeItem, migrateItems, perks, PLUS_BONUS, PLUS_EXTRA_MULT, PLUS_VALUES,
  poolFor, rollRarity, valuesOf, type AddonItem,
} from './addons';
import { SIM_HZ } from './config';
import { addItem, currentStats, equip, merge, modsOf, noteItem, newItem, reroll, tickEquipped, unequip } from './inventory';
import { canChallenge, missionStage, newMissionState, recordClear, syncFormula } from './missions';
import { emptyMods, type Mods } from './mods';
import { makeRng } from './rng';
import { pfx } from './pfx';
import { newSave } from './save';
import { StageSim } from './sim';
import { STARVATION_GRACE_SEC, STARVATION_VANISH_PER_SEC } from './stage';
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
    expect(poolFor(95).map((a) => a.id).sort()).toEqual(['blueprint', 'daemon', 'typosquatting']);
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
  it('説明欄に、状況に合わせた今の効力が付く（Payload・Daemon・深度ボーナス・Exfiltration）', () => {
    const ctx = { missionLevels: 8, maxDepth: 90, depth: 85, heldData: 1e12 };
    const payload = { uid: 1, id: 'payload' as const, rarity: 0 as const, main: 0.1, extras: [{ id: 's_depth', v: 0.03 }] };
    expect(itemLines(payload)[0]).not.toContain('現在');
    const lines = itemLines(payload, ctx);
    expect(lines[0]).toContain('現在 +80%（8 レベル分）');
    expect(lines[1]).toContain('現在 +270%（深度90）');
    expect(itemLines(payload, { ...ctx, missionLevels: 3 })[0]).toContain('現在 +30%');
    const daemon = { uid: 2, id: 'daemon' as const, rarity: 0 as const, main: 0.05, extras: [] };
    expect(itemLines(daemon, ctx)[0]).toContain('現在 +50');
    const exf = { uid: 3, id: 'exfiltration' as const, rarity: 0 as const, main: 2, extras: [] };
    expect(itemLines(exf, ctx)[0]).toContain('深度85では有効');
    expect(itemLines(exf, { ...ctx, depth: 90 })[0]).toContain('深度90では無効');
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
      for (const l of sim.layers) l.hp = new Decimal(1e-9);
      let b = 0;
      for (let i = 0; i < SIM_HZ * 10 && sim.state === 'running'; i++) b += sim.step(1 / SIM_HZ).bonus.toNumber();
      return b;
    };
    const base = (depth: number) => {
      const sim = new StageSim(depth, stats({}, { ...emptyLevels(), power: 200 }, 50), 500, 1);
      for (const l of sim.layers) l.hp = new Decimal(1e-9);
      let b = 0;
      for (let i = 0; i < SIM_HZ * 10 && sim.state === 'running'; i++) b += sim.step(1 / SIM_HZ).bonus.toNumber();
      return b;
    };
    expect(bonus(10) / base(10)).toBeCloseTo(2);
    expect(bonus(50) / base(50)).toBeCloseTo(1);
  });
  describe('Blueprint', () => {
    const setup = (left: AddonItem | null, bpSlot = 1) => {
      const save = newSave();
      save.addons.unlocked = true;
      save.addons.equipped = [null, null, null];
      if (left) { addItem(save.addons, left); save.addons.equipped[0] = left.uid; }
      const bp = newItem(save.addons, 'blueprint', 2, makeRng(1), 1);
      addItem(save.addons, bp);
      save.addons.equipped[bpSlot] = bp.uid;
      return { save, bp };
    };
    it('左隣のアドオンの効果（追加効果と + の効果も）をコピーする。代償は重ねない', () => {
      const ov = makeItem(900, 'overload', 4, makeRng(3), 1, undefined, true);
      const one = (() => { const s = newSave(); s.addons.unlocked = true; addItem(s.addons, ov); s.addons.equipped = [ov.uid]; return modsOf(s).addon; })();
      const { save } = setup(ov);
      const two = modsOf(save).addon;
      expect(ov.extras.length).toBe(2);
      expect(one.powerExpAdd).toBeGreaterThan(0);
      for (const k of Object.keys(one) as (keyof Mods)[]) {
        expect(two[k]).toBeCloseTo(k === 'hitGainCutPct' || k === 'tracePenaltyPct' ? one[k] : one[k] * 2);
      }
    });
    it('一番左にあるとき・左隣が空きのときは何もしない', () => {
      const { save } = setup(null);
      expect(modsOf(save).addon).toEqual(emptyMods());
      const ex = makeItem(901, 'exploit', 2, makeRng(1), 1);
      const s2 = setup(ex, 2).save;
      expect(modsOf(s2).addon.critChance).toBeCloseTo(ex.main);
    });
    it('装備している時間の合計が効果時間になると効果が消える。リロールしても戻らない', () => {
      const ex = makeItem(902, 'exploit', 2, makeRng(1), 1);
      const { save, bp } = setup(ex);
      expect(blueprintLeft(bp)).toBeCloseTo(valuesOf('blueprint')[2] * 60);
      expect(modsOf(save).addon.critChance).toBeCloseTo(ex.main * 2);
      save.addons.fragments = 1e9;
      tickEquipped(save.addons, 100);
      reroll(save.addons, bp.uid, makeRng(4));
      expect(bp.used).toBe(100);
      expect(tickEquipped(save.addons, 1e5)).toEqual([bp]);
      expect(blueprintLeft(bp)).toBe(0);
      expect(modsOf(save).addon.critChance).toBeCloseTo(ex.main);
      expect(itemLines(bp)[0]).toContain('効果が切れています');
      // 外している間は減らない
      const s2 = setup(null).save;
      const bp2 = s2.addons.items[0];
      s2.addons.equipped = [null, null, null];
      tickEquipped(s2.addons, 50);
      expect(bp2.used ?? 0).toBe(0);
    });
    it('効果時間は + なしで最大15分、+ で最大60分（ぶれはない）。追加効果は付かない', () => {
      for (let seed = 0; seed < 20; seed++) {
        expect(makeItem(1, 'blueprint', 4, makeRng(seed)).main).toBe(15);
        const p = makeItem(1, 'blueprint', 4, makeRng(seed), undefined, undefined, true);
        expect(p.main).toBe(60);
        expect(p.extras).toEqual([]);
      }
    });
    it('古いセーブの Rowhammer は、同じレア度・ぶれの Blueprint になる', () => {
      const items = [
        { uid: 1, id: 'rowhammer', rarity: 3, main: 0.00009 * 1.1, extras: [{ id: 's_power', v: 0.4 }] },
        { uid: 2, id: 'rowhammer', rarity: 0, main: 0.00016 * 0.9, extras: [], plus: true },
      ] as unknown as AddonItem[];
      migrateItems(items, 9);
      expect(items[0].id).toBe('blueprint');
      expect(items[0].main).toBe(11);
      expect(items[0].extras).toEqual([]);
      expect(items[1].main).toBe(20);
    });
  });
  it('Daemon: 所持データの3乗根に応じて衝突ごとの威力上昇が増える（% もかかる）', () => {
    const save = newSave();
    save.addons.unlocked = true;
    const item = newItem(save.addons, 'daemon', 0, makeRng(1), 1);
    addItem(save.addons, item);
    save.addons.equipped = [item.uid];
    save.data = new Decimal(0);
    expect(currentStats(save).hitGain.toNumber()).toBe(0);
    save.data = new Decimal(1e12); // 3乗根は 10,000
    expect(currentStats(save).hitGain.toNumber()).toBeCloseTo(0.05 * 1e4, 3);
    expect(buildStats(emptyLevels(), { ...emptyMods(), heldDataHitGain: 0.05, hitGainPct: 1 }, 1, 0, 1e12).hitGain.toNumber()).toBeCloseTo(1000, 3);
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
      for (let i = 0; i < cur; i++) sim.layers[i].hp = new Decimal(0);
      sim.cur = cur;
      // ボールを今の層のすぐ上に置く
      for (const b of sim.balls) b.y = sim.layers[cur].y - 40;
      const before = sim.layers[cur].hp.toNumber();
      run(sim, 1);
      return before - sim.layers[cur].hp.toNumber();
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
      data += ev.data.toNumber();
      hits += ev.hits;
    }
    expect(sim.cur).toBe(0);
    expect(hits).toBeGreaterThan(0);
    expect(data).toBe(hits * 5000);
    const none = new StageSim(5, stats({ hitDataFlat: 5000, noData: 1 }, { ...emptyLevels(), power: 100 }), 500, 1);
    let d0 = 0;
    for (let i = 0; i < SIM_HZ * 5 && none.state === 'running'; i++) d0 += none.step(1 / SIM_HZ).data.toNumber();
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
    expect(sim.layers[5].max).toEqual(layerHp(97, 5, 6));
    expect(sim.layers[5].max.toNumber()).toBeGreaterThan(layerHp(97, 5).toNumber());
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
      return sim.shared.toNumber();
    };
    expect(gain(0)).toBeGreaterThan(0);
    expect(gain(1)).toBeCloseTo(gain(0) * 4);
  });
  it('TIME BOMB の報酬: 余ったダメージの持ち越し', () => {
    const sim = new StageSim(5, stats({ overkill: 1 }), 500, 1);
    noBalls(sim);
    sim.layers[0].hp = new Decimal(-100);
    sim.step(1 / SIM_HZ);
    expect(sim.layers[1].hp.toNumber()).toBeCloseTo(sim.layers[1].max.toNumber() - 100);
  });
  it('LOCKDOWN の報酬: アドオンまわりが変わる', () => {
    const save = newSave();
    save.maxDepth = 81;
    for (let d = 1; d <= 5; d++) recordClear(save, 'lockdown', d);
    // レベル5は「+」のアドオンではなく、ボール威力の指数（+ はあとで別の報酬に使う）
    expect(perks).toMatchObject({ mergeRollMin: 0.95, fragMult: 2, betterRarity: true, plusItems: false });
    expect(currentStats(save).powerExp).toBeCloseTo(1.05);
    expect(fragmentsFor(2)).toBe(20);
    const rand = makeRng(5);
    let common = 0;
    for (let i = 0; i < 10000; i++) if (rollRarity(rand) === 0) common++;
    expect(common / 10000).toBeCloseTo(0.5, 1);
    syncFormula(newMissionState());
    expect(perks.fragMult).toBe(1);
  });
  it('LOCKDOWN レベル5: ボール威力が 1.05 乗になる（最初の3枚の倍率は指数のあと）', () => {
    const lv = { ...emptyLevels(), power: 200 };
    const a = new StageSim(95, stats({ powerExpAdd: 0.05 }, lv), 500, 1);
    const b = new StageSim(95, stats({}, lv), 500, 1);
    expect(a.hitPower.toNumber()).toBeCloseTo(Math.pow(b.hitPower.toNumber(), 1.05));
    const hit = (sim: StageSim) => {
      sim.balls.length = 1;
      sim.balls[0] = { x: 100, y: sim.layers[0].y, vx: 0, vy: 10 };
      const before = sim.layers[0].hp.toNumber();
      sim.step(1 / SIM_HZ);
      return before - sim.layers[0].hp.toNumber();
    };
    const top = (extra: Partial<Mods>) => hit(new StageSim(95, stats({ topLayersPct: 1, ...extra }, lv), 500, 1));
    expect(top({ powerExpAdd: 0.05 }) / (Math.pow(b.hitPower.toNumber(), 1.05) * 2)).toBeCloseTo(1, 6);
    expect(top({})).toBeCloseTo(b.hitPower.toNumber() * 2);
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
    save.stats = { ...save.stats, addonsGot: 500, doubleCrits: 10000, totalData: new Decimal(1e17), merges: 100 };
    save.missions.cleared = { packet: 5, repair: 5, rate: 5, bandwidth: 0, encryption: 0, timebomb: 1, lockdown: 1 };
    save.addons.discovered = ADDONS.map((a) => a.id);
    save.addons.fragments = 100;
    checkAchievements(save);
    expect(rowDone(save, 6)).toBe(true);
    expect(rowDone(save, 7)).toBe(true);
  });
});

describe('強化されたアドオン（+）', () => {
  // + を手に入れる手段は今はない（LOCKDOWN レベル5から外した）。仕組みだけ perks.plusItems で確かめる
  it('plusItems のあとは、新しく手に入るものが + になり、+ の表の値になる', () => {
    const save = newSave();
    const before = newItem(save.addons, 'boost', 0, makeRng(1), 1);
    expect(before.plus).toBeUndefined();
    expect(itemName(before)).toBe('Boost.sh');
    perks.plusItems = true;
    const after = newItem(save.addons, 'boost', 0, makeRng(1), 1);
    expect(after.plus).toBe(true);
    expect(itemName(after)).toBe('Boost.sh+');
    expect(after.main).toBeCloseTo(PLUS_VALUES.boost[0]);
  });
  it('合成では + かどうかは変わらない（+ は + 同士でだけ合成できる）。リロールでも変わらない', () => {
    const save = newSave();
    const st = save.addons;
    const rand = makeRng(2);
    const olds = [0, 1, 2].map(() => newItem(st, 'daemon', 0, rand));
    olds.forEach((i) => addItem(st, i));
    const keep = newItem(st, 'daemon', 3, rand);
    addItem(st, keep);
    // + がまじっていても、ふつうのものとは合成できない
    const plusOne = newItem(st, 'daemon', 0, rand, undefined, undefined, true);
    addItem(st, plusOne);
    expect(merge(st, plusOne.uid, rand)).toBeTypeOf('string');
    const made = merge(st, olds[0].uid, rand);
    if (typeof made === 'string') throw new Error(made);
    expect(made.plus).toBeUndefined();
    const plus = [0, 1].map(() => newItem(st, 'daemon', 0, rand, undefined, undefined, true));
    plus.forEach((i) => addItem(st, i));
    const madePlus = merge(st, plusOne.uid, rand);
    if (typeof madePlus === 'string') throw new Error(madePlus);
    expect(madePlus.plus).toBe(true);
    expect(madePlus.main).toBeGreaterThan(PLUS_VALUES.daemon[1] * 0.85 - 1e-9);
    st.fragments = 1000;
    reroll(st, keep.uid, rand);
    expect(keep.plus).toBeUndefined();
    expect(keep.main).toBeLessThan(0.18 * 1.15 + 1e-9);
  });
  it('+ の値は、どれも元の値より大きい（Persistence は戻す先が低くなる）', () => {
    for (const a of ADDONS) for (let r = 0; r < 5; r++) expect(PLUS_VALUES[a.id][r]).toBeGreaterThan(a.values[r]);
  });
  it('+ だけの2つ目の効果は、主効果と同じぶれで付く（Boost+ は指数、Exploit+ はダブルクリティカル）', () => {
    const boost = { uid: 1, id: 'boost' as const, rarity: 2 as const, main: PLUS_VALUES.boost[2] * 1.1, extras: [], plus: true };
    expect(itemMods(boost).powerExpAdd).toBeCloseTo(PLUS_BONUS.boost!.values[2] * 1.1);
    expect(itemLines(boost)[0]).toContain('指数');
    const exploit = { uid: 2, id: 'exploit' as const, rarity: 0 as const, main: PLUS_VALUES.exploit[0], extras: [], plus: true };
    expect(itemMods(exploit).doubleCrit).toBeCloseTo(PLUS_BONUS.exploit!.values[0]);
    // + でなければ付かない
    expect(itemMods({ ...boost, plus: undefined, main: 0.6 }).powerExpAdd).toBe(0);
  });
  it('+ の効果の見直し（版8）: 古い Boost+ は、ぶれを保ったまま新しい表に合わせる', () => {
    const it8 = { uid: 1, id: 'boost' as const, rarity: 1 as const, main: 2.4 * 0.9, extras: [], plus: true };
    migrateItems([it8], 7);
    expect(it8.main).toBeCloseTo(PLUS_VALUES.boost[1] * 0.9);
    // 版8より前の表にないもの（+ でないもの）は変わらない
    const plain = { uid: 2, id: 'boost' as const, rarity: 1 as const, main: 0.4, extras: [] };
    migrateItems([plain], 7);
    expect(plain.main).toBe(0.4);
  });
  it('+ の主効果: + の COMMON は、どれも + のない ZERO-DAY より強い', () => {
    for (const a of ADDONS) expect(PLUS_VALUES[a.id][0], a.id).toBeGreaterThan(a.values[4]);
    expect(PLUS_VALUES.boost[2]).toBeGreaterThanOrEqual(10);
  });
  it('LEGENDARY 以上の + の追加効果は3倍。版8の + は版9で主効果を合わせ直し、追加効果も3倍にする', () => {
    const plain = makeItem(1, 'daemon', 3, makeRng(9), 1, undefined, false);
    const plus = makeItem(2, 'daemon', 3, makeRng(9), 1, undefined, true);
    expect(plus.extras[0].v).toBeCloseTo(plain.extras[0].v * PLUS_EXTRA_MULT);
    const old = { uid: 3, id: 'daemon' as const, rarity: 3 as const, main: 0.26, extras: [{ id: 'l_hit', v: 0.4 }], plus: true };
    migrateItems([old], 8);
    expect(old.main).toBeCloseTo(PLUS_VALUES.daemon[3]);
    expect(old.extras[0].v).toBeCloseTo(1.2);
  });
  it('Overclock+: クリアの演出が 1/4 になり、ボールは最初の層の少し上から落ちてくる', () => {
    const oc = { uid: 1, id: 'overclock' as const, rarity: 0 as const, main: PLUS_VALUES.overclock[0] * 0.9, extras: [], plus: true };
    const m = { ...emptyMods(), ...itemMods(oc) } as Mods;
    const st = buildStats(emptyLevels(), m);
    expect(st.clearFxMult).toBeCloseTo(0.25);
    expect(st.fastStart).toBe(true);
    const sim = new StageSim(1, st, 100, 1);
    for (const b of sim.balls) {
      expect(b.y).toBeGreaterThan(300);
      expect(b.vy).toBeGreaterThan(0);
    }
    // ふつうは上のほうで止まった状態から
    const normal = new StageSim(1, buildStats(emptyLevels()), 100, 1);
    for (const b of normal.balls) expect(b.vy).toBe(0);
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

describe('シンギュラリティミッションのステージ', () => {
  afterEach(() => { pfx.damageExp = 1; });
  it('ENTROPY: クリティカルの倍率をかけたあとのダメージに 0.5 乗がかかる', () => {
    pfx.damageExp = 0.5;
    const firstHit = (critMultAdd: number) => {
      const sim = new StageSim(1, stats({ critChance: 1, critMultAdd }), 500, 7);
      for (let i = 0; i < SIM_HZ * 5; i++) {
        if (sim.step(1 / SIM_HZ).hits > 0) return sim.layers[0].max.sub(sim.layers[0].hp).toNumber();
      }
      return 0;
    };
    // クリティカル ×4 と ×16 の差は、0.5 乗で 2倍になる
    expect(firstHit(13) / firstHit(1)).toBeCloseTo(2);
  });
  it('QUARANTINE: 層は3枚（ボスは6枚）で、耐久値は120階層深いもの、データの合計は同じ', () => {
    for (const depth of [1, 50, 99, 100, 160]) {
      const a = new StageSim(depth, stats({}), 500, 1);
      const q = new StageSim(depth, stats({}), 500, 1, null, { quarantine: true, smHpDepth: 120 });
      expect(q.layerCount).toBe(depth % 20 === 0 ? 6 : 3);
      q.layers.forEach((l, i) => expect(l.max).toEqual(layerHp(depth + 120, i)));
      // 層1枚のデータは本来の枚数分を割り振る
      const data = (s: StageSim) => {
        for (const l of s.layers) l.hp = new Decimal(1e-9);
        let d = 0;
        for (let i = 0; i < SIM_HZ * 10 && s.state === 'running'; i++) d += s.step(1 / SIM_HZ).data.toNumber();
        return d;
      };
      expect(data(q) / data(a)).toBeCloseTo(1, 5);
    }
  });
  it('シンギュラリティミッションの耐久値の上乗せは通常ミッションのステージにもかかる（ZERO TRUST はかからない）', () => {
    const ms = missionStage('repair', 1);
    const base = new StageSim(1, stats({}), 500, 1, ms);
    const sm = new StageSim(1, stats({}), 500, 1, ms, { smHpDepth: 100, hpDepthAdd: 50 });
    expect(sm.layerCount).toBe(base.layerCount);
    sm.layers.forEach((l, i) => expect(l.max).toEqual(layerHp(ms.hpDepth + 100, i)));
  });
  it('QUARANTINE では通常ミッションのステージも3枚。データの合計（クリアボーナスを含む）は同じ', () => {
    const ms = missionStage('encryption', 1);
    const run = (q: boolean) => {
      const sim = new StageSim(1, stats({}), 500, 1, ms, { quarantine: q, smHpDepth: 120 });
      const n = sim.layerCount;
      for (const l of sim.layers) l.hp = new Decimal(1e-9);
      let d = 0;
      for (let i = 0; i < SIM_HZ * 10 && sim.state === 'running'; i++) d += sim.step(1 / SIM_HZ).data.toNumber();
      return { n, d };
    };
    const a = run(false);
    const q = run(true);
    expect(q.n).toBe(3);
    expect(a.n).toBe(ms.layers);
    expect(q.d / a.d).toBeCloseTo(1, 5);
  });
  it('圧縮の段階をステージの途中で変えても、威力も増殖数も次のステージから', () => {
    const mults = (c: number) => ({ power: 30 ** c, data: 1, hitGain: 300 ** c, startBalls: 1, compress: c, balls: 1, hitGainBase: 1, critMult: 1, trace: 1, startBallsAdd: 0, split: 1 });
    const levels = { ...emptyLevels(), split: 40 };
    const at = (c: number) => buildStats(levels, emptyMods(), 1, 0, 0, mults(c));
    expect(at(0).split).toBeGreaterThan(at(2).split);
    // 圧縮を上げた／下げた／切った
    for (const [from, to] of [[0, 2], [2, 0], [1, 3], [3, 1]]) {
      const s = new StageSim(1, at(from), 500, 1);
      s.stats = at(to);
      expect(s.stats.split).toBe(at(from).split);
      expect(s.stats.finalPowerMult).toBeCloseTo(at(from).finalPowerMult);
    }
    const sim = new StageSim(1, at(0), 500, 1);
    sim.stats = at(2);
    expect(sim.stats.compress).toBe(0);
    expect(sim.stats.finalPowerMult).toBeCloseTo(at(0).finalPowerMult);
    expect(sim.stats.hitGain.toNumber()).toBeCloseTo(at(0).hitGain.toNumber());
    const next = new StageSim(1, at(2), 500, 1);
    expect(next.stats.finalPowerMult).toBeCloseTo(900);
  });
  it('STARVATION: 開始から0.5秒たつと1秒に256個のボールが消え、0個になったら失敗する', () => {
    const sim = new StageSim(1, stats({}), 500, 3, null, { ballVanish: true });
    sim.layers[0].hp = new Decimal(1e300);
    while (sim.balls.length < 600) sim.balls.push({ ...sim.balls[0], x: 10 + sim.balls.length * 3 });
    // 猶予の間は消えない（当たっても消えない）
    const graceSteps = Math.round(STARVATION_GRACE_SEC * SIM_HZ);
    for (let i = 0; i < graceSteps; i++) sim.step(1 / SIM_HZ);
    expect(sim.balls.length).toBe(600);
    // そこから1秒で256個消える
    for (let i = 0; i < SIM_HZ; i++) sim.step(1 / SIM_HZ);
    expect(sim.balls.length).toBe(600 - STARVATION_VANISH_PER_SEC);
    // 残りが全て消えるまで待つ（消える数から秒数を出す）
    const rest = Math.ceil(600 / STARVATION_VANISH_PER_SEC);
    for (let i = 0; i < SIM_HZ * rest; i++) sim.step(1 / SIM_HZ);
    expect(sim.balls.length).toBe(0);
    expect(sim.state).toBe('failed');
    // 層を壊せば、消えた分をふつうに増殖で取り戻せる
    const two = new StageSim(1, stats({}), 500, 3, null, { ballVanish: true });
    while (two.balls.length < 400) two.balls.push({ ...two.balls[0], x: 10 + two.balls.length * 5 });
    two.layers[0].hp = new Decimal(1e-9);
    let ev = two.step(1 / SIM_HZ);
    for (let i = 0; i < SIM_HZ && ev.broken.length === 0; i++) ev = two.step(1 / SIM_HZ);
    expect(ev.broken.length).toBe(1);
    expect(two.state).toBe('running');
  });
  it('STARVATION: 過剰複製が残っていれば、そちらから先に減る', () => {
    const sim = new StageSim(1, stats({}), 500, 3, null, { ballVanish: true });
    sim.layers[0].hp = new Decimal(1e300);
    while (sim.balls.length < 400) sim.balls.push({ ...sim.balls[0], x: 10 + sim.balls.length * 3 });
    // 1.5秒で消える数の過剰複製（消える数を変えても通るように）
    const over = Math.round(1.5 * STARVATION_VANISH_PER_SEC);
    sim.overflow = over;
    const mult = sim.overflowMult;
    const graceSteps = Math.round(STARVATION_GRACE_SEC * SIM_HZ);
    for (let i = 0; i < graceSteps + SIM_HZ; i++) sim.step(1 / SIM_HZ);
    // 1秒で消える分は全て過剰複製から（フィールドのボールはそのまま）
    expect(sim.overflow).toBe(over - STARVATION_VANISH_PER_SEC);
    expect(sim.balls.length).toBe(400);
    expect(sim.overflowMult).toBeLessThan(mult);
    // 過剰複製がなくなってから、フィールドのボールが減る
    for (let i = 0; i < SIM_HZ; i++) sim.step(1 / SIM_HZ);
    expect(sim.overflow).toBe(0);
    expect(sim.balls.length).toBe(400 - (2 * STARVATION_VANISH_PER_SEC - over));
  });
  it('ボールが消えるギミックも、過剰複製が残っていればそちらから先に減る', () => {
    const sim = new StageSim(1, stats({}), 500, 3, null, { gimmick: { ballLossPerSec: 50 } });
    sim.layers[0].hp = new Decimal(1e300);
    while (sim.balls.length < 100) sim.balls.push({ ...sim.balls[0], x: 10 + sim.balls.length * 3 });
    sim.overflow = 30;
    for (let i = 0; i < SIM_HZ; i++) sim.step(1 / SIM_HZ);
    // 50個のうち30個は過剰複製から、残り20個がフィールドのボール
    expect(sim.overflow).toBe(0);
    expect(sim.balls.length).toBe(80);
  });
  it('HONEYPOT: 当たるたびに逆探知ゲージが進む（逆探知の倍率をかける）', () => {
    const st = stats({});
    const a = new StageSim(1, st, 500, 5);
    const h = new StageSim(1, st, 500, 5, null, { tracePerHit: 0.001 });
    let hits = 0;
    for (let i = 0; i < SIM_HZ * 3; i++) { a.step(1 / SIM_HZ); hits += h.step(1 / SIM_HZ).hits; }
    expect(hits).toBeGreaterThan(0);
    expect(h.trace - a.trace).toBeCloseTo(hits * 0.001 * st.traceMult, 9);
  });
});

describe('+ の2つ目の効果（2026-12-09 追加分）', () => {
  it('Rootkit+・BruteForce+・Payload+ はボール威力の指数が上がる（Payload+ はミッションの数によらない）', () => {
    for (const id of ['rootkit', 'brute', 'payload'] as const) {
      const it = makeItem(1, id, 2, makeRng(1), 1, undefined, true);
      expect(itemMods(it).powerExpAdd).toBeCloseTo(PLUS_BONUS[id]!.values[2]);
      expect(itemMods(makeItem(1, id, 2, makeRng(1), 1)).powerExpAdd).toBe(0);
    }
  });
  it('DataMiner+ は装備している間、1時間で2倍になる。外すと元に戻る', () => {
    const save = newSave();
    save.addons.unlocked = true;
    save.addons.equipped = [null, null, null];
    const m = makeItem(1, 'miner', 2, makeRng(1), 1, undefined, true);
    addItem(save.addons, m);
    save.addons.nextUid = 5;
    equip(save.addons, m.uid, 0);
    const base = modsOf(save).addon.dataPct;
    tickEquipped(save.addons, 1800);
    expect(modsOf(save).addon.dataPct / base).toBeCloseTo(1.5);
    expect(itemLines(m)[0]).toContain('現在 ×1.5');
    tickEquipped(save.addons, 1800);
    expect(modsOf(save).addon.dataPct / base).toBeCloseTo(2);
    unequip(save.addons, 0);
    expect(m.worn).toBeUndefined();
    equip(save.addons, m.uid, 0);
    expect(modsOf(save).addon.dataPct).toBeCloseTo(base);
    // + でない DataMiner は上がらない
    const n = makeItem(2, 'miner', 2, makeRng(1), 1);
    addItem(save.addons, n);
    equip(save.addons, n.uid, 0);
    tickEquipped(save.addons, 3600);
    expect(n.worn).toBeUndefined();
    // 入れ替えで外れた DataMiner+ も元に戻る（tick で確認）
    expect(m.worn ?? 0).toBe(0);
  });
});
