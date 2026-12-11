/**
 * テーマパックの一覧。新しいテーマは、ファイルを1つ作ってここに1行足し、名前と説明の訳を i18n/ui.ts に足す。
 */
import { asmr } from './asmr';
import { casino } from './casino';
import { crystal } from './crystal';
import { cyberpunk } from './cyberpunk';
import { water } from './water';
import { standard } from './standard';
import type { ThemePack } from './types';

/** オプションに並べる順（封印中のテーマも、プログラムを残すためにここに置く） */
const LIST = [standard, cyberpunk, crystal, water, casino, asmr] as const;

export type ThemeId = (typeof LIST)[number]['id'];
export const THEMES: readonly ThemePack<ThemeId>[] = LIST;
export const DEFAULT_THEME: ThemeId = 'standard';

export function isThemeId(id: unknown): id is ThemeId {
  return THEMES.some((t) => t.id === id);
}

/** 知らない id（消したテーマや壊れたセーブ）はスタンダードに戻す */
export function getTheme(id: string): ThemePack<ThemeId> {
  return THEMES.find((t) => t.id === id) ?? standard;
}

/**
 * 封印中のテーマ。プログラムは残すが、オプションに出さず、選べない（そのテーマのセーブはスタンダードに戻る）。
 * - ウォーター（2026-12-12）: 見た目と音を見直すまで封印。戻すときはここから消す
 */
const SEALED: ReadonlySet<ThemeId> = new Set<ThemeId>(['water']);

/**
 * そのテーマを選べるか。封印中のテーマ以外はすべて選べる。
 * 将来、手に入れたテーマだけにするときは、ここでセーブを見る
 */
export function isThemeAvailable(id: ThemeId): boolean {
  return !SEALED.has(id);
}
