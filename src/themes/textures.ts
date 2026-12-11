/**
 * テーマで使うテクスチャ（画像ファイルを使わずにその場で作る）。
 * 色は白で描き、描画側で tint をかけて色を付ける。
 */

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** 中心が白く、外側がぼんやり光る丸 */
export function makeGlow(size: number, core: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size * 2, size * 2);
  const g = ctx.createRadialGradient(size, size, 0, size, size, size);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(core, 'rgba(255,255,255,0.95)');
  g.addColorStop(core + 0.08, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size * 2, size * 2);
  return c;
}

export function makeRing(size: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size, size);
  const r = size / 2;
  const g = ctx.createRadialGradient(r, r, r * 0.6, r, r, r);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

/** 背景の方眼 */
export function makeGrid(): HTMLCanvasElement {
  const [c, ctx] = canvas(48, 48);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0.5, 0);
  ctx.lineTo(0.5, 48);
  ctx.moveTo(24.5, 0);
  ctx.lineTo(24.5, 48);
  ctx.moveTo(0, 0.5);
  ctx.lineTo(48, 0.5);
  ctx.moveTo(0, 24.5);
  ctx.lineTo(48, 24.5);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(0, 0, 2, 2);
  return c;
}

/** ガラスの破片（白い不規則な三角形。縁を明るくする）。k で形を変える */
export function makeShard(k: number): HTMLCanvasElement {
  const [c, ctx] = canvas(32, 32);
  const shapes = [
    [[3, 28], [16, 2], [29, 24]],
    [[2, 10], [30, 4], [14, 30]],
    [[6, 2], [28, 14], [4, 26], [12, 16]],
    [[2, 30], [10, 4], [30, 18]],
  ];
  const pts = shapes[k % shapes.length];
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts.slice(1)) ctx.lineTo(x, y);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0.7)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,1)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  return c;
}
