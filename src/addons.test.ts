import { describe, expect, it } from 'vitest';
import { Decimal } from './big';
import { checkAchievements, rowDone } from './achievements';
import { ADDONS, compareItems, EXTRA_BY_ID, INVENTORY_CAP, itemLines, itemMods, makeItem, migrateItems, poolFor, rollRarity } from './addons';
import { SIM_HZ } from './config';
import { addItem, currentStats, sortItems, dismantle, equip, inventory, merge, modsOf, newItem, unequip } from './inventory';
import { makeRng } from './rng';
import { newSave } from './save';
import { StageSim } from './sim';
import { buildStats, emptyLevels } from './upgrades';
import { emptyMods } from './mods';

describe('アドオンの定義', () => {
  it('30種類。どの深度でも、短期・長期・稼ぎが1つずつ落ちる', () => {
    expect(ADDONS.length).toBe(30);
    for (const d of [1, 10, 11, 25, 40, 41, 55, 60, 65, 75, 80, 85, 95, 105, 200, 999]) {
      const roles = poolFor(d).map((a) => a.role).sort();
      expect(roles).toEqual(['farm', 'long', 'short']);
    }
  });
  it('レア度の抽選は COMMON が多く、ZERO-DAY は落ちない', () => {
    const rand = makeRng(1);
    const count = [0, 0, 0, 0, 0];
    for (let i = 0; i < 20000; i++) count[rollRarity(rand)]++;
    expect(count[0] / 20000).toBeCloseTo(0.7, 1);
    expect(count[4]).toBe(0);
  });
  it('数値は表の値の 85%〜115% でぶれる', () => {
    const rand = makeRng(2);
    for (let i = 0; i < 200; i++) {
      const item = makeItem(i, 'boost', 1, rand);
      expect(item.main).toBeGreaterThanOrEqual(0.4 * 0.85 - 1e-9);
      expect(item.main).toBeLessThanOrEqual(0.4 * 1.15 + 1e-9);
    }
  });
  it('LEGENDARY は追加効果1つ、ZERO-DAY は重ならない2つ', () => {
    const rand = makeRng(3);
    expect(makeItem(1, 'boost', 2, rand).extras.length).toBe(0);
    expect(makeItem(1, 'boost', 3, rand).extras.length).toBe(1);
    for (let i = 0; i < 100; i++) {
      const z = makeItem(1, 'rootkit', 4, rand);
      expect(z.extras.length).toBe(2);
      expect(z.extras[0].id).not.toBe(z.extras[1].id);
    }
  });
  it('追加効果は同じ役割から約60%、ほかの役割から約20%ずつ選ばれる', () => {
    const rand = makeRng(4);
    const roles = { short: 0, long: 0, farm: 0 };
    const n = 6000;
    for (let i = 0; i < n; i++) roles[EXTRA_BY_ID[makeItem(1, 'boost', 3, rand).extras[0].id].role]++;
    expect(roles.short / n).toBeCloseTo(0.6, 1);
    expect(roles.long / n).toBeCloseTo(0.2, 1);
    expect(roles.farm / n).toBeCloseTo(0.2, 1);
  });
});

describe('数値の版の移行', () => {
  it('古い表のアドオンは、ぶれを保ったまま新しい表の値になる', () => {
    const items = [{ uid: 1, id: 'miner' as const, rarity: 0 as const, main: 0.11, extras: [{ id: 'f_data', v: 0.25 }] }];
    migrateItems(items, 1);
    expect(items[0].main).toBeCloseTo(0.5 * 1.1);
    expect(items[0].extras[0].v).toBeCloseTo(1.0);
    migrateItems(items, 2);
    expect(items[0].main).toBeCloseTo(0.55);
  });
  it('版4 → 5: 条件付きのアドオンと追加効果を新しい値に（版1からでも二重にかけない）', () => {
    const items = [
      { uid: 1, id: 'sqli' as const, rarity: 0 as const, main: 0.033, extras: [{ id: 'f_hit', v: 0.008 }] },
      { uid: 2, id: 'cryptojacker' as const, rarity: 1 as const, main: 3.0, plus: true, extras: [] },
    ];
    migrateItems(items, 4);
    // SQLInjection は版5（0.10）を経て版6（クリティカルのダメージ倍率 +1.5倍）に
    expect(items[0].main).toBeCloseTo(1.65);
    expect(items[0].extras[0].v).toBeCloseTo(0.002);
    expect(items[1].main).toBeCloseTo(16);
    const old = [{ uid: 3, id: 'miner' as const, rarity: 0 as const, main: 0.1, extras: [{ id: 'f_early', v: 0.6 }] }];
    migrateItems(old, 1);
    expect(old[0].extras[0].v).toBeCloseTo(1.5);
  });
  it('版10 → 11: PrivilegeEscalation（+ も）を2倍に。ぶれはそのまま、版11のものは変えない', () => {
    const items = [
      // 版10の COMMON（0.25）の 110%、+ の EPIC（4.20）の 90%
      { uid: 1, id: 'privesc' as const, rarity: 0 as const, main: 0.275, extras: [{ id: 'f_hit', v: 0.004 }] },
      { uid: 2, id: 'privesc' as const, rarity: 3 as const, main: 3.78, plus: true, extras: [] },
      { uid: 3, id: 'sqli' as const, rarity: 0 as const, main: 9.0, extras: [] },
    ];
    migrateItems(items, 10);
    expect(items[0].main).toBeCloseTo(0.55);
    expect(items[0].extras[0].v).toBeCloseTo(0.004);
    expect(items[1].main).toBeCloseTo(7.56);
    expect(items[2].main).toBeCloseTo(9.0);
    const now = [{ uid: 4, id: 'privesc' as const, rarity: 0 as const, main: 0.5, extras: [] }];
    migrateItems(now, 11);
    expect(now[0].main).toBeCloseTo(0.5);
  });
  it('版4・版8 の PrivilegeEscalation も、二重にかけずに今の表に合わせる', () => {
    // 版4: COMMON 0.1（→ 版5で 0.25 → 版11で 0.5）、+ の COMMON 0.30（→ 版8の 0.75 → 版9の 1.5 → 版11で 3.0）
    const v4 = [
      { uid: 1, id: 'privesc' as const, rarity: 0 as const, main: 0.1, extras: [] },
      { uid: 2, id: 'privesc' as const, rarity: 0 as const, main: 0.3, plus: true, extras: [] },
    ];
    migrateItems(v4, 4);
    expect(v4[0].main).toBeCloseTo(0.5);
    expect(v4[1].main).toBeCloseTo(3.0);
    // 版8の + の LEGENDARY 3.25（→ 版9の 6.00 → 版11で 12.0）
    const v8 = [{ uid: 3, id: 'privesc' as const, rarity: 4 as const, main: 3.25, plus: true, extras: [] }];
    migrateItems(v8, 8);
    expect(v8[0].main).toBeCloseTo(12.0);
  });
  it('版11 → 12: Replicator（+ も）を下げる。ぶれはそのまま、版12のものは変えない', () => {
    const items = [
      // 版11の COMMON（0.12）の 110%、+ の ZERO-DAY（0.85）の 90%
      { uid: 1, id: 'replicator' as const, rarity: 0 as const, main: 0.132, extras: [] },
      { uid: 2, id: 'replicator' as const, rarity: 4 as const, main: 0.765, plus: true, extras: [] },
      { uid: 3, id: 'forkbomb' as const, rarity: 0 as const, main: 8, extras: [] },
    ];
    migrateItems(items, 11);
    expect(items[0].main).toBeCloseTo(0.088);
    expect(items[1].main).toBeCloseTo(0.495);
    expect(items[2].main).toBeCloseTo(8);
    const now = [{ uid: 4, id: 'replicator' as const, rarity: 0 as const, main: 0.08, extras: [] }];
    migrateItems(now, 12);
    expect(now[0].main).toBeCloseTo(0.08);
    // 版1（0.10）からのものも、二重にかけずに今の表へ
    const v1 = [{ uid: 5, id: 'replicator' as const, rarity: 0 as const, main: 0.10, extras: [] }];
    migrateItems(v1, 1);
    expect(v1[0].main).toBeCloseTo(0.08);
  });
});

describe('持ち物の操作', () => {
  it('同じ名前のアドオンは2つ装備できない。スロット同士は入れ替えられる', () => {
    const st = newSave().addons;
    const rand = makeRng(5);
    const a = newItem(st, 'boost', 0, rand);
    const b = newItem(st, 'boost', 1, rand);
    const c = newItem(st, 'miner', 0, rand);
    [a, b, c].forEach((i) => addItem(st, i));
    expect(equip(st, a.uid, 0)).toBeNull();
    expect(equip(st, b.uid, 1)).not.toBeNull();
    // 同じスロットに入れ替えるのはよい
    expect(equip(st, b.uid, 0)).toBeNull();
    expect(st.equipped[0]).toBe(b.uid);
    expect(equip(st, c.uid, 2)).toBeNull();
    expect(equip(st, c.uid, 0)).toBeNull();
    expect(st.equipped[0]).toBe(c.uid);
    expect(st.equipped[2]).toBe(b.uid);
    expect(unequip(st, 2)).toBeNull();
    expect(inventory(st).length).toBe(2);
  });
  it('インベントリが満杯なら自動で分解する', () => {
    const st = newSave().addons;
    const rand = makeRng(6);
    for (let i = 0; i < INVENTORY_CAP; i++) expect(addItem(st, newItem(st, 'miner', 0, rand))).toBe('added');
    expect(addItem(st, newItem(st, 'miner', 2, rand))).toBe('dismantled');
    expect(st.fragments).toBe(10);
  });
  it('分解でフラグメント、同じもの3つの合成で1つ上のレア度', () => {
    const st = newSave().addons;
    const rand = makeRng(7);
    const items = [0, 1, 2].map(() => newItem(st, 'stealth', 1, rand));
    items.forEach((i) => addItem(st, i));
    const made = merge(st, items[0].uid, rand);
    expect(typeof made).not.toBe('string');
    if (typeof made !== 'string') expect(made.rarity).toBe(2);
    expect(st.items.length).toBe(1);
    expect(dismantle(st, st.items[0].uid)).toBe(10);
    expect(st.items.length).toBe(0);
  });
});

describe('整列', () => {
  it('レア度の高い順 → 役割（BURST, SIEGE, HARVEST）→ 定義の順に並ぶ', () => {
    const st = newSave().addons;
    const rand = makeRng(11);
    const make: [Parameters<typeof newItem>[1], 0 | 1 | 2 | 3][] = [
      ['miner', 3], ['exploit', 0], ['boost', 0], ['stealth', 0], ['miner', 0], ['boost', 2], ['overflow', 2],
    ];
    for (const [id, r] of make) addItem(st, newItem(st, id, r, rand));
    sortItems(st);
    expect(st.items.map((i) => `${i.id}${i.rarity}`)).toEqual(
      ['miner3', 'boost2', 'overflow2', 'boost0', 'exploit0', 'stealth0', 'miner0'],
    );
    expect([...st.items].sort(compareItems)).toEqual(st.items);
  });
});

describe('深度41〜60のアドオン', () => {
  const statsWith = (id: Parameters<typeof newItem>[1], levels = emptyLevels()) => {
    const save = newSave();
    save.levels = levels;
    save.addons.unlocked = true;
    const item = newItem(save.addons, id, 0, makeRng(12), 1);
    addItem(save.addons, item);
    equip(save.addons, item.uid, 0);
    return currentStats(save);
  };
  it('Overload は威力 +300%、衝突ごとの威力上昇 -50%', () => {
    const st = statsWith('overload', { ...emptyLevels(), hitGain: 4 });
    expect(st.powerMult).toBeCloseTo(4);
    expect(st.hitGain).toBeCloseTo(0.1);
    expect(statsWith('overload', { ...emptyLevels(), hitGain: 20 }).hitGain).toBeCloseTo(0.5);
  });
  it('ForkBomb は増殖数を直接増やし、今のボール数の割合も追加する（+ でなくても）', () => {
    expect(statsWith('forkbomb').split).toBe(1 + 8);
    expect(statsWith('forkbomb').replicatorPct).toBeCloseTo(0.06);
    // ぶれは主効果と同じ（110% なら 2つ目も 110%）、+ は表が別
    const it110 = { uid: 1, id: 'forkbomb' as const, rarity: 2 as const, main: 18 * 1.1, extras: [] };
    expect(itemMods(it110).replicatorPct).toBeCloseTo(0.09 * 1.1);
    expect(itemLines(it110)[0]).toContain('今のボール数の 9.9% を追加');
    const plus = { uid: 2, id: 'forkbomb' as const, rarity: 4 as const, main: 340, plus: true, extras: [] };
    expect(itemMods(plus).replicatorPct).toBeCloseTo(0.38);
    expect(statsWith('darkmarket').clearFragments).toBeCloseTo(0.1);
  });
  it('Heartbleed: 代償は獲得データ量が10分の1（+ は半分）。半分を切った層へのクリティカル倍率が上がる', () => {
    const base = statsWith('boost');
    const st = statsWith('heartbleed');
    expect(st.dataMult / base.dataMult).toBeCloseTo(0.1);
    expect(st.halfHpCritMult).toBeCloseTo(st.critMult + 1.0);
    const plus = { uid: 1, id: 'heartbleed' as const, rarity: 4 as const, main: 1.0 * 1.1, plus: true, extras: [] };
    const m = itemMods(plus);
    expect(m.dataCut).toBeCloseTo(0.5);
    expect(m.halfHpCritMultAdd).toBeCloseTo(20 * 1.1);
    expect(m.halfHpDoubleCrit).toBeCloseTo(0.48 * 1.1);
    expect(itemLines(plus)[0]).toContain('獲得データ量が半分');
    expect(itemLines(plus)[0]).toContain('クリティカルのダメージ倍率 +22倍');
    // 半分を切ってからのクリティカルは強くなる（必ずクリティカルにして比べる）
    const dmg = (halfHpCritMultAdd: number) => {
      const s = buildStats({ ...emptyLevels(), power: 50 }, { ...emptyMods(), critChance: 1, halfHpCritMultAdd }, 1);
      const sim = new StageSim(1, s, 500, 4);
      // 壊れない固さにして、半分を切った状態から始める
      sim.layers[0].max = new Decimal(1e9);
      sim.layers[0].hp = new Decimal(4e8);
      const before = sim.layers[0].hp;
      for (let i = 0; i < SIM_HZ * 3; i++) sim.step(1 / SIM_HZ);
      return before.sub(sim.layers[0].hp).toNumber();
    };
    expect(dmg(3) / dmg(0)).toBeGreaterThan(1.5);
  });
  it('Overload: 代償に逆探知速度 +25% も付く', () => {
    const base = statsWith('boost');
    expect(statsWith('overload').traceMult / base.traceMult).toBeCloseTo(1.25);
  });
  it('DDoS: 上限を超えた初期ボールの50%（+ は100%）が、開始時から過剰複製になる（上限の2倍まで）', () => {
    const m = itemMods({ uid: 1, id: 'ddos', rarity: 0, main: 1.0, extras: [] });
    expect(m.startOverflowPct).toBeCloseTo(0.5);
    expect(itemMods({ uid: 2, id: 'ddos', rarity: 0, main: 6.0, plus: true, extras: [] }).startOverflowPct).toBeCloseTo(1);
    const sim = (startBalls: number, startOverflowPct: number) =>
      new StageSim(1, buildStats({ ...emptyLevels(), startBalls: startBalls - 1 }, { ...emptyMods(), startOverflowPct }, 1), 100, 1);
    expect(sim(160, 0.5).overflow).toBe(30);
    expect(sim(160, 0.5).balls.length).toBe(100);
    expect(sim(160, 0).overflow).toBe(0);
    expect(sim(80, 0.5).overflow).toBe(0);
    expect(sim(1000, 1).overflow).toBe(200);
  });
  it('ChainReaction はクリティカルのたびに共有の威力を上げる', () => {
    const run = (critChainHits: number) => {
      const st = buildStats({ ...emptyLevels(), hitGain: 10, power: 5 }, { ...emptyMods(), critChance: 0.5, critChainHits }, 1);
      const sim = new StageSim(30, st, 2000, 3);
      let crits = 0;
      for (let i = 0; i < SIM_HZ * 5 && sim.state === 'running'; i++) crits += sim.step(1 / SIM_HZ).crits;
      return { shared: sim.shared, crits, hitGain: st.hitGain };
    };
    const a = run(0);
    const b = run(4);
    expect(a.crits).toBeGreaterThan(0);
    expect(b.shared.toNumber()).toBeGreaterThan(a.shared.toNumber() + b.crits * b.hitGain.toNumber() * 3);
  });
});

describe('効果の計算', () => {
  it('装備したアドオンと実績の % を足して、強化の値に掛ける', () => {
    const save = newSave();
    save.addons.unlocked = true;
    const item = newItem(save.addons, 'boost', 1, makeRng(8), 1);
    addItem(save.addons, item);
    equip(save.addons, item.uid, 0);
    save.achievements.push('first_contact');
    const st = currentStats(save);
    expect(st.powerMult).toBeCloseTo(1 + 0.4 + 0.05);
    expect(modsOf(save).addon.powerPct).toBeCloseTo(0.4);
  });
  it('Replicator は増殖のときに今のボール数の割合を追加する', () => {
    const levels = { ...emptyLevels(), startBalls: 20, power: 100 };
    const run = (replicatorPct: number) => {
      const sim = new StageSim(1, buildStats(levels, { ...emptyMods(), replicatorPct }), 2000, 9);
      for (let i = 0; i < SIM_HZ * 30 && sim.state === 'running'; i++) sim.step(1 / SIM_HZ);
      return sim.balls.length;
    };
    expect(run(0.2)).toBeGreaterThan(run(0) * 2);
  });
  it('ゲージ回復の効果で、層を壊すと逆探知ゲージが下がる', () => {
    const sim = new StageSim(1, buildStats({ ...emptyLevels(), power: 50 }, { ...emptyMods(), breakHeal: 0.5 }), 2000, 1);
    sim.trace = 0.4;
    let broke = false;
    for (let i = 0; i < SIM_HZ * 10 && !broke; i++) broke = sim.step(1 / SIM_HZ).broken.length > 0;
    expect(broke).toBe(true);
    expect(sim.trace).toBeLessThan(0.1);
  });
});

describe('実績', () => {
  it('深度20をクリアすると1行目がそろう', () => {
    const save = newSave();
    save.maxDepth = 21;
    save.stats.layersBroken = 300;
    save.stats.totalData = new Decimal(5000);
    save.levels.power = 12;
    expect(checkAchievements(save).length).toBe(5);
    expect(rowDone(save, 0)).toBe(true);
    expect(rowDone(save, 1)).toBe(false);
    // 2回目は何も増えない
    expect(checkAchievements(save).length).toBe(0);
  });
});
