import { describe, expect, it } from 'vitest';
import { addTerm, syncGlossary, TERM_CATS, TERMS } from './glossary';
import { newSave } from './save';

describe('辞典', () => {
  it('最初は基本の用語だけが載っている', () => {
    const s = newSave();
    syncGlossary(s);
    expect(s.glossary).toEqual(TERMS.filter((t) => t.cat === 'basic').map((t) => t.id));
  });

  it('進み具合に応じて載り、条件を満たさなくなっても消えない', () => {
    const s = newSave();
    s.maxDepth = 20;
    s.addons.unlocked = true;
    expect(syncGlossary(s)).toBe(true);
    expect(s.glossary).toContain('boss');
    expect(s.glossary).toContain('addon');
    s.maxDepth = 1;
    expect(syncGlossary(s)).toBe(false);
    expect(s.glossary).toContain('boss');
  });

  it('失敗は、失敗したときに載る', () => {
    const s = newSave();
    syncGlossary(s);
    expect(s.glossary).not.toContain('fail');
    addTerm(s, 'fail');
    addTerm(s, 'fail');
    expect(s.glossary.filter((id) => id === 'fail')).toHaveLength(1);
  });

  it('id は重ならず、分類はすべて定義されている', () => {
    expect(new Set(TERMS.map((t) => t.id)).size).toBe(TERMS.length);
    const cats = new Set(TERM_CATS.map((c) => c.id));
    for (const t of TERMS) expect(cats.has(t.cat)).toBe(true);
  });
});
