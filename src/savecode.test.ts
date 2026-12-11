import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { decodeSave, encodeSave } from './savecode';
import { exportSave, importSave, loadSave, newSave, writeSave } from './save';

const KEY = 'dopaball.save.v2';
let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k),
  };
});
afterEach(() => {
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

describe('セーブの文字列', () => {
  it('書いて戻すと元の JSON になる（日本語も）', () => {
    const json = JSON.stringify({ a: 1, name: 'ドパ', list: [1, 2, 3] });
    const code = encodeSave(json);
    expect(code.startsWith('DOPA1.')).toBe(true);
    expect(code).not.toContain('ドパ');
    expect(decodeSave(code)).toEqual({ json });
    expect(decodeSave(`  ${code}\n`)).toEqual({ json });
  });

  it('1文字でも書き換えると読み込まない', () => {
    const code = encodeSave(JSON.stringify({ depth: 10 }));
    const [p, body, sig] = code.split('.');
    const i = 5;
    const changed = body.slice(0, i) + (body[i] === 'A' ? 'B' : 'A') + body.slice(i + 1);
    expect(decodeSave(`${p}.${changed}.${sig}`)).toEqual({ error: 'tampered' });
    expect(decodeSave(`${p}.${body}.${sig}x`)).toEqual({ error: 'tampered' });
  });

  it('形が違うものは読み込まない', () => {
    expect(decodeSave('{"depth":1}')).toEqual({ error: 'format' });
    expect(decodeSave('DOPA1.abc')).toEqual({ error: 'format' });
    expect(decodeSave('')).toEqual({ error: 'format' });
  });
});

describe('保存と読み込み', () => {
  it('保存は新しい形で入り、読み込むと元に戻る', () => {
    const s = newSave();
    s.depth = 42;
    s.maxDepth = 50;
    writeSave(s);
    expect(store.get(KEY)!.startsWith('DOPA1.')).toBe(true);
    const back = loadSave();
    expect(back.depth).toBe(42);
    expect(back.maxDepth).toBe(50);
  });

  it('前の版の JSON のままのセーブも読める', () => {
    const s = newSave();
    s.depth = 7;
    store.set(KEY, JSON.stringify(s));
    expect(loadSave().depth).toBe(7);
  });

  it('あとの版で増えた項目がない古いセーブでも、新しいセーブの値で埋めて読む', () => {
    const s = newSave() as Partial<ReturnType<typeof newSave>>;
    s.depth = 9;
    delete s.glossary;
    delete s.tabGlow;
    store.set(KEY, encodeSave(JSON.stringify(s)));
    const back = loadSave();
    expect(back.depth).toBe(9);
    expect(back.glossary).toEqual([]);
    expect(back.tabGlow).toEqual([]);
  });

  it('書き換えられたセーブは読み込まず、元の文字列を別の場所に残す', () => {
    const s = newSave();
    s.depth = 30;
    writeSave(s);
    const code = store.get(KEY)!;
    store.set(KEY, code.slice(0, -1) + (code.endsWith('a') ? 'b' : 'a'));
    expect(loadSave().depth).toBe(1);
    expect(store.get(`${KEY}.broken`)).toBeDefined();
  });

  it('書き出した文字列を読み込める。読み込んだあとは今のセーブで上書きしない', () => {
    const s = newSave();
    s.depth = 77;
    const code = exportSave(s);
    store.clear();
    expect(importSave(`\n${code} `)).toBeNull();
    expect(loadSave().depth).toBe(77);
    const other = newSave();
    other.depth = 3;
    writeSave(other);
    expect(loadSave().depth).toBe(77);
  });

  it('おかしな文字列は読み込まない', () => {
    expect(importSave('hello')).toBe('format');
    expect(importSave(encodeSave('{"foo":1}'))).toBe('broken');
  });
});
