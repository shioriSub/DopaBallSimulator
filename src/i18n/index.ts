/**
 * 訳の辞書。キーは画面に出す日本語の文（{0} などの置き換えも含めてそのまま）、値は [英語, 韓国語, 中国語（簡体字）]。
 * 文を変えたら、ここの辞書も同じように変える（src/i18n.test.ts で抜けを調べる）。
 */
import achievements from './achievements';
import cosmic from './cosmic';
import { COSMIC_ENABLED } from '../features';
import addons from './addons';
import glossary from './glossary';
import missions from './missions';
import prestige from './prestige';
import singularity from './singularity';
import story from './story';
import ui from './ui';

export type Entry = readonly [en: string, ko: string, zh: string];
export type Dict = Record<string, Entry>;

export const DICT_PARTS: Record<string, Dict> = {
  ui, addons, achievements, missions, prestige, singularity, story, glossary,
  // 大型DLC の訳は、DLC が有効なときだけ入れる（公開版のビルドに文が残らないように）
  ...(COSMIC_ENABLED ? { cosmic } : {}),
};

export const DICT: Dict = Object.assign({}, ...Object.values(DICT_PARTS));
