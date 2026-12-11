import { describe, expect, it } from 'vitest';
import { DICT, DICT_PARTS } from './i18n/index';
import { getLang, lookup, setLangForTest, tr } from './i18n';
import html from '../index.html?raw';

// ソースと index.html を文字列として読む
const SOURCES = import.meta.glob<string>(['./*.ts', './themes/*.ts', '!./*.test.ts'], { query: '?raw', import: 'default', eager: true });

/** ソースの tr('…') に書いた日本語の文をすべて集める */
function usedKeys(): Map<string, string> {
  const keys = new Map<string, string>();
  const re = /(?<![\w.])tr\(\s*'((?:[^'\\]|\\.)*)'/g;
  for (const [f, s] of Object.entries(SOURCES)) {
    for (const m of s.matchAll(re)) {
      const k = m[1].replace(/\\'/g, "'").replace(/\\n/g, '\n');
      if (!keys.has(k)) keys.set(k, f);
    }
  }
  for (const m of html.matchAll(/data-i18n(?:-html)?>([\s\S]*?)<\//g)) keys.set(m[1].trim(), 'index.html');
  for (const m of html.matchAll(/(?:title|aria-label)="([^"]*)"/g)) keys.set(m[1], 'index.html');
  return keys;
}

const placeholders = (s: string) => [...new Set(s.match(/\{\d+\}/g) ?? [])].sort().join(',');

describe('多言語対応', () => {
  it('テストでは日本語', () => {
    expect(getLang()).toBe('ja');
    expect(tr('深度{0}', 5)).toBe('深度5');
  });

  it('画面に出す文は、すべて英語・韓国語・中国語の訳がある', () => {
    const missing = [...usedKeys()].filter(([k]) => !DICT[k]).map(([k, f]) => `${f}: ${k}`);
    expect(missing).toEqual([]);
  });

  it('訳は空でなく、{0} などの置き換えが日本語と同じ', () => {
    const bad: string[] = [];
    for (const [k, v] of Object.entries(DICT)) {
      v.forEach((s, i) => {
        if (!s.trim()) bad.push(`${k} [${i}] が空`);
        if (placeholders(s) !== placeholders(k)) bad.push(`${k} [${i}] の置き換えが違う: ${s}`);
        if ((s.match(/<b>/g) ?? []).length !== (k.match(/<b>/g) ?? []).length) bad.push(`${k} [${i}] のタグが違う`);
      });
    }
    expect(bad).toEqual([]);
  });

  it('辞書の中で同じキーが重ならない', () => {
    const seen = new Map<string, string>();
    const dup: string[] = [];
    for (const [part, d] of Object.entries(DICT_PARTS)) {
      for (const k of Object.keys(d)) {
        if (seen.has(k)) dup.push(`${k}（${seen.get(k)} と ${part}）`);
        else seen.set(k, part);
      }
    }
    expect(dup).toEqual([]);
  });

  it('使っていない訳が残っていない', () => {
    const used = usedKeys();
    // ドパボールシミュレーターは applyStaticText の中で使う
    const unused = Object.keys(DICT).filter((k) => !used.has(k));
    expect(unused).toEqual([]);
  });

  it('言語を切り替えると訳が出て、辞書にない文は日本語のまま', () => {
    setLangForTest('en');
    try {
      expect(tr('深度{0}', 5)).toBe('Depth 5');
      expect(lookup('辞書にない文')).toBe('辞書にない文');
    } finally {
      setLangForTest('ja');
    }
  });
});
