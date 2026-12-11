import { describe, expect, it } from 'vitest';
import { DICT } from './i18n/index';
import { DEFAULT_THEME, getTheme, isThemeAvailable, isThemeId, THEMES } from './themes';
import { newSave } from './save';

// テーマを読んでよいのは、描画・音・画面・つなぎ役だけ（save.ts は型だけ）
const SOURCES = import.meta.glob<string>(['./*.ts', '!./*.test.ts'], { query: '?raw', import: 'default', eager: true });
const ALLOWED = new Set(['./render.ts', './audio.ts', './ui.ts', './main.ts']);

describe('テーマパック', () => {
  it('id が重ならず、名前と説明の訳がある', () => {
    const ids = THEMES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of THEMES) {
      expect(DICT[t.name()], `${t.id} の名前`).toBeDefined();
      expect(DICT[t.desc()], `${t.id} の説明`).toBeDefined();
    }
  });

  it('見た目と音の項目がそろっている', () => {
    for (const t of THEMES) {
      const v = t.visual;
      for (const f of [v.accent, v.grid, v.ball, v.ballTint, v.particle, v.ring, v.shards, v.shardTint]) expect(typeof f).toBe('function');
      for (const l of Object.values(v.labels)) expect(l.trim()).not.toBe('');
      const s = t.sound;
      for (const f of [s.hit, s.breakLayer, s.impact, s.fail, s.rushNote, s.backdoor]) expect(typeof f).toBe('function');
    }
  });

  it('スタンダードの演出の量はすべて 1（テーマを入れる前と同じ見た目）', () => {
    const v = getTheme('standard').visual;
    expect(v.fx).toEqual({
      hitCount: 1, burst: 1, speed: 1, gravity: 1, particleSize: 1, shake: 1, flash: 1, ring: 1, shardCount: 1, shardGlint: 1,
      light: 0xffffff, hitLightRatio: 0, particleAspect: 1, particleAlign: false,
    });
    expect(v.trail).toBeUndefined();
  });

  it('新しいセーブはスタンダード、知らない id はスタンダードに戻す', () => {
    expect(newSave().settings.theme).toBe(DEFAULT_THEME);
    expect(isThemeId('nope')).toBe(false);
    expect(getTheme('nope').id).toBe(DEFAULT_THEME);
  });

  it('ウォーターは封印中（プログラムは残すが選べない）。ほかのテーマは選べる', () => {
    expect(isThemeId('water')).toBe(true);
    expect(isThemeAvailable('water')).toBe(false);
    for (const t of THEMES) if (t.id !== 'water') expect(isThemeAvailable(t.id)).toBe(true);
    expect(isThemeAvailable(DEFAULT_THEME)).toBe(true);
  });

  it('計算のファイルはテーマを読まない（生産力や進み方に影響しない）', () => {
    const bad = Object.entries(SOURCES)
      .filter(([f]) => !ALLOWED.has(f))
      .filter(([, src]) => /^import(?! type)[^;]*from '\.\/themes/m.test(src))
      .map(([f]) => f);
    expect(bad).toEqual([]);
  });
});
