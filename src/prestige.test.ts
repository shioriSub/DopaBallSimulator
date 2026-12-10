import { afterEach, describe, expect, it } from 'vitest';
import { Decimal } from './big';
import { ACHIEVEMENTS, checkAchievements, rowDone } from './achievements';
import { addItem, currentStats, equip, newItem } from './inventory';
import { formula } from './upgrades';
import { pfx } from './pfx';
import {
  abortPMission, buyNode, canPrestige, checkPMissionClear, clampAutoDepth, doPrestige, keyGain, nodeCost, nodeOpen,
  pmUnlocked, shouldAutoPrestige, startPMission, syncPrestige,
} from './prestige';
import { makeRng } from './rng';
import { loadSave, newSave, type SaveData } from './save';
import { SIM_HZ } from './config';
import { StageSim } from './sim';
import { layerHp } from './stage';
import { costAt, emptyLevels, quote, UPGRADE_BY_ID } from './upgrades';

let current: SaveData | null = null;
const fresh = () => {
  current = newSave();
  syncPrestige(current);
  return current;
};
afterEach(() => {
  // pfx などの共有の状態を元に戻す
  syncPrestige(newSave());
  current = null;
});

describe('キーとプレステージ', () => {
  it('深度101に到達するとプレステージでき、キーは 10 × 1.05^(深度 − 101)', () => {
    const s = fresh();
    s.maxDepth = 100;
    expect(canPrestige(s)).toBe(false);
    expect(keyGain(s)).toBe(0);
    s.maxDepth = 101;
    expect(keyGain(s)).toBe(10);
    s.maxDepth = 150;
    expect(keyGain(s)).toBe(109);
  });
  it('深度501からはソフトキャップ: 深度500を超えた分の伸びが 0.1 乗', () => {
    const s = fresh();
    s.maxDepth = 500;
    const at500 = keyGain(s);
    expect(at500).toBe(Math.floor(10 * 1.05 ** 399));
    s.maxDepth = 600;
    // 100深度で ×1.05^100（約131倍）ではなく ×1.05^10（約1.63倍）
    expect(keyGain(s)).toBe(Math.floor(10 * 1.05 ** 409));
    expect(keyGain(s) / at500).toBeLessThan(1.7);
  });
  it('セーブデータを読むと、プレステージスキルを1回だけリセットする（キーは残す）', () => {
    const store = new Map<string, string>();
    const g = globalThis as { localStorage?: unknown };
    const prev = g.localStorage;
    g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
    try {
      const old = newSave() as Partial<SaveData>;
      delete old.skillReset;
      old.prestige!.nodes = { n11: 1, n41: 5 };
      old.prestige!.keys = 1234;
      store.set('dopaball.save.v2', JSON.stringify(old));
      const a = loadSave();
      expect(a.prestige.nodes).toEqual({});
      expect(a.prestige.keys).toBe(1234);
      a.prestige.nodes = { n11: 1 };
      store.set('dopaball.save.v2', JSON.stringify(a));
      expect(loadSave().prestige.nodes).toEqual({ n11: 1 });
    } finally {
      g.localStorage = prev;
    }
  });
  it('プレステージでリセットされるもの・残るもの', () => {
    const s = fresh();
    s.maxDepth = 120;
    s.depth = 118;
    s.data = new Decimal(1e15);
    s.levels = { ...emptyLevels(), power: 200 };
    s.addons.unlocked = true;
    s.addons.fragments = 500;
    const item = newItem(s.addons, 'boost', 3, makeRng(1));
    addItem(s.addons, item);
    s.missions.cleared.packet = 3;
    s.achievements.push('first_contact');
    s.stats.totalData = new Decimal(1e17);
    const gain = doPrestige(s)?.keys;
    expect(gain).toBe(25);
    expect(s.prestige).toMatchObject({ keys: 25, keysTotal: 25, count: 1, bestDepth: 120 });
    expect(s).toMatchObject({ depth: 1, maxDepth: 1 });
    expect(s.data.toNumber()).toBe(0);
    expect(s.levels.power).toBe(0);
    expect(s.addons.items.length).toBe(0);
    expect(s.addons.fragments).toBe(0);
    expect(s.missions.cleared.packet).toBe(0);
    expect(s.achievements).toContain('first_contact');
    expect(s.stats.totalData.toNumber()).toBe(1e17);
    expect(s.addons.unlocked).toBe(true);
  });
});

describe('4×4 の強化', () => {
  it('左上から始まり、買ったマスの上下左右が買えるようになる', () => {
    const s = fresh();
    s.prestige.keys = 100;
    expect(nodeOpen(s, 'n11')).toBe(true);
    expect(nodeOpen(s, 'n12')).toBe(false);
    expect(buyNode(s, 'n12')).not.toBeNull();
    expect(buyNode(s, 'n11')).toBeNull();
    expect(nodeOpen(s, 'n12')).toBe(true);
    expect(nodeOpen(s, 'n21')).toBe(true);
    expect(nodeOpen(s, 'n22')).toBe(false);
    expect(s.prestige.keys).toBe(99);
    // 2度は買えない
    expect(buyNode(s, 'n11')).not.toBeNull();
  });
  it('コストは左上からの距離で上がる', () => {
    const s = fresh();
    expect(['n11', 'n12', 'n22', 'n33', 'n44'].map((id) => nodeCost(s, id as never))).toEqual([1, 5, 15, 100, 600]);
  });
  it('4行目は CHECKSUM をクリアするまで1回だけ。クリア後はレベルごとにコストが ×2', () => {
    const s = fresh();
    s.prestige.keys = 10000;
    s.prestige.nodes = { n11: 1, n21: 1, n31: 1 };
    expect(buyNode(s, 'n41')).toBeNull();
    expect(buyNode(s, 'n41')).not.toBeNull();
    s.prestige.cleared.push('clean');
    expect(nodeCost(s, 'n41')).toBe(80);
    expect(buyNode(s, 'n41')).toBeNull();
    expect(s.prestige.nodes.n41).toBe(2);
  });
  it('効果: プレステージ1回ごとに威力・データ +100%、値段半分、初期ボール ×3', () => {
    const s = fresh();
    s.prestige.count = 3;
    s.levels = { ...emptyLevels(), startBalls: 4 };
    const before = currentStats(s);
    s.prestige.nodes = { n11: 1, n12: 1, n13: 1, n14: 1, n21: 1 };
    syncPrestige(s);
    const after = currentStats(s);
    expect(after.finalPowerMult).toBeCloseTo(4);
    expect(after.dataMult / before.dataMult).toBeCloseTo(4);
    expect(after.startBalls).toBe(before.startBalls * 3);
    expect(costAt(UPGRADE_BY_ID.power, 10)).toBeCloseTo(8 * 1.12 ** 10 * 0.1);
  });
  it('多重攻撃: 1レベルごとに増殖数 +50%（足し合わせ）', () => {
    const s = fresh();
    s.levels.split = 9;
    const base = currentStats(s).split;
    s.prestige.nodes = { n42: 3 };
    expect(currentStats(s).split).toBe(Math.round(base * 2.5));
  });
  it('熟練・経験の蓄積・資産運用は進むほど強くなる', () => {
    const s = fresh();
    s.prestige.nodes = { n23: 1, n31: 1, n32: 1 };
    s.levels = { ...emptyLevels(), power: 150, dataGain: 50 };
    s.prestige.runLayers = 1234;
    s.data = new Decimal(1e15);
    const st = currentStats(s);
    expect(st.finalPowerMult).toBeCloseTo(1 + 200 / 100);
    // 12 × 10% = +120%
    s.prestige.nodes = { n23: 1 };
    const base = currentStats(s).dataMult;
    s.data = new Decimal(1e6);
    expect(base / currentStats(s).dataMult).toBeCloseTo((1 + 3) / (1 + 1.2));
  });
  it('置き土産で装備中のアドオンが残る', () => {
    const s = fresh();
    s.maxDepth = 101;
    s.addons.unlocked = true;
    const a = newItem(s.addons, 'boost', 3, makeRng(1));
    const b = newItem(s.addons, 'miner', 0, makeRng(2));
    addItem(s.addons, a);
    addItem(s.addons, b);
    equip(s.addons, a.uid, 0);
    s.prestige.nodes = { n11: 1, n12: 1 };
    doPrestige(s);
    expect(s.addons.items.map((i) => i.uid)).toEqual([a.uid]);
    expect(s.addons.equipped[0]).toBe(a.uid);
  });
});

describe('プレステージミッション', () => {
  const unlock = (s: SaveData) => {
    s.achievements.push(...ACHIEVEMENTS.filter((a) => a.row === 8).map((a) => a.id));
  };
  it('実績9行目で解放。開始するとリセットされ、深度100をクリアすると報酬', () => {
    const s = fresh();
    expect(pmUnlocked(s)).toBe(false);
    unlock(s);
    s.maxDepth = 130;
    s.data = new Decimal(1e12);
    expect(startPMission(s, 'manual')).not.toBeNull();
    expect(s).toMatchObject({ maxDepth: 1 });
    expect(s.data.toNumber()).toBe(0);
    expect(s.prestige.keys).toBe(0);
    expect(pfx.dataMult).toBe(0.001);
    // ミッション中はプレステージもほかのプレステージミッションもできない
    expect(startPMission(s, 'thin')).toBeNull();
    s.maxDepth = 101;
    expect(canPrestige(s)).toBe(false);
    expect(checkPMissionClear(s)?.id).toBe('manual');
    expect(s.prestige.cleared).toEqual(['manual']);
    expect(pfx.dataMult).toBe(1);
    expect(canPrestige(s)).toBe(true);
  });
  it('中断すると弱体化だけ解ける', () => {
    const s = fresh();
    unlock(s);
    startPMission(s, 'narrow');
    expect(pfx.ballCap).toBe(50);
    abortPMission(s);
    expect(pfx.ballCap).toBe(Infinity);
    expect(s.prestige.cleared).toEqual([]);
  });
  /** main.ts と同じように、今の pfx から通常のステージを作る */
  const stage = (s: SaveData, depth: number) => new StageSim(depth, currentStats(s), 500, 1, null,
    { gimmick: pfx.stageGimmick, hpDepthAdd: pfx.hpDepthAdd });

  it('弱体化: THIN CLIENT はスロット2つ、DATA LEAK はデータ 1/1000、FIRMWARE LOCK は威力とデータ量の強化が止まる', () => {
    const s = fresh();
    unlock(s);
    s.addons.unlocked = true;
    startPMission(s, 'thin');
    const items = (['boost', 'miner', 'stealth'] as const).map((id, k) => newItem(s.addons, id, 0, makeRng(k), 1));
    items.forEach((i) => addItem(s.addons, i));
    s.addons.equipped = [items[0].uid, items[1].uid, items[2].uid];
    expect(currentStats(s).traceMult).toBe(1);
    abortPMission(s);

    const before = currentStats(s);
    startPMission(s, 'manual');
    expect(currentStats(s).dataMult / before.dataMult).toBeCloseTo(0.001);
    // Typosquatting の決まった量は減らない
    const typo = newItem(s.addons, 'typosquatting', 0, makeRng(1), 1);
    addItem(s.addons, typo);
    s.addons.equipped = [typo.uid, null, null];
    expect(currentStats(s).hitDataFlat).toBeCloseTo(250);
    abortPMission(s);

    startPMission(s, 'scrap');
    const lv = emptyLevels();
    expect(quote(UPGRADE_BY_ID.power, 0, 1e30, 1).count).toBe(0);
    expect(quote(UPGRADE_BY_ID.dataGain, 0, 1e30, 'max').count).toBe(0);
    expect(quote(UPGRADE_BY_ID.speed, lv.speed, 1e30, 1).count).toBe(1);
    abortPMission(s);
    expect(quote(UPGRADE_BY_ID.power, 0, 1e30, 1).count).toBe(1);
  });
  it('弱体化: DEJA VU は通常のステージに通常ミッションのギミック（通常ミッションのステージには、かからない）', () => {
    const s = fresh();
    unlock(s);
    startPMission(s, 'amnesia');
    s.levels = { ...emptyLevels(), startBalls: 20, hitGain: 50 };
    const sim = stage(s, 30);
    expect(sim.hitGain.toNumber()).toBe(0.1);
    const balls = sim.balls.length;
    sim.layers[0].hp = sim.layers[0].max.mul(0.5);
    for (let i = 0; i < SIM_HZ; i++) sim.step(1 / SIM_HZ);
    expect(balls - sim.balls.length).toBeGreaterThanOrEqual(8);
    // ミッションのステージでは、プレステージミッションのギミックは無視する
    const ms = new StageSim(30, currentStats(s), 500, 1, { hpDepth: 30, layers: 10, gimmick: {} }, { gimmick: pfx.stageGimmick });
    expect(ms.hitGain).not.toBe(0.1);
  });
  it('弱体化: CHECKSUM は強化の合計レベルが7の倍数でないとボール威力が0.1乗', () => {
    const s = fresh();
    unlock(s);
    startPMission(s, 'clean');
    // 画面の Lv. の合計で数える。最初は Lv.1 が7つで合計7なので、そのまま
    expect(currentStats(s).powerExp).toBe(1);
    s.levels = { ...emptyLevels(), power: 5, speed: 1 };
    expect(currentStats(s).powerExp).toBeCloseTo(0.1);
    s.levels = { ...emptyLevels(), power: 5, speed: 2 };
    expect(currentStats(s).powerExp).toBe(1);
    s.levels = { ...emptyLevels(), power: 13, speed: 1 };
    expect(currentStats(s).powerExp).toBe(1);
    s.levels.power = 14;
    expect(currentStats(s).powerExp).toBeCloseTo(0.1);
    abortPMission(s);
    expect(currentStats(s).powerExp).toBe(1);
  });
  it('弱体化: ZERO TRUST は耐久値が50深度分深い', () => {
    const s = fresh();
    unlock(s);

    startPMission(s, 'zerotrust');
    const z = stage(s, 40);
    expect(z.layers[0].max).toEqual(layerHp(90, 0));
    // データの基準は元の深度のまま
    expect(z.hpDepth).toBe(40);
    abortPMission(s);
    expect(stage(s, 40).layers[0].max).toEqual(layerHp(40, 0));
  });
  it('報酬: RARE 以下・EPIC 以上のアドオンが残る', () => {
    const s = fresh();
    s.prestige.cleared = ['thin'];
    s.maxDepth = 101;
    s.addons.unlocked = true;
    const low = newItem(s.addons, 'boost', 1, makeRng(1));
    const high = newItem(s.addons, 'boost', 2, makeRng(2));
    addItem(s.addons, low);
    addItem(s.addons, high);
    s.missions.cleared.rate = 4;
    doPrestige(s);
    expect(s.addons.items.map((i) => i.uid)).toEqual([low.uid]);
    expect(s.missions.cleared.rate).toBe(0);
  });
  it('報酬（DEJA VU）: プレステージすると、クリアしていた通常ミッションをもう一度クリアしたことになり、ZERO-DAY ももらえる', () => {
    const s = fresh();
    s.prestige.cleared = ['amnesia'];
    s.maxDepth = 101;
    s.addons.unlocked = true;
    s.missions.cleared = { ...s.missions.cleared, packet: 5, repair: 3 };
    const result = doPrestige(s)!;
    expect(result.replayedLevels).toBe(8);
    expect(result.zeroDays.map((i) => [i.id, i.rarity])).toEqual([['forkbomb', 4]]);
    expect(s.missions.cleared).toMatchObject({ packet: 5, repair: 3, rate: 0 });
    expect(s.addons.items.some((i) => i.id === 'forkbomb' && i.rarity === 4)).toBe(true);
    expect(s.addons.discovered).toContain('forkbomb');
    // 報酬の式も効いている（PACKET LOSS レベル3）
    expect(formula.splitStep).toBe(2);

    // 同じ ZERO-DAY を持っていれば（EPIC 以上が残る報酬で残ったもの）、2つ目はもらえない
    s.prestige.cleared.push('scrap');
    s.maxDepth = 101;
    const again = doPrestige(s)!;
    expect(again.replayedLevels).toBe(8);
    expect(again.zeroDays).toEqual([]);
    expect(s.addons.items.filter((i) => i.id === 'forkbomb' && i.rarity === 4).length).toBe(1);
  });
  it('報酬（ZERO TRUST）: プレステージの自動化。決めた深度に着いたらプレステージする', () => {
    const s = fresh();
    s.maxDepth = 120;
    s.prestige.autoPrestige = true;
    s.prestige.autoPrestigeDepth = 110;
    expect(shouldAutoPrestige(s)).toBe(false);
    s.prestige.cleared = ['zerotrust'];
    expect(shouldAutoPrestige(s)).toBe(true);
    s.maxDepth = 109;
    expect(shouldAutoPrestige(s)).toBe(false);
    s.maxDepth = 110;
    s.missions.active = { id: 'packet', diff: 1 };
    expect(shouldAutoPrestige(s)).toBe(false);
    s.missions.active = null;
    s.prestige.autoPrestige = false;
    expect(shouldAutoPrestige(s)).toBe(false);
    // 深度はプレステージできる深度より下げられない
    expect(clampAutoDepth(95)).toBe(101);
    expect(clampAutoDepth(131)).toBe(131);
  });
  it('圧縮: 初期ボール数と増殖数が10分の1、威力 ×30、衝突ごとの威力上昇 ×300', () => {
    const s = fresh();
    s.levels = { ...emptyLevels(), startBalls: 39, split: 20, hitGain: 10 };
    const before = currentStats(s);
    s.prestige.cleared = ['narrow'];
    s.prestige.compress = true;
    const after = currentStats(s);
    expect(after.startBalls).toBe(4);
    expect(after.split).toBe(3);
    expect(after.finalPowerMult).toBe(30);
    expect(after.hitGain.div(before.hitGain).toNumber()).toBeCloseTo(300);
  });
});

describe('実績9行目', () => {
  it('プレステージ2回でそろう', () => {
    const s = fresh();
    s.prestige = { ...s.prestige, count: 2, keysTotal: 25, nodes: { n11: 1, n12: 1, n21: 1, n22: 1 } };
    s.maxDepth = 110;
    checkAchievements(s);
    expect(rowDone(s, 8)).toBe(true);
    expect(pmUnlocked(s)).toBe(true);
    // 1つずつの報酬で、もらえるキー +5%
    expect(keyGain(s)).toBe(Math.floor(10 * 1.05 ** 9 * 1.25));
  });
});
