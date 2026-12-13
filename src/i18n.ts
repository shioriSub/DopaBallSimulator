/**
 * 多言語対応（日本語・英語・韓国語・中国語（簡体字））。
 *
 * - 画面の文字は tr("日本語の文 {0}", 値) の形で出す。日本語の文がそのまま辞書のキーになり、
 *   辞書（src/i18n/*.ts）にないときは日本語のまま出す。{0} {1} … は値に置き換える
 * - 言語はセーブとは別に localStorage に保存する（セーブを消しても言語は残る）。
 *   アドオンや実績の説明などはモジュールを読み込んだときに作るので、言語を切り替えたらページを読み込み直す
 */
import { DICT } from './i18n/index';
import { IS_BETA } from './features';

export type Lang = 'ja' | 'en' | 'ko' | 'zh';

/** オプションに並べる順と、その言語での名前 */
export const LANGS: { id: Lang; name: string }[] = [
  { id: 'ja', name: '日本語' },
  { id: 'en', name: 'English' },
  { id: 'ko', name: '한국어' },
  { id: 'zh', name: '中文（简体）' },
];

const LANG_KEY = 'dopaball.lang';
/** 辞書の [英語, 韓国語, 中国語] の並び */
const INDEX: Record<Exclude<Lang, 'ja'>, number> = { en: 0, ko: 1, zh: 2 };

/** 保存した言語。なければブラウザの言語から選ぶ（日本語・韓国語・中国語以外は英語） */
function detect(): Lang {
  // テストでは日本語の文を確かめるので、いつも日本語
  if (import.meta.env?.MODE === 'test') return 'ja';
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved && LANGS.some((l) => l.id === saved)) return saved as Lang;
  } catch {
    // 保存できない環境
  }
  const nav = typeof navigator !== 'undefined' ? (navigator.languages?.[0] ?? navigator.language ?? '') : '';
  // テストなど、ブラウザでないときは日本語
  if (!nav) return 'ja';
  const code = nav.toLowerCase();
  if (code.startsWith('ja')) return 'ja';
  if (code.startsWith('ko')) return 'ko';
  if (code.startsWith('zh')) return 'zh';
  return 'en';
}

let current: Lang = detect();

export function getLang(): Lang {
  return current;
}

/** 言語を保存する（画面に反映するには読み込み直す） */
export function saveLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // 保存できなくても、今の画面だけは切り替える
  }
}

/** テスト用: 保存せずに言語を切り替える */
export function setLangForTest(lang: Lang): void {
  current = lang;
}

const missing = new Set<string>();

/** その言語の文。辞書になければ日本語 */
export function lookup(ja: string, lang: Lang = current): string {
  if (lang === 'ja') return ja;
  const e = DICT[ja];
  if (!e) {
    if (import.meta.env?.DEV && !missing.has(ja)) {
      missing.add(ja);
      console.warn('[i18n] 訳がありません:', ja);
    }
    return ja;
  }
  return e[INDEX[lang]];
}

/** 画面に出す文。{0} {1} … を args に置き換える */
export function tr(ja: string, ...args: (string | number)[]): string {
  const s = lookup(ja);
  return args.length ? s.replace(/\{(\d+)\}/g, (m, i: string) => (Number(i) < args.length ? String(args[Number(i)]) : m)) : s;
}

/** index.html の決まった文字を、今の言語に置き換える */
export function applyStaticText(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = tr(el.textContent ?? '');
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-html]').forEach((el) => {
    el.innerHTML = tr(el.innerHTML.trim());
  });
  for (const attr of ['title', 'aria-label']) {
    root.querySelectorAll<HTMLElement>(`[${attr}]`).forEach((el) => {
      const v = el.getAttribute(attr);
      if (v) el.setAttribute(attr, tr(v));
    });
  }
  document.documentElement.lang = HTML_LANG[current];
  document.title = (IS_BETA ? '[BETA] ' : '') + tr('ドパボールシミュレーター');
  loadFont(current);
  if (current === 'ko' || current === 'zh') {
    const root = document.documentElement.style;
    root.setProperty('--jp', `${bodyFont()}, sans-serif`);
    root.setProperty('--num', `'Orbitron', ${bodyFont()}, sans-serif`);
  }
}

const HTML_LANG: Record<Lang, string> = { ja: 'ja', en: 'en', ko: 'ko', zh: 'zh-Hans' };

/** 韓国語・中国語のときは、その文字のフォントも読み込む */
function loadFont(lang: Lang): void {
  const family = lang === 'ko' ? 'Noto+Sans+KR' : lang === 'zh' ? 'Noto+Sans+SC' : null;
  if (!family || document.getElementById('lang-font')) return;
  const link = document.createElement('link');
  link.id = 'lang-font';
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${family}:wght@400;500;700&display=swap`;
  document.head.appendChild(link);
}

/** その言語の本文のフォント（Pixi の文字と CSS で使う） */
export function bodyFont(lang: Lang = current): string {
  return lang === 'ko' ? '"Noto Sans KR", "Noto Sans JP"' : lang === 'zh' ? '"Noto Sans SC", "Noto Sans JP"' : '"Noto Sans JP"';
}
