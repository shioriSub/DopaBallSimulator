import { afterEach, describe, expect, it } from 'vitest';
import { Decimal } from './big';
import { cosmic, mergeCosmic, newCosmicState, planetGravity, syncGravity } from './cosmic';
import { loadSave, newSave } from './save';
import { StageSim } from './sim';
import { buildStats, emptyLevels } from './upgrades';
import { emptyMods } from './mods';
import { encodeSave } from './savecode';

// テストの環境には localStorage がないので、簡単なものを置く
const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

afterEach(() => {
  cosmic.gravity = 1;
  store.clear();
});

describe('重力', () => {
  it('惑星の重力: 地球は1G、エデンは1.2G', () => {
    expect(planetGravity('earth')).toBe(1);
    expect(planetGravity('eden')).toBe(1.2);
  });

  it('ボール威力とデータの指数を重力で割る', () => {
    syncGravity({ ...newCosmicState(), planet: 'eden' });
    const st = buildStats(emptyLevels());
    expect(st.powerExp).toBeCloseTo(1 / 1.2);
    expect(st.dataExp).toBeCloseTo(1 / 1.2);
  });

  it('ほかの指数の効果をかけたあとで、最後に重力で割る（LOCKDOWN の1.05乗なら 1.05 ÷ 1.5 = 0.7）', () => {
    cosmic.gravity = 1.5;
    const mods = { ...emptyMods(), powerExpAdd: 0.05 };
    expect(buildStats(emptyLevels(), mods).powerExp).toBeCloseTo(0.7);
  });

  it('1G（地球）では何も変わらない', () => {
    syncGravity(newCosmicState());
    const st = buildStats(emptyLevels());
    expect(st.powerExp).toBe(1);
    expect(st.dataExp).toBe(1);
  });

  it('ステージの威力と手に入るデータに指数がかかる', () => {
    const base = { ...buildStats(emptyLevels()), power: 1e6 };
    const earth = new StageSim(30, base, 100, 1);
    const heavy = new StageSim(30, { ...base, powerExp: 1 / 2, dataExp: 1 / 2 }, 100, 1);
    expect(heavy.hitPower.toNumber()).toBeCloseTo(Math.sqrt(earth.hitPower.toNumber()), 3);
    // 層を1枚壊したときのデータも、1回分ずつ指数がかかる
    const firstBreak = (sim: StageSim) => {
      sim.layers[0].hp = new Decimal(0.5);
      for (let i = 0; i < 600; i++) {
        const ev = sim.step(1 / 60);
        if (ev.broken.length) return ev.broken[0].data;
      }
      throw new Error('層が壊れない');
    };
    const a = firstBreak(earth);
    const b = firstBreak(heavy);
    expect(b.toNumber()).toBeCloseTo(Math.sqrt(a.toNumber()), 6);
  });
});

describe('DLC のセーブ', () => {
  it('新しいセーブは地球から始まる', () => {
    expect(newSave().cosmic.planet).toBe('earth');
  });

  it('DLC の項目がない古いセーブも読める', () => {
    const old = JSON.parse(JSON.stringify(newSave())) as Record<string, unknown>;
    delete old.cosmic;
    localStorage.setItem('dopaball.save.v2', encodeSave(JSON.stringify(old)));
    const s = loadSave();
    expect(s.cosmic).toEqual(newCosmicState());
  });

  it('知らない惑星や壊れた項目は、既定の値に戻す', () => {
    const m = mergeCosmic(newCosmicState(), { planet: 'pluto' as never, visited: ['eden', 'pluto'] as never, records: { eden: 120 } });
    expect(m.planet).toBe('earth');
    expect(m.visited).toEqual(['eden']);
    expect(m.records.eden).toBe(120);
    expect(m.story.eden).toBe(false);
  });
});
