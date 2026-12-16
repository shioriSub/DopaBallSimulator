import { afterEach, describe, expect, it } from 'vitest';
import { Decimal } from './big';
import { activate, applyCalamity, choosePick, depthMult, freePick, tickCalamity } from './calamity';
import { cosmic } from './cosmic';
import { newSave } from './save';
import { StageSim } from './sim';
import { travelTo } from './travel';
import { buildStats, emptyLevels } from './upgrades';

afterEach(() => {
  cosmic.gravity = 1;
});

function onEden() {
  const s = newSave();
  s.sing.apocalypse = true;
  travelTo(s, 'eden');
  return s;
}

describe('ピック', () => {
  it('EDEN の最初の訪問では、着いたときに太陽嵐・核分裂・熱異常から選ぶ', () => {
    const s = onEden();
    expect(s.cosmic.pick).toEqual(['solar', 'fission', 'thermal']);
    expect(choosePick(s, 'fission')).toBe(true);
    expect(s.cosmic.calamities).toEqual(['fission']);
    expect(s.cosmic.pick).toBe(null);
    expect(choosePick(s, 'solar')).toBe(false);
  });

  it('2回目の EDEN はランダム。持っているものは出さない', () => {
    const s = onEden();
    travelTo(s, 'earth');
    expect(s.cosmic.pick).toBe(null); // 地球では使えない
    travelTo(s, 'eden');
    expect(s.cosmic.tutorial).toBe(false);
    s.cosmic.calamities = ['solar'];
    const p = freePick(s, 'arrival', () => 0)!;
    expect(p).not.toContain('solar');
    expect(p.length).toBeGreaterThan(0);
  });
});

describe('CHAOS と発動', () => {
  it('EDEN では1分に1.5たまり、最大60で止まる。地球ではたまらない', () => {
    const s = onEden();
    expect(s.cosmic.chaos).toBe(30);
    tickCalamity(s, 60);
    expect(s.cosmic.chaos).toBeCloseTo(31.5);
    tickCalamity(s, 3600);
    expect(s.cosmic.chaos).toBe(60);
    travelTo(s, 'earth');
    tickCalamity(s, 60);
    expect(s.cosmic.chaos).toBe(0);
  });

  it('発動すると CHAOS を使い、再発動で残り時間が延びる。切れたら返す', () => {
    const s = onEden();
    choosePick(s, 'solar');
    expect(activate(s, 'solar')).toBe(true);
    expect(s.cosmic.chaos).toBe(21);
    expect(s.cosmic.active.solar).toBe(300);
    tickCalamity(s, 100);
    activate(s, 'solar');
    expect(s.cosmic.active.solar).toBeCloseTo(500);
    expect(tickCalamity(s, 499)).toEqual([]);
    expect(tickCalamity(s, 2)).toEqual(['solar']);
    expect(s.cosmic.active.solar).toBeUndefined();
  });

  it('持っていないもの・CHAOS が足りないときは発動できない', () => {
    const s = onEden();
    expect(activate(s, 'solar')).toBe(false);
    choosePick(s, 'solar');
    s.cosmic.chaos = 8;
    expect(activate(s, 'solar')).toBe(false);
  });
});

describe('効果', () => {
  it('倍率は深度100ごとに伸びる', () => {
    expect(depthMult(1e3, 10, 99).toNumber()).toBe(1e3);
    expect(depthMult(1e3, 10, 100).toNumber()).toBe(1e4);
    expect(depthMult(1e3, 10, 350).toNumber()).toBe(1e6);
  });

  it('太陽嵐は重力の指数のあとにかかる', () => {
    const s = onEden();
    choosePick(s, 'solar');
    const base = buildStats(emptyLevels());
    activate(s, 'solar');
    const st = applyCalamity(base, s, 150);
    const plain = new StageSim(150, base, 500, 1);
    const storm = new StageSim(150, st, 500, 1);
    // 1.5G で指数が 2/3 になっても、倍率はそのまま ×10,000
    expect(storm.hitPower.div(plain.hitPower).toNumber()).toBeCloseTo(1e4, 3);
  });

  it('核分裂は増殖数と過剰複製の倍率、熱異常は速さと衝突ごとの威力上昇', () => {
    const s = onEden();
    s.cosmic.calamities = ['fission', 'thermal'];
    s.cosmic.chaos = 60;
    activate(s, 'fission');
    activate(s, 'thermal');
    const lv = emptyLevels();
    lv.hitGain = 5;
    const base = buildStats(lv);
    const st = applyCalamity(base, s, 0);
    expect(st.split).toBe(base.split * 10);
    expect(st.overflowX).toBe(100);
    expect(st.speed).toBe(base.speed * 3);
    expect(st.hitGain.div(base.hitGain).toNumber()).toBeCloseTo(100);
    // 過剰複製: 500個の上限で、500個分の過剰複製があれば、威力の倍率は 1 + 100
    const sim = new StageSim(1, st, 500, 1);
    sim.overflow = 500;
    expect(sim.overflowMult).toBeCloseTo(101);
  });

  it('発動していなければ何も変わらない', () => {
    const s = onEden();
    const base = buildStats(emptyLevels());
    expect(applyCalamity(base, s, 500)).toBe(base);
    expect(base.postExpPower.eq(new Decimal(1))).toBe(true);
  });
});
