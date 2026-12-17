import { afterEach, describe, expect, it } from 'vitest';
import { Decimal } from './big';
import { activate, applyCalamity, choosePick, depthMult, freePick, tickCalamity, upcomingPicks } from './calamity';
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
  it('EDEN の最初の訪問では、着いたときに太陽嵐・群発・熱異常から選ぶ（2026-12-17 に核分裂を群発に差し替え）', () => {
    const s = onEden();
    expect(s.cosmic.pick).toEqual(['solar', 'swarm', 'thermal']);
    expect(choosePick(s, 'swarm')).toBe(true);
    expect(s.cosmic.calamities).toEqual(['swarm']);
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

describe('これから手に入るピック（一覧の点線の枠）', () => {
  it('その惑星でシンギュラリティするまでは、シンギュラリティの枠を出す。地球では出さない', () => {
    const s = onEden();
    expect(upcomingPicks(s)).toHaveLength(1);
    s.sing.count = 1;
    expect(upcomingPicks(s)).toHaveLength(0);
    travelTo(s, 'earth');
    expect(upcomingPicks(s)).toHaveLength(0);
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
    // 1.2G で指数が小さくなっても、倍率はそのまま ×10,000
    expect(storm.hitPower.div(plain.hitPower).toNumber()).toBeCloseTo(1e4, 3);
  });

  it('群発は初期ボール数 ×1,000（深度100ごとに ×10）。上限を超えた分はすべて過剰複製', () => {
    const s = onEden();
    s.cosmic.calamities = ['swarm'];
    s.cosmic.chaos = 60;
    activate(s, 'swarm');
    const base = buildStats(emptyLevels());
    const st = applyCalamity(base, s, 0);
    expect(st.startBalls).toBe(base.startBalls * 1000);
    expect(applyCalamity(base, s, 150).startBalls).toBe(base.startBalls * 10000);
    const sim = new StageSim(1, st, 500, 1);
    expect(sim.balls.length).toBe(500);
    expect(sim.overflow).toBe(st.startBalls - 500);
    // 発動したときに、今のステージへ足す
    const plain = new StageSim(1, base, 500, 1);
    plain.addBalls(st.startBalls - base.startBalls);
    expect(plain.balls.length).toBe(500);
    expect(plain.overflow).toBe(st.startBalls - 500);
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

describe('特殊ボール', () => {
  const run = (sim: StageSim, sec: number, until?: () => boolean) => {
    for (let i = 0; i < sec * 60 && sim.state === 'running'; i++) {
      sim.step(1 / 60);
      if (until?.()) break;
    }
  };

  it('EDEN の最初の訪問の初回シンギュラリティでは、隕石・パルサー・原始星から選ぶ', () => {
    const s = onEden();
    choosePick(s, 'solar');
    expect(freePick(s, 'singularity')).toEqual(['meteor', 'pulsar', 'protostar']);
  });

  it('隕石は必ずクリティカルで、衝突ごとの威力上昇を起こさない', () => {
    const lv = emptyLevels();
    lv.hitGain = 5;
    const st = { ...buildStats(lv), critChance: 0, meteorMult: new Decimal(100) };
    const sim = new StageSim(1, st, 500, 7);
    // 通常のボールは1個だけにして、ずっと上に置いておく（当たるのは隕石だけ。0個だと失敗になる）
    sim.balls.length = 0;
    sim.balls.push({ x: 10, y: -10000, vx: 0, vy: 0 });
    let crits = 0;
    for (let i = 0; i < 6 * 60 && sim.state === 'running'; i++) {
      sim.balls[0].y = -10000;
      sim.balls[0].vy = 0;
      crits += sim.step(1 / 60).crits;
      if (crits > 0) break;
    }
    expect(crits).toBeGreaterThan(0);
    expect(sim.shared.toNumber()).toBe(0);
  });

  it('パルサーは5秒ごとに、圧縮前の増殖数だけ弾を撃つ。多すぎるとレーザー1本', () => {
    const base = buildStats(emptyLevels());
    const sim = new StageSim(1, { ...base, pulsarMult: new Decimal(10), splitRaw: 4 }, 500, 3);
    run(sim, 4.9);
    expect(sim.specials.bullets.length).toBe(0);
    run(sim, 0.15);
    expect(sim.specials.bullets.length).toBe(4);
    const big = new StageSim(1, { ...base, pulsarMult: new Decimal(10), splitRaw: 1000 }, 500, 3);
    run(big, 5.05);
    expect(big.specials.bullets.length).toBe(0);
    expect(big.specials.laser).not.toBe(null);
  });

  it('パルサーのレーザーは、層を壊したときに余ったダメージを次の層に持ち越す（2026-12-17）', () => {
    const base = buildStats(emptyLevels());
    const sim = new StageSim(1, { ...base, overkill: false, pulsarMult: new Decimal(1e30), splitRaw: 1000 }, 500, 3);
    // 通常のボールは1個だけにして、ずっと上に置いておく（当たるのはレーザーだけ）
    sim.balls.length = 0;
    sim.balls.push({ x: 10, y: -10000, vx: 0, vy: 0 });
    let broken = 0;
    for (let i = 0; i < 6 * 60 && sim.state === 'running'; i++) {
      sim.balls[0].y = -10000;
      sim.balls[0].vy = 0;
      broken += sim.step(1 / 60).broken.length;
    }
    // レーザー1本で、すべての層が壊れる
    expect(sim.state).toBe('cleared');
    expect(broken).toBe(sim.layerCount);
  });

  it('原始星は当たるたびに育ち、育ち具合はステージをまたいで残る', () => {
    const grow = { hits: 0, log: 0 };
    const st = { ...buildStats(emptyLevels()), protostar: grow, protoX: 0.01 };
    run(new StageSim(1, st, 500, 5), 5);
    expect(grow.hits).toBeGreaterThan(0);
    expect(grow.log).toBeCloseTo(grow.hits * Math.log10(1.01));
    const before = grow.hits;
    run(new StageSim(2, st, 500, 6), 3);
    expect(grow.hits).toBeGreaterThan(before);
  });

  it('原始星の効果が切れたら、育ち具合はなくなる', () => {
    const s = onEden();
    s.cosmic.calamities = ['protostar'];
    activate(s, 'protostar');
    s.cosmic.protostar.hits = 50;
    tickCalamity(s, 301);
    expect(s.cosmic.protostar).toEqual({ hits: 0, log: 0 });
  });
});

describe('実績 BREAK INFINITY と辞典', () => {
  it('ボールの威力が 1.8e308 に届くと達成。THE END の「ほかのすべて」には数えない', async () => {
    const { ACHIEVEMENTS, BREAK_INFINITY, checkAchievements } = await import('./achievements');
    const s = newSave();
    s.stats.maxPowerLog = 308.2;
    expect(checkAchievements(s).map((a) => a.id)).not.toContain(BREAK_INFINITY);
    s.stats.maxPowerLog = 308.3;
    expect(checkAchievements(s).map((a) => a.id)).toContain(BREAK_INFINITY);
    // 本編の実績をすべて持っていれば、DLC の実績がなくても THE END は取れる
    const t = newSave();
    t.achievements = ACHIEVEMENTS.filter((a) => a.row < 16 && a.id !== 'the_end').map((a) => a.id);
    expect(ACHIEVEMENTS.find((a) => a.id === 'the_end')!.check(t)).toBe(true);
  });

  it('宇宙の用語は、アポカリプスのあとと EDEN に着いたあとに載る', async () => {
    const { syncGlossary } = await import('./glossary');
    const s = newSave();
    syncGlossary(s);
    expect(s.glossary).not.toContain('planet');
    s.sing.apocalypse = true;
    syncGlossary(s);
    expect(s.glossary).toContain('planet');
    expect(s.glossary).not.toContain('calamity');
    travelTo(s, 'eden');
    syncGlossary(s);
    expect(s.glossary).toContain('calamity');
  });
});

describe('地球の外の圧縮（2026-12-17）', () => {
  it('増殖数は1を下回ると0、衝突ごとの威力上昇は ×10。地球では今のまま', async () => {
    const { cosmic } = await import('./cosmic');
    const { compressHitGain, shrinkBalls } = await import('./upgrades');
    cosmic.offEarth = false;
    expect(shrinkBalls(9, 1, true)).toBe(1);
    expect(compressHitGain()).toBe(300);
    cosmic.offEarth = true;
    expect(shrinkBalls(9, 1, true)).toBe(0);
    expect(shrinkBalls(10, 1, true)).toBe(1);
    expect(shrinkBalls(11, 1, true)).toBe(2);
    expect(shrinkBalls(99, 2, true)).toBe(0);
    // 初期ボール数は最低1個のまま
    expect(shrinkBalls(9, 1)).toBe(1);
    expect(compressHitGain()).toBe(10);
    cosmic.offEarth = false;
  });
});
