const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB', 'RB', 'QB'];

/** データ量を容量の単位で表示する（1KB = 1,000B）。QB を超えたら指数表記 */
export function formatBytes(value: number): string {
  if (!Number.isFinite(value)) return '∞ B';
  if (value < 0) return '-' + formatBytes(-value);
  if (value < 1000) {
    return (value < 10 && value % 1 !== 0 ? value.toFixed(1) : Math.floor(value).toString()) + ' B';
  }
  let unit = 0;
  let v = value;
  // 999.5 以上は丸めると「1000」になるので、次の単位に繰り上げる
  while (v >= 999.5 && unit < UNITS.length - 1) {
    v /= 1000;
    unit++;
  }
  if (v >= 999.5) return value.toExponential(2).replace('+', '') + ' B';
  return trim(v) + ' ' + UNITS[unit];
}

/** 威力や耐久値などの数値表示。大きい数は K / M / B… で縮める */
export function formatNum(value: number): string {
  if (!Number.isFinite(value)) return '∞';
  if (Math.abs(value) < 1000) {
    return Math.abs(value) < 10 && value % 1 !== 0 ? value.toFixed(1) : Math.round(value).toString();
  }
  const units = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No'];
  let unit = 0;
  let v = value;
  while (Math.abs(v) >= 999.5 && unit < units.length - 1) {
    v /= 1000;
    unit++;
  }
  if (Math.abs(v) >= 999.5) return value.toExponential(2).replace('+', '');
  return trim(v) + units[unit];
}

/** 有効数字3桁程度にそろえる */
function trim(v: number): string {
  if (v >= 100) return v.toFixed(0);
  if (v >= 10) return v.toFixed(1);
  return v.toFixed(2);
}
