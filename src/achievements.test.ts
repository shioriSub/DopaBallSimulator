import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, checkAchievements } from './achievements';
import { ADDON_BY_ID, ADDONS, compareItems, itemMods, PLUS_VALUES, type AddonItem } from './addons';
import { emptyMods } from './mods';
import { ACHIEVEMENT_KINDS } from './toast';
import { heldDataHitGain } from './upgrades';
import { MISSIONS, DIFFICULTIES } from './missions';
import { resetRun } from './prestige';
import { newSave } from './save';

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
    expect(byId('safe_harbor').desc).toBe('QUARANTINE で深度25に到達する');
    expect(byId('backlog').desc).toBe('STARVATION で深度25に到達する');
    s.sing.best = { entropy: 25, quarantine: 25, deadlock: 25, honeypot: 24 };
    expect(byId('skill_script').check(s)).toBe(false);
    s.sing.best.honeypot = 25;
    expect(byId('skill_script').check(s)).toBe(true);
  });

  it('16行目（THE END 以外）は深度300', () => {
    for (const id of ['absolute_zero', 'solitude', 'gridlock', 'maelstrom']) expect(byId(id).desc).toMatch(/で深度300に到達する$/);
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

  it('QUINCENTENNIAL: 深度500をクリア', () => {
    const s = sm();
    expect(byId('warp_drive').name).toBe('QUINCENTENNIAL');
    s.maxDepth = 500;
    expect(byId('warp_drive').check(s)).toBe(false);
    s.maxDepth = 501;
    expect(byId('warp_drive').check(s)).toBe(true);
  });
});

describe('2026-12-10 の変更', () => {
  it('Daemon+: 所持データに比例する分が衝突ごとの威力上昇に足される（Daemon には付かない）', () => {
    const plus = { uid: 1, id: 'daemon', rarity: 2, main: PLUS_VALUES.daemon[2], extras: [], plus: true } as AddonItem;
    const normal = { uid: 2, id: 'daemon', rarity: 2, main: ADDON_BY_ID.daemon.values[2], extras: [] } as AddonItem;
    expect(itemMods(plus).heldDataHitGainLin).toBeCloseTo(5e-5);
    expect(itemMods(normal).heldDataHitGainLin ?? 0).toBe(0);
    // 深度700の例: 所持データ 2e141 なら 1e137（4乗根の分は約 1.4e35 で誤差）
    const gain = heldDataHitGain({ ...emptyMods(), ...itemMods(plus) }, 2e141);
    expect(gain / 1e137).toBeCloseTo(1, 1);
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

describe('アドオンの整列', () => {
  it('+ のついたものがレア度より先に上にくる', () => {
    const mk = (uid: number, rarity: number, plus: boolean) => ({ uid, id: 'brute', rarity, plus } as unknown as AddonItem);
    const items = [mk(1, 4, false), mk(2, 0, true), mk(3, 2, false), mk(4, 3, true)];
    expect(items.sort(compareItems).map((i) => i.uid)).toEqual([4, 2, 1, 3]);
  });
});
