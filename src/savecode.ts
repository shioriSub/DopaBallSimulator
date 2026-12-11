/**
 * セーブデータの文字列の形（localStorage に入れるものと、書き出し・読み込みで使うもの）。
 *
 *   DOPA1.<本体>.<署名>
 *
 * - 本体: セーブの JSON を UTF-8 にして、決まった鍵の乱数列と XOR し、base64url にしたもの（中の数字が読めないように）
 * - 署名: 「キーワード + 本体」から作るハッシュ。読み込むときに計算し直して、合わなければ読み込まない
 *
 * キーワードは公開している JavaScript に入るので、腕のある人なら改ざんできる。
 * 狙いは「文字列を少し書き換えただけでは読み込めない」ようにすること（気軽な改ざんとコピーの失敗を防ぐ）。
 * 形を変えるときは DOPA2 のように版を上げ、古い版も読めるようにしておく。
 */

const PREFIX = 'DOPA1';
const KEYWORD = 'Kondoku';

export type DecodeError = 'format' | 'tampered' | 'broken';

/** 53ビットのハッシュ（cyrb53）。暗号用ではないが、ちょっとした書き換えは見つけられる */
function cyrb53(str: string, seed: number): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** 署名（2つの種で作った 53ビットのハッシュをつないだもの） */
function sign(body: string): string {
  const text = `${KEYWORD}.${body}`;
  return cyrb53(text, 1).toString(36) + cyrb53(text, 0x5eed).toString(36);
}

/** 本体を XOR する乱数列（キーワードから決まる。mulberry32） */
function xorBytes(bytes: Uint8Array): Uint8Array {
  let a = cyrb53(KEYWORD, 7) >>> 0;
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    out[i] = bytes[i] ^ ((t ^ (t >>> 14)) & 0xff);
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** JSON の文字列を、セーブの文字列にする */
export function encodeSave(json: string): string {
  const body = toBase64Url(xorBytes(new TextEncoder().encode(json)));
  return `${PREFIX}.${body}.${sign(body)}`;
}

/** セーブの文字列を JSON の文字列に戻す。前後の空白や改行は無視する */
export function decodeSave(text: string): { json: string } | { error: DecodeError } {
  const parts = text.trim().split('.');
  if (parts.length !== 3 || parts[0] !== PREFIX || !/^[A-Za-z0-9_-]+$/.test(parts[1])) return { error: 'format' };
  const [, body, sig] = parts;
  if (sign(body) !== sig) return { error: 'tampered' };
  try {
    const json = new TextDecoder('utf-8', { fatal: true }).decode(xorBytes(fromBase64Url(body)));
    JSON.parse(json);
    return { json };
  } catch {
    return { error: 'broken' };
  }
}

/** セーブの文字列らしいか（古い JSON の形と見分けるため） */
export function isEncoded(text: string): boolean {
  return text.startsWith(`${PREFIX}.`);
}
