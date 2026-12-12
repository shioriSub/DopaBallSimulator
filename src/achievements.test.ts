import { describe, expect, it } from 'vitest';
import { Decimal } from './big';
import { ACHIEVEMENTS, checkAchievements } from './achievements';
import { ADDON_BY_ID, ADDONS, compareItems, itemLines, itemMods, PLUS_VALUES, type AddonItem } from './addons';
import { emptyMods } from './mods';
import { ACHIEVEMENT_KINDS } from './toast';
import { heldDataHitGain } from './upgrades';
import { MISSIONS, DIFFICULTIES } from './missions';
import { NODE_BY_ID, resetRun } from './prestige';
import { patchesFor, PROMPTS } from './singularity';
import { loadSave, newSave } from './save';
import { SIM_HZ } from './config';
import { formatBytes, formatNum } from './format';
import { StageSim } from './sim';
import { clearBonus, layerHp } from './stage';
import { buildStats, costAt, emptyLevels, UPGRADE_BY_ID } from './upgrades';

const byId = (id: string) => ACHIEVEMENTS.find((a) => a.id === id)!;

describe('実績の条件（2026-12-07 変更分）', () => {
  it('ARSENAL は30種類', () => {
    expect(ADDONS.length).toBe(30);
    expect(byId('arsenal').desc).toBe('30種類のアドオンを図鑑に登録する');
  });


  it('NEW FRONTIER は深度ではなく図鑑12種類で達成する', () => {
    const s = newSave();
    s.maxDepth = 200;
    expect(checkAchievements(s).map((a) => a.id)).not.toContain('new_frontier');
    s.addons.discovered = ADDONS.slice(0, 11).map((a) => a.id);
    expect(byId('new_frontier').check(s)).toBe(false);
    expect(byId('new_frontier').progress!(s)).toEqual([11, 12]);
    s.addons.discovered = ADDONS.slice(0, 12).map((a) => a.id);
    expect(byId('new_frontier').check(s)).toBe(true);
  });

  it('DEEP WEB は深度ではなくフラグメント100所持で達成する', () => {
    const s = newSave();
    s.maxDepth = 200;
    expect(checkAchievements(s).map((a) => a.id)).not.toContain('deep_web');
    s.addons.fragments = 99.9;
    expect(byId('deep_web').check(s)).toBe(false);
    expect(byId('deep_web').progress!(s)).toEqual([99, 100]);
    s.addons.fragments = 100;
    expect(byId('deep_web').check(s)).toBe(true);
  });
});

describe('実績の条件（2026-12-09 変更分）', () => {
  const sm = () => {
    const s = newSave();
    s.sing.best = { entropy: 0, quarantine: 0, deadlock: 0, honeypot: 0 };
    return s;
  };

  it('13行目: 3つは深度25、SKILL SCRIPT は合計100', () => {
    const s = sm();
    s.sing.best.entropy = 24;
    expect(byId('salvage_mode').check(s)).toBe(false);
    s.sing.best.entropy = 25;
    expect(byId('salvage_mode').check(s)).toBe(true);
    expect(byId('safe_harbor').desc).toBe('シンギュラリティミッション QUARANTINE で深度25に到達する');
    expect(byId('backlog').desc).toBe('シンギュラリティミッション STARVATION で深度25に到達する');
    s.sing.best = { entropy: 25, quarantine: 25, deadlock: 25, honeypot: 24 };
    expect(byId('skill_script').check(s)).toBe(false);
    s.sing.best.honeypot = 25;
    expect(byId('skill_script').check(s)).toBe(true);
  });

  it('SUPERINTELLIGENCE（2026-12-10）: すべてのシンギュラリティミッションで深度160', () => {
    const s = sm();
    s.sing.best = { entropy: 300, quarantine: 160, deadlock: 160, honeypot: 159 };
    expect(byId('superintelligence').check(s)).toBe(false);
    expect(byId('superintelligence').progress!(s)).toEqual([3, 4]);
    s.sing.best.honeypot = 160;
    expect(byId('superintelligence').check(s)).toBe(true);
  });

  it('16行目（2026-12-10）: 深度1000・ENTROPY 中の威力 1e35・過剰複製5M（2026-12-12 に10Mから）・ZERO-DAY + を5つ装備', () => {
    const s = sm();
    s.maxDepth = 1000;
    expect(byId('absolute_zero').check(s)).toBe(false);
    s.maxDepth = 1001;
    expect(byId('absolute_zero').check(s)).toBe(true);

    expect(byId('solitude').desc).toBe('シンギュラリティミッション ENTROPY 中に、ボールの威力を 1e35 にする');
    s.stats.entropyPowerLog = 34.9;
    expect(byId('solitude').check(s)).toBe(false);
    s.stats.entropyPowerLog = 35;
    expect(byId('solitude').check(s)).toBe(true);

    expect(byId('gridlock').desc).toBe('1つのステージで過剰複製を5M個出す');
    s.stats.maxOverflow = 5e6 - 1;
    expect(byId('gridlock').check(s)).toBe(false);
    s.stats.maxOverflow = 5e6;
    expect(byId('gridlock').check(s)).toBe(true);

    const mk = (uid: number, rarity: number, plus: boolean) => ({ uid, id: 'brute', rarity, main: 1, extras: [], plus } as unknown as AddonItem);
    s.addons.items = [mk(1, 4, true), mk(2, 4, true), mk(3, 4, true), mk(4, 4, true), mk(5, 4, false), mk(6, 4, true)];
    s.addons.equipped = [1, 2, 3, 4, 5];
    expect(byId('maelstrom').check(s)).toBe(false);
    expect(byId('maelstrom').progress!(s)).toEqual([4, 5]);
    s.addons.equipped = [1, 2, 3, 4, 6];
    expect(byId('maelstrom').check(s)).toBe(true);
  });

  it('ZERO-DAY EXPLOIT の報酬: アップデートに必要なパッチの数が半分（端数は切り上げ）', () => {
    const s = sm();
    const before = patchesFor(s, 'daemon');
    s.achievements.push('maelstrom');
    expect(patchesFor(s, 'daemon')).toBe(Math.ceil(before / 2));
  });

  it('LOADOUT は「自力で」', () => {
    expect(byId('loadout').desc).toBe('シンギュラリティミッション中に、通常ミッションを自力で10個クリアする');
  });

  it('MASTER KEY: 1回のプレステージでキーを100T個', () => {
    const s = sm();
    expect(byId('recursion').name).toBe('MASTER KEY');
    s.stats.bestKeyGain = 1e14 - 1;
    expect(byId('recursion').check(s)).toBe(false);
    s.stats.bestKeyGain = 1e14;
    expect(byId('recursion').check(s)).toBe(true);
  });

  it('CONTAINMENT BREACH: QUARANTINE 中の過剰複製2K', () => {
    const s = sm();
    expect(byId('cicd').name).toBe('CONTAINMENT BREACH');
    s.stats.maxOverflow = 5000;
    s.stats.quarantineOverflow = 1999;
    expect(byId('cicd').check(s)).toBe(false);
    s.stats.quarantineOverflow = 2000;
    expect(byId('cicd').check(s)).toBe(true);
  });

  it('MANUAL OVERRIDE: シンギュラリティミッション中に全レベルを自力で。周回のリセットで数え直す', () => {
    const s = sm();
    expect(MISSIONS.length * DIFFICULTIES).toBe(35);
    s.stats.smRunClears = 35;
    expect(byId('root_access').check(s)).toBe(false);
    s.sing.mission = 'entropy';
    s.stats.smRunClears = 34;
    expect(byId('root_access').check(s)).toBe(false);
    s.stats.smRunClears = 35;
    expect(byId('root_access').check(s)).toBe(true);
    resetRun(s);
    expect(s.stats.smRunClears).toBe(0);
  });

  it('TRICENTENNIAL: 深度300をクリア', () => {
    const s = sm();
    expect(byId('warp_drive').name).toBe('TRICENTENNIAL');
    expect(byId('warp_drive').desc).toBe('深度300をクリアする');
    s.maxDepth = 300;
    expect(byId('warp_drive').check(s)).toBe(false);
    s.maxDepth = 301;
    expect(byId('warp_drive').check(s)).toBe(true);
  });
});

describe('2026-12-10 の変更', () => {
  it('Daemon+ は所持データの平方根、Daemon は3乗根（2026-12-10。2026-12-12 に4乗根から）', () => {
    const plus = { uid: 1, id: 'daemon', rarity: 2, main: PLUS_VALUES.daemon[2], extras: [], plus: true } as AddonItem;
    const normal = { uid: 2, id: 'daemon', rarity: 2, main: ADDON_BY_ID.daemon.values[2], extras: [] } as AddonItem;
    expect(itemMods(plus).heldDataHitGainSqrt).toBeCloseTo(0.65);
    expect(itemMods(plus).heldDataHitGain).toBe(0);
    expect(itemMods(normal).heldDataHitGainSqrt).toBe(0);
    expect(itemMods(normal).heldDataHitGain).toBeCloseTo(0.12);
    expect(heldDataHitGain({ ...emptyMods(), ...itemMods(plus) }, 1e20).toNumber()).toBeCloseTo(0.65 * 1e10, -5);
    expect(itemLines(plus)[0]).toContain('平方根 × 0.65');
    expect(itemLines(normal)[0]).toContain('3乗根 × 0.12');
  });

  it('プレステージスキルとプロンプトの説明に今の倍率が付く', () => {
    const s = newSave();
    s.prestige.count = 3;
    s.prestige.runLayers = 250;
    s.data = new Decimal(12345);
    s.sing.count = 2;
    s.stats.totalData = new Decimal(1e30);
    const now = (id: string) => NODE_BY_ID[id as keyof typeof NODE_BY_ID].now!(s);
    expect(now('n11')).toBe('今 ×4');
    expect(now('n13')).toBe('今 ×4');
    expect(now('n23')).toBe('今 +80%');
    expect(now('n32')).toBe('今 ×1.2');
    expect(now('n31')).toMatch(/^今 ×/);
    const pnow = (id: string) => PROMPTS.find((p) => p.id === id)!.now!(s);
    expect(pnow('parallelize')).toBe('今 ×4');
    expect(pnow('selfimprove')).toBe('今 ×27');
  });

  it('実績以外の通知をオフにすると、実績の通知だけ出る', () => {
    const shown: string[] = [];
    const s = newSave();
    s.settings.otherToasts = false;
    const allow = (kind: string) => s.settings.otherToasts || ACHIEVEMENT_KINDS.has(kind);
    for (const k of ['ACHIEVEMENT UNLOCKED', 'ROW COMPLETE', 'ADD-ON DROP', 'AUTO COMPILE', 'MISSION CLEAR']) if (allow(k)) shown.push(k);
    expect(shown).toEqual(['ACHIEVEMENT UNLOCKED', 'ROW COMPLETE']);
  });
});

describe('∞ の先（break_infinity）', () => {
  it('深度1170より深くても、耐久値・データ・強化の価格が ∞ にならない', () => {
    // 深度1170では一番下の層が約 1e310（number だと ∞ になっていた）
    expect(layerHp(1170, 21).gt(1e308)).toBe(true);
    for (const d of [1200, 1500, 3000]) {
      expect(Number.isFinite(layerHp(d, 0).log10())).toBe(true);
      expect(layerHp(d, 0).gt(1e308)).toBe(true);
      expect(Number.isFinite(clearBonus(d).log10())).toBe(true);
    }
    expect(layerHp(1501, 0).gt(layerHp(1500, 0))).toBe(true);
    expect(costAt(UPGRADE_BY_ID.power, 10000).gt(1e308)).toBe(true);
    expect(formatBytes(new Decimal('1.234e1234'))).toBe('1.23e1234 B');
    expect(formatNum(new Decimal('9.999e500'))).toBe('1.00e501');
  });

  it('number で表せる間は、耐久値と価格の値は前と同じ', () => {
    expect(layerHp(1, 0).toNumber()).toBe(18);
    expect(layerHp(2, 3).toNumber()).toBe(Math.ceil(18 * 1.25 * Math.exp(0.0035) * (1 + 0.85 * 3)));
    expect(costAt(UPGRADE_BY_ID.power, 10).toNumber()).toBe(8 * 1.12 ** 10);
  });

  it('深度1200でもステージの計算が進み、層が壊れてデータが入る', () => {
    const st = buildStats({ ...emptyLevels(), power: 50 }, emptyMods(), 1200, 0, 0, { power: 1e300, data: 1, hitGain: 1, startBalls: 1, compress: 0, balls: 1, hitGainBase: 1, critMult: 1, trace: 1, startBallsAdd: 0, split: 1 });
    // 威力が 1e308 を超えるように、指数を上げる
    st.powerExp = 2.5;
    const sim = new StageSim(1200, st, 500, 1);
    let data = new Decimal(0);
    for (let i = 0; i < SIM_HZ * 30 && sim.state === 'running'; i++) data = data.add(sim.step(1 / SIM_HZ).data);
    expect(sim.hitPower.gt(1e308)).toBe(true);
    expect(sim.cur).toBeGreaterThan(0);
    expect(sim.layers[0].max.gt(1e308)).toBe(true);
    expect(data.gt(0)).toBe(true);
    expect(Number.isFinite(data.log10())).toBe(true);
  });

  it('セーブには大きな数が文字列で入り、読み込むと元に戻る。前の版で ∞（null）になっていた値は 1.8e308 として読む', () => {
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
    const s = newSave();
    s.data = new Decimal('3.5e1200');
    const json = JSON.parse(JSON.stringify(s));
    expect(json.data).toBe('3.5e+1200');
    localStorage.setItem('dopaball.save.v2', JSON.stringify({ ...json, stats: { ...json.stats, totalData: null } }));
    const loaded = loadSave();
    expect(loaded.data.log10()).toBeCloseTo(1200.544, 2);
    expect(loaded.stats.totalData.toNumber()).toBe(Number.MAX_VALUE);
    localStorage.removeItem('dopaball.save.v2');
  });

  it('暗転ストーリーを入れる前のセーブ: もう実行したプレステージ・シンギュラリティの話は流さない', () => {
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
    const old = (prestiges: number, sings: number) => {
      const json = JSON.parse(JSON.stringify(newSave()));
      delete json.story;
      delete json.tabGlow;
      json.prestige.count = prestiges;
      json.sing.count = sings;
      localStorage.setItem('dopaball.save.v2', JSON.stringify(json));
      return loadSave();
    };
    expect(old(0, 0).story).toEqual({ prestige: false, singularity: false });
    expect(old(3, 0).story).toEqual({ prestige: true, singularity: false });
    // シンギュラリティでプレステージの回数は 0 に戻る
    expect(old(0, 1).story).toEqual({ prestige: true, singularity: true });
    expect(old(0, 0).tabGlow).toEqual([]);
    localStorage.removeItem('dopaball.save.v2');
  });
});

describe('アドオンの整列', () => {
  it('+ のついたものがレア度より先に上にくる', () => {
    const mk = (uid: number, rarity: number, plus: boolean) => ({ uid, id: 'brute', rarity, plus } as unknown as AddonItem);
    const items = [mk(1, 4, false), mk(2, 0, true), mk(3, 2, false), mk(4, 3, true)];
    expect(items.sort(compareItems).map((i) => i.uid)).toEqual([4, 2, 1, 3]);
  });
});
