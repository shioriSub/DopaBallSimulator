import { Decimal, type DecimalSource } from './big';

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB', 'RB', 'QB'];

/** 1e300 を超える大きさは、number に直さずに指数表記にする */
const BIG_EXP = 300;

/** Decimal の指数表記（例: 1.23e1234） */
function bigExp(d: Decimal): string {
  let m = d.mantissa;
  let e = d.exponent;
  // 9.995 以上は丸めると「10.00」になるので繰り上げる
  if (Math.abs(m) >= 9.995) { m /= 10; e += 1; }
  return `${m.toFixed(2)}e${e}`;
}

function split(value: DecimalSource): { big: Decimal | null; n: number } {
  if (value instanceof Decimal) {
    if (Math.abs(value.exponent) >= BIG_EXP && value.mantissa !== 0) return { big: value, n: 0 };
    return { big: null, n: value.toNumber() };
  }
  return { big: null, n: Number(value) };
}

/** データ量を容量の単位で表示する（1KB = 1,000B）。QB を超えたら指数表記 */
export function formatBytes(value: DecimalSource): string {
  const { big, n } = split(value);
  if (big) return big.mantissa < 0 ? '-' + bigExp(big.neg()) + ' B' : bigExp(big) + ' B';
  if (!Number.isFinite(n)) return '∞ B';
  if (n < 0) return '-' + formatBytes(-n);
  if (n < 1000) {
    return (n < 10 && n % 1 !== 0 ? n.toFixed(1) : Math.floor(n).toString()) + ' B';
  }
  let unit = 0;
  let v = n;
  // 999.5 以上は丸めると「1000」になるので、次の単位に繰り上げる
  while (v >= 999.5 && unit < UNITS.length - 1) {
    v /= 1000;
    unit++;
  }
  if (v >= 999.5) return n.toExponential(2).replace('+', '') + ' B';
  return trim(v) + ' ' + UNITS[unit];
}

/** 威力や耐久値などの数値表示。大きい数は K / M / B… で縮める */
export function formatNum(value: DecimalSource): string {
  const { big, n } = split(value);
  if (big) return big.mantissa < 0 ? '-' + bigExp(big.neg()) : bigExp(big);
  if (!Number.isFinite(n)) return '∞';
  if (Math.abs(n) < 1000) {
    return Math.abs(n) < 10 && n % 1 !== 0 ? n.toFixed(1) : Math.round(n).toString();
  }
  const units = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No'];
  let unit = 0;
  let v = n;
  while (Math.abs(v) >= 999.5 && unit < units.length - 1) {
    v /= 1000;
    unit++;
  }
  if (Math.abs(v) >= 999.5) return n.toExponential(2).replace('+', '');
  return trim(v) + units[unit];
}

/** 有効数字3桁程度にそろえる */
function trim(v: number): string {
  if (v >= 100) return v.toFixed(0);
  if (v >= 10) return v.toFixed(1);
  return v.toFixed(2);
}
