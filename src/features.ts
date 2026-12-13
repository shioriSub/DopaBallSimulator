/**
 * 開発中の機能を、公開版から隠しておくための切り替え。
 *
 * - `npm run dev`（開発サーバー）: すべて有効
 * - `npm run build:beta`（テスター向けのベータ版）: .env.beta の値で有効
 * - `npm run build`（公開版）: 無効。`if (COSMIC_ENABLED) { ... }` の中身はビルドで取り除かれる
 *
 * 正式公開するときは、この切り替えと if を外す。
 */

/** ベータ版のビルドか（セーブの保存先を公開版と分ける） */
export const IS_BETA = import.meta.env.MODE === 'beta';

/** 大型DLC「COSMIC BREACH」を有効にするか */
export const COSMIC_ENABLED: boolean = import.meta.env.DEV || import.meta.env.VITE_COSMIC === 'true';
