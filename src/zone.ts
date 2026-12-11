/**
 * 深度に合わせた差し色。200階層で一周して最初の色に戻る。
 * 深度ごとに少しずつ色が変わり、急に切り替わることはない。
 */
const STOPS = [0x3fe0ff, 0x2f8bff, 0x7a5cff, 0xc04dff, 0xff4da6, 0xff6b4d, 0xffb84d, 0x4dffa6];
export const COLOR_CYCLE = 200;

export function zoneColor(depth: number): number {
  return cycleColor(STOPS, depth);
}

/** 色の並び stops を、COLOR_CYCLE 階層で一周するように少しずつ変えていく（テーマの差し色でも使う） */
export function cycleColor(stops: readonly number[], depth: number): number {
  const t = (((depth - 1) % COLOR_CYCLE) + COLOR_CYCLE) % COLOR_CYCLE / COLOR_CYCLE; // 0〜1
  const f = t * stops.length;
  const i = Math.floor(f);
  return mixColor(stops[i % stops.length], stops[(i + 1) % stops.length], f - i);
}

export function mixColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

export function cssColor(c: number): string {
  return '#' + c.toString(16).padStart(6, '0');
}
