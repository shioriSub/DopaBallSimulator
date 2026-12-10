/**
 * 大きな数（1.8e308 を超えても ∞ にならない）。break_infinity.js の Decimal を使う。
 * 耐久値・データ・威力・衝突ごとの威力上昇・強化の価格など、深度とともに際限なく大きくなるものに使う。
 * 小さい倍率（% や回数）はふつうの number のまま。
 *
 * 注意: Decimal の valueOf は文字列を返すので、< や > で比べない（lt / gt などを使う）。
 */
import Decimal, { type DecimalSource } from 'break_infinity.js';

export { Decimal, type DecimalSource };

export function D(v: DecimalSource): Decimal {
  return v instanceof Decimal ? v : new Decimal(v);
}

/** 変更しない共有の定数（Decimal の計算は新しいものを返すので、使い回してよい） */
export const ZERO = new Decimal(0);
export const ONE = new Decimal(1);

/** log10（0 以下は -Infinity） */
export function log10(v: DecimalSource): number {
  const d = D(v);
  return d.lte(0) ? -Infinity : d.log10();
}

/** セーブデータの値（文字列・数・null など）を Decimal に戻す。読めないものは 0 */
export function toBig(v: unknown): Decimal {
  if (v instanceof Decimal) return v;
  if (typeof v === 'number') return Number.isFinite(v) ? new Decimal(v) : new Decimal(0);
  if (typeof v === 'string') {
    const d = new Decimal(v);
    return Number.isFinite(d.mantissa) && Number.isFinite(d.exponent) ? d : new Decimal(0);
  }
  return new Decimal(0);
}
