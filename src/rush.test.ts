import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from './achievements';
import { SIM_HZ } from './config';
import { currentStats } from './inventory';
import {
  applyRush, BACKDOOR_SECONDS, nextWait, RUSH_CLEAR_FX, RUSH_INTERVAL, RUSH_SECONDS, RushClock, rushUnlocked,
} from './rush';
import { newSave } from './save';
import { StageSim } from './sim';
import { buildStats, emptyLevels } from './upgrades';
import { emptyMods } from './mods';

const stats = () => buildStats(emptyLevels(), emptyMods());

describe('バックドアの時間', () => {
  it('間隔は15分の ±10%', () => {
    expect(nextWait(() => 0)).toBeCloseTo(RUSH_INTERVAL * 0.9);
    expect(nextWait(() => 1)).toBeCloseTo(RUSH_INTERVAL * 1.1);
    expect(nextWait(() => 0.5)).toBeCloseTo(RUSH_INTERVAL);
  });

  it('待ち時間が来たら出て、20秒で消え、次の待ち時間が始まる', () => {
    const st = { wait: 10, count: 0 };
    const c = new RushClock(() => st, () => 0.5);
    expect(c.tick(9, true)).toBeNull();
    expect(c.tick(2, true)).toBe('backdoor');
    expect(c.tick(BACKDOOR_SECONDS - 1, true)).toBeNull();
    expect(c.tick(2, true)).toBe('idle');
    expect(st.wait).toBeCloseTo(RUSH_INTERVAL);
    expect(st.count).toBe(0);
  });

  it('残っている待ち時間が間隔より長ければ、間隔の上限まで縮める', () => {
    const st = { wait: 1e6, count: 0 };
    new RushClock(() => st).tick(0, true);
    expect(st.wait).toBeCloseTo(RUSH_INTERVAL * 1.1);
  });

  it('通常ミッションの間も時間は進むが、出るのは通常のステージに戻ってから', () => {
    const st = { wait: 10, count: 0 };
    const c = new RushClock(() => st);
    expect(c.tick(30, false)).toBeNull();
    expect(st.wait).toBeLessThan(0);
    expect(c.tick(0.1, true)).toBe('backdoor');
  });

  it('出ている間に通常ミッションを始めたら引っ込み、戻ったらすぐ出る', () => {
    const st = { wait: 0, count: 0 };
    const c = new RushClock(() => st);
    expect(c.tick(0.1, true)).toBe('backdoor');
    expect(c.tick(0.1, false)).toBe('idle');
    expect(c.tick(5, false)).toBeNull();
    expect(c.tick(0.1, true)).toBe('backdoor');
  });

  it('押すと30秒のラッシュになり、終わったら次の待ち時間が始まる', () => {
    const st = { wait: 0, count: 0 };
    const c = new RushClock(() => st, () => 0);
    expect(c.open()).toBe(false);
    c.tick(0.1, true);
    expect(c.open()).toBe(true);
    expect(c.rushing).toBe(true);
    expect(st.count).toBe(1);
    // ラッシュ中に通常ミッションへ行っても、ラッシュの時間は進む
    expect(c.tick(RUSH_SECONDS - 1, false)).toBeNull();
    expect(c.tick(2, true)).toBe('idle');
    expect(c.rushing).toBe(false);
    expect(st.wait).toBeCloseTo(RUSH_INTERVAL * 0.9);
  });
});

describe('DOPA RUSH の効果', () => {
  it('威力10倍・速さ2倍・逆探知が止まる', () => {
    const st = stats();
    const r = applyRush(st);
    expect(r.finalPowerMult).toBeCloseTo(st.finalPowerMult * 10);
    expect(r.speed).toBeCloseTo(st.speed * 2);
    expect(r.traceMult).toBe(0);
    const sim = new StageSim(30, r, 500, 1);
    for (let i = 0; i < SIM_HZ * 60 && sim.state === 'running'; i++) sim.step(1 / SIM_HZ);
    expect(sim.trace).toBe(0);
  });

  it('クリア演出は 1/4。Overclock+ の 1/4 とは重ならない', () => {
    const st = stats();
    expect(applyRush(st).clearFxMult).toBe(RUSH_CLEAR_FX);
    expect(applyRush({ ...st, clearFxMult: 0.25 }).clearFxMult).toBe(0.25);
    // Overclock+ より短くなる設定があれば、そちらを使う
    expect(applyRush({ ...st, clearFxMult: 0.1 }).clearFxMult).toBe(0.1);
  });

  it('ボールは今の層のすぐ上へ移り、下へ落ちていく', () => {
    const sim = new StageSim(30, applyRush(stats()), 500, 1);
    sim.cur = 3;
    sim.warpToCurrent();
    const top = sim.layers[3].y;
    for (const b of sim.balls) {
      expect(b.y).toBeLessThan(top);
      expect(b.y).toBeGreaterThan(top - 100);
      expect(b.vy).toBeGreaterThan(0);
    }
  });

  it('実績の2行目をそろえると解放', () => {
    const save = newSave();
    expect(rushUnlocked(save)).toBe(false);
    save.achievements = ACHIEVEMENTS.filter((a) => a.row === 1).map((a) => a.id);
    expect(rushUnlocked(save)).toBe(true);
    // 普段の能力値は変わらない
    expect(currentStats(save).traceMult).toBeGreaterThan(0);
  });
});
