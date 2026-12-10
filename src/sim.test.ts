import { describe, expect, it } from 'vitest';
import { SIM_HZ } from './config';
import { formatBytes, formatNum } from './format';
import { StageSim } from './sim';
import { clearBonus, isBoss, layerCount, layerData, layerHp, traceSeconds } from './stage';
import { costAt, emptyLevels, isMaxed, quote, statsFrom, UPGRADE_BY_ID } from './upgrades';

function runStage(depth: number, levels = emptyLevels(), cap = 2000, seed = 42) {
  const sim = new StageSim(depth, statsFrom(levels), cap, seed);
  let data = 0;
  let broken = 0;
  for (let i = 0; i < SIM_HZ * 120 && sim.state === 'running'; i++) {
    const ev = sim.step(1 / SIM_HZ);
    data += ev.data.toNumber();
    broken += ev.broken.length;
  }
  return { sim, data, broken };
}

describe('データ量の表示', () => {
  it('容量の単位で表示する', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(999)).toBe('999 B');
    expect(formatBytes(1000)).toBe('1.00 KB');
    expect(formatBytes(12_480_000)).toBe('12.5 MB');
    expect(formatBytes(1e30)).toBe('1.00 QB');
    expect(formatBytes(1e33)).toBe('1.00e33 B');
  });
  it('大きな数を縮めて表示する', () => {
    expect(formatNum(950)).toBe('950');
    expect(formatNum(12_345)).toBe('12.3K');
  });
});

describe('ステージ構成', () => {
  it('層の数は20階層ごとに2枚増え、100階層ごとに10枚へ戻る。ボスは10枚多い', () => {
    expect(layerCount(1)).toBe(10);
    expect(layerCount(19)).toBe(10);
    expect(layerCount(20)).toBe(20);
    expect(layerCount(21)).toBe(12);
    expect(layerCount(99)).toBe(18);
    expect(layerCount(100)).toBe(28);
    expect(layerCount(101)).toBe(10);
  });
  it('20階層を越えるごとに、獲得データが段階的に大きく増える', () => {
    const step = (d: number) => layerData(d + 1).div(layerData(d)).toNumber();
    expect(step(20)).toBeGreaterThan(step(19) * 2);
    expect(step(40)).toBeGreaterThan(step(39) * 2);
  });
  it('深度26からは、一番上の層の耐久値が1深度ごとに一定の倍率で伸びる', () => {
    expect(layerHp(31, 0).div(layerHp(30, 0)).toNumber()).toBeCloseTo(1.3, 2);
    expect(layerHp(36, 0).div(layerHp(35, 0)).toNumber()).toBeCloseTo(1.3, 2);
    expect(layerHp(51, 0).div(layerHp(50, 0)).toNumber()).toBeCloseTo(1.32, 2);
  });
  it('ボスは逆探知されるまでの時間が長い', () => {
    expect(traceSeconds(20)).toBeGreaterThan(traceSeconds(19));
  });
  it('深いほど、1枚下に進んだときの耐久値の上がり幅も大きい', () => {
    const ratio = (d: number) => layerHp(d, 9).div(layerHp(d, 0)).toNumber();
    expect(ratio(30)).toBeGreaterThan(ratio(10));
    expect(ratio(10)).toBeGreaterThan(ratio(1));
  });
  it('下の層ほど耐久値が高く、深いほど硬い', () => {
    for (let i = 1; i < layerCount(5); i++) expect(layerHp(5, i).toNumber()).toBeGreaterThan(layerHp(5, i - 1).toNumber());
    expect(layerHp(10, 0).toNumber()).toBeGreaterThan(layerHp(9, 0).toNumber());
  });
  it('20階層ごとにボス', () => {
    expect(isBoss(20)).toBe(true);
    expect(isBoss(21)).toBe(false);
    expect(clearBonus(20).toNumber()).toBeGreaterThan(clearBonus(19).toNumber());
  });
});

describe('強化', () => {
  it('価格はレベルごとに上がる', () => {
    const def = UPGRADE_BY_ID.power;
    expect(costAt(def, 1).toNumber()).toBeGreaterThan(costAt(def, 0).toNumber());
  });
  it('x1 はお金が足りないと買えない。MAX は買えるだけ買う', () => {
    const def = UPGRADE_BY_ID.power;
    expect(quote(def, 0, 1, 1).count).toBe(0);
    expect(quote(def, 0, 15, 1).count).toBe(1);
    const m = quote(def, 0, 100, 'max');
    expect(m.count).toBeGreaterThan(1);
    expect(m.cost.toNumber()).toBeLessThanOrEqual(100);
  });
  it('上限のある強化はそれ以上買えない', () => {
    const def = UPGRADE_BY_ID.speed;
    expect(quote(def, def.maxLevel!, 1e99, 'max').count).toBe(0);
  });
  it('威力は Lv.1 で 10、画面上の Lv.25 で効果が2倍になる', () => {
    const def = UPGRADE_BY_ID.power;
    expect(def.value(0)).toBe(10);
    expect(def.value(1)).toBe(12);
    // 画面上の Lv.25 の基本値は 78、節目で2倍
    expect(def.value(24)).toBe(78 * 2);
  });
  it('威力の上昇幅は 2 から始まり、レベル10ごとに 1 増える', () => {
    const def = UPGRADE_BY_ID.power;
    // 内部レベル l = 画面上の Lv.(l+1)
    expect(def.value(1) - def.value(0)).toBe(2); // Lv.1 → 2
    expect(def.value(9) - def.value(8)).toBe(2); // Lv.9 → 10
    expect(def.value(10) - def.value(9)).toBe(3); // Lv.10 → 11
    expect(def.value(20) - def.value(19)).toBe(4); // Lv.20 → 21
  });
  it('衝突ごとの威力上昇は Lv.1 で 0、1レベルごとに +0.05', () => {
    expect(UPGRADE_BY_ID.hitGain.value(0)).toBe(0);
    expect(UPGRADE_BY_ID.hitGain.value(3)).toBeCloseTo(0.15);
  });
  it('獲得データ量は +X% で表示する', () => {
    const d = UPGRADE_BY_ID.dataGain;
    expect(d.format(d.value(0))).toBe('+0%');
    expect(d.format(d.value(2))).toBe('+20%');
  });
  it('逆探知速度は1レベルごとに -2%、Lv.26（-50%）まで', () => {
    const d = UPGRADE_BY_ID.trace;
    expect(d.format(d.value(1))).toBe('-2%');
    expect(d.format(d.value(25))).toBe('-50%');
    expect(isMaxed(d, 25)).toBe(true);
    expect(isMaxed(d, 24)).toBe(false);
  });
  it('ボール速度は Lv.21（+100%）まで', () => {
    const d = UPGRADE_BY_ID.speed;
    expect(d.format(d.value(20))).toBe('+100%');
    expect(isMaxed(d, 20)).toBe(true);
  });
  it('初期ボール数は Lv.1 で 1 個', () => {
    expect(UPGRADE_BY_ID.startBalls.value(0)).toBe(1);
  });
  it('増殖数は、他の強化より値上がりが急', () => {
    for (const id of ['split'] as const) {
      const d = UPGRADE_BY_ID[id];
      for (const o of ['power', 'speed', 'dataGain', 'trace', 'hitGain'] as const) {
        expect(d.growth).toBeGreaterThan(UPGRADE_BY_ID[o].growth);
        // 数レベル買うと、どの強化よりも高くなる
        expect(d.baseCost * d.growth ** 5).toBeGreaterThan(UPGRADE_BY_ID[o].baseCost * UPGRADE_BY_ID[o].growth ** 5);
      }
    }
  });
});

describe('1ステージの計算', () => {
  it('強化なしでも深度1は逆探知が満タンになる前にクリアできる', () => {
    const { sim, broken, data } = runStage(1);
    expect(sim.state).toBe('cleared');
    expect(broken).toBe(10);
    expect(sim.time).toBeLessThan(30);
    expect(sim.time).toBeGreaterThan(8);
    expect(data).toBeGreaterThan(0);
  });
  it('層を壊すたびにボールが増える', () => {
    const { sim } = runStage(1);
    expect(sim.balls.length).toBe(1 + 10);
  });
  it('強化なしだと数階層で行き詰まる', () => {
    expect(runStage(6).sim.state).toBe('failed');
    expect(runStage(15).sim.state).toBe('failed');
  });
  it('ボールは上限を超えず、超えた分は威力に変換される', () => {
    const levels = { ...emptyLevels(), split: 20, power: 200 };
    const { sim } = runStage(1, levels, 30);
    expect(sim.balls.length).toBeLessThanOrEqual(30);
    expect(sim.overflow).toBeGreaterThan(0);
    expect(sim.overflowMult).toBeGreaterThan(1);
  });
  it('衝突で上がる威力は全てのボールで共有される', () => {
    const levels = { ...emptyLevels(), hitGain: 5, startBalls: 4 };
    const sim = new StageSim(30, statsFrom(levels), 2000, 1);
    let hits = 0;
    for (let i = 0; i < SIM_HZ * 3; i++) hits += sim.step(1 / SIM_HZ).hits;
    expect(hits).toBeGreaterThan(0);
    expect(sim.shared.toNumber()).toBeCloseTo(hits * 0.25);
    expect(sim.hitPower.toNumber()).toBeCloseTo(10 + hits * 0.25);
  });
  it('同じシードなら同じ結果になる', () => {
    expect(runStage(3, emptyLevels(), 2000, 7).sim.time).toBe(runStage(3, emptyLevels(), 2000, 7).sim.time);
  });
  it('ボールは層をすり抜けない', () => {
    const sim = new StageSim(1, statsFrom({ ...emptyLevels(), speed: 40 }), 2000, 3);
    for (let i = 0; i < SIM_HZ * 5 && sim.state === 'running'; i++) {
      sim.step(1 / SIM_HZ);
      const layer = sim.currentLayer;
      if (!layer) break;
      for (const b of sim.balls) expect(b.y).toBeLessThanOrEqual(layer.y);
    }
  });
});
