/**
 * クリスタル。透き通った多面体の宝石のボールに、水色〜白〜薄紫の反射。軌跡は細かな光の粒、衝突ではキラッと弾ける小さな結晶。
 * 音は澄んだベル・ガラス・チャイムの「チリン」「キラン」（crystal-sound.ts）。
 * 透明感は、半透明の塗りと、明るさの違う面（ファセット）と、白い反射を重ねた画像で近づける（物理的な屈折は計算しない）
 */
import { tr } from '../i18n';
import { cycleColor, mixColor } from '../zone';
import { crystalBackdoor, crystalBreak, crystalFail, crystalHit, crystalImpact, crystalRushNote } from './crystal-sound';
import { canvas } from './textures';
import type { ThemePack } from './types';

const ICE = 0xbff4ff;
const LILAC = 0xd9c2ff;
/** 差し色（深度で少しずつ変わる）: 氷の水色・空色・白に近い青・薄紫・藤色・淡い青緑 */
const GEMS = [0x8fe8ff, 0x9fc4ff, 0xdcecff, 0xc9b8ff, 0xd8a8ff, 0xa0fff0];

/** 正多角形の頂点（中心 cx, cy、半径 r、n 角形、回転 rot） */
function poly(cx: number, cy: number, r: number, n: number, rot: number): [number, number][] {
  return Array.from({ length: n }, (_, k) => {
    const a = rot + (k / n) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
}

function fillPath(ctx: CanvasRenderingContext2D, pts: [number, number][], style: string | CanvasGradient): void {
  ctx.beginPath();
  pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = style;
  ctx.fill();
}

/**
 * ボール: 上から見たブリリアントカットの宝石。外周は10角形、内側に8角形のテーブル面。
 * 面ごとに水色・白・薄紫の明るさを変えて塗り、半透明にして背景が少し透けるようにする。
 * 描画側はボールの直径の 2.4 倍の大きさで置くので、宝石は画像の幅の 1/2.4 に描き、外側にはやわらかい光だけを描く
 */
function makeGemBall(): HTMLCanvasElement {
  const S = 192;
  const r = S / 2.4 / 2;
  const c0 = S / 2;
  const [c, ctx] = canvas(S, S);
  // 外側のやわらかい光
  const halo = ctx.createRadialGradient(c0, c0, r * 0.8, c0, c0, r * 1.8);
  halo.addColorStop(0, 'rgba(150, 215, 255, 0.22)');
  halo.addColorStop(1, 'rgba(170, 150, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, S, S);

  const outer = poly(c0, c0, r, 10, -Math.PI / 2);
  const table = poly(c0, c0, r * 0.52, 8, -Math.PI / 2 + Math.PI / 8);
  // 下地（半透明。背景が少し透ける）
  const base = ctx.createLinearGradient(c0 - r, c0 - r, c0 + r, c0 + r);
  base.addColorStop(0, 'rgba(110, 215, 255, 0.6)');
  base.addColorStop(0.5, 'rgba(150, 175, 255, 0.35)');
  base.addColorStop(1, 'rgba(165, 115, 255, 0.65)');
  fillPath(ctx, outer, base);
  // 外周の面: 外周の辺と、テーブル面のいちばん近い頂点を結んだ三角形を、色と明るさを変えて塗る
  const tones = [
    'rgba(255,255,255,0.45)', 'rgba(120,225,255,0.4)', 'rgba(60,150,255,0.3)', 'rgba(190,160,255,0.4)', 'rgba(20,40,120,0.25)',
    'rgba(150,100,255,0.45)', 'rgba(90,200,255,0.35)', 'rgba(255,255,255,0.3)', 'rgba(140,230,255,0.4)', 'rgba(215,180,255,0.45)',
  ];
  for (let k = 0; k < 10; k++) {
    const a = outer[k];
    const b = outer[(k + 1) % 10];
    const mid = Math.atan2((a[1] + b[1]) / 2 - c0, (a[0] + b[0]) / 2 - c0);
    let best = table[0];
    let bestD = Infinity;
    for (const t of table) {
      const d = Math.abs(Math.atan2(Math.sin(Math.atan2(t[1] - c0, t[0] - c0) - mid), Math.cos(Math.atan2(t[1] - c0, t[0] - c0) - mid)));
      if (d < bestD) { bestD = d; best = t; }
    }
    fillPath(ctx, [a, b, best], tones[k]);
  }
  // テーブル面（中央。明るく、左上から右下へ水色 → 薄紫）
  const tg = ctx.createLinearGradient(c0 - r * 0.5, c0 - r * 0.5, c0 + r * 0.5, c0 + r * 0.5);
  tg.addColorStop(0, 'rgba(200, 245, 255, 0.6)');
  tg.addColorStop(1, 'rgba(180, 150, 255, 0.45)');
  fillPath(ctx, table, tg);
  // 面の境目の細い線
  ctx.strokeStyle = 'rgba(235,245,255,0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    ctx.moveTo(outer[k][0], outer[k][1]);
    ctx.lineTo(c0 + (table[Math.round(k * 0.8) % 8][0] - c0), c0 + (table[Math.round(k * 0.8) % 8][1] - c0));
  }
  table.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.stroke();
  // 外周の縁（白く細く）
  ctx.beginPath();
  outer.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.strokeStyle = 'rgba(210, 240, 255, 0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 反射: 左上の白い光と、右下の小さな薄紫の光
  const spec = ctx.createRadialGradient(c0 - r * 0.35, c0 - r * 0.4, 0, c0 - r * 0.35, c0 - r * 0.4, r * 0.25);
  spec.addColorStop(0, 'rgba(255,255,255,0.95)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spec;
  ctx.fillRect(0, 0, S, S);
  const spec2 = ctx.createRadialGradient(c0 + r * 0.45, c0 + r * 0.4, 0, c0 + r * 0.45, c0 + r * 0.4, r * 0.22);
  spec2.addColorStop(0, 'rgba(225, 200, 255, 0.8)');
  spec2.addColorStop(1, 'rgba(225, 200, 255, 0)');
  ctx.fillStyle = spec2;
  ctx.fillRect(0, 0, S, S);
  // きらめき（小さな4方向の光）
  ctx.fillStyle = 'rgba(255,255,255,1)';
  const sx = c0 - r * 0.42;
  const sy = c0 - r * 0.48;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 9); ctx.lineTo(sx + 1.6, sy); ctx.lineTo(sx, sy + 9); ctx.lineTo(sx - 1.6, sy); ctx.closePath();
  ctx.moveTo(sx - 9, sy); ctx.lineTo(sx, sy - 1.6); ctx.lineTo(sx + 9, sy); ctx.lineTo(sx, sy + 1.6); ctx.closePath();
  ctx.fill();
  return c;
}

/** 衝突で弾ける小さな結晶（細いひし形。中心が明るい） */
function makeCrystalChip(): HTMLCanvasElement {
  const [c, ctx] = canvas(16, 16);
  const g = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0.5)');
  fillPath(ctx, [[8, 0], [12, 8], [8, 16], [4, 8]], g);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(8, 0); ctx.lineTo(8, 16);
  ctx.stroke();
  return c;
}

/** ファイアウォールの破片: 細長い六角柱や三角の結晶。面ごとに明るさを変える。k で形を変える */
function makeCrystalShard(k: number): HTMLCanvasElement {
  const [c, ctx] = canvas(32, 32);
  const shapes: [number, number][][][] = [
    // 細長い柱（左右の面と中央の面）
    [[[16, 1], [21, 8], [21, 26], [16, 31]], [[16, 1], [11, 8], [11, 26], [16, 31]]],
    // 三角の欠片
    [[[4, 28], [16, 3], [17, 28]], [[17, 28], [16, 3], [28, 22]]],
    // 斜めの短い柱
    [[[6, 22], [14, 6], [20, 9], [12, 25]], [[12, 25], [20, 9], [26, 14], [18, 28]]],
    // 小さなひし形
    [[[16, 5], [24, 16], [16, 27]], [[16, 5], [8, 16], [16, 27]]],
  ];
  const faces = shapes[k % shapes.length];
  faces.forEach((f, i) => fillPath(ctx, f, i === 0 ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.55)'));
  ctx.strokeStyle = 'rgba(255,255,255,1)';
  ctx.lineWidth = 1;
  for (const f of faces) {
    ctx.beginPath();
    f.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.stroke();
  }
  return c;
}

/** 背景: ひし形の細い格子と、ところどころの小さな光 */
function makeLattice(): HTMLCanvasElement {
  const [c, ctx] = canvas(48, 48);
  ctx.strokeStyle = 'rgba(200, 225, 255, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 24); ctx.lineTo(24, 0); ctx.lineTo(48, 24); ctx.lineTo(24, 48); ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = 'rgba(230, 240, 255, 0.35)';
  ctx.fillRect(23, 23, 2, 2);
  return c;
}

/** 広がる輪（細い白の輪に、内側のやわらかい光） */
function makeCrystalRing(): HTMLCanvasElement {
  const size = 128;
  const [c, ctx] = canvas(size, size);
  const r = size / 2;
  const g = ctx.createRadialGradient(r, r, r * 0.7, r, r, r);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.25)');
  g.addColorStop(0.9, 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

export const crystal: ThemePack<'crystal'> = {
  id: 'crystal',
  name: () => tr('クリスタル'),
  desc: () => tr('透き通った宝石のボールに、水色・白・薄紫の反射。光の粒の軌跡、弾ける結晶、澄んだベルの音'),
  swatch: 0xbfe6ff,
  visual: {
    bg: 0x070a18,
    accent: (depth) => cycleColor(GEMS, depth),
    grid: makeLattice,
    gridAlpha: 1,
    layerBase: 0x16203f,
    layerStripe: 0xcfe6ff,
    ball: makeGemBall,
    ballBlend: 'normal',
    // 差し色をほんのり映す（白い反射が残るように、白に寄せる）
    ballTint: (accent) => mixColor(accent, 0xffffff, 0.6),
    // ゆっくり回って、面の反射の向きが変わる
    animateBall: (s, i, time) => {
      s.rotation = time * (0.35 + (i % 4) * 0.08) * (i % 2 ? 1 : -1) + i;
    },
    particle: makeCrystalChip,
    particleBlend: 'add',
    ring: makeCrystalRing,
    shards: () => [0, 1, 2, 3].map(makeCrystalShard),
    shardTint: (accent) => mixColor(accent, 0xffffff, 0.45),
    popupGlow: 0x9fdcff,
    fx: {
      hitCount: 0.8, burst: 0.9, speed: 0.85, gravity: 0.6, particleSize: 0.9,
      shake: 0.6, flash: 0.7, ring: 0.8, shardCount: 1, shardGlint: 1, light: 0xf4f8ff,
      hitLightRatio: 0.5, particleAspect: 1, particleAlign: false,
    },
    trail: { style: 'sparkle', length: 24, dots: 6, width: 16, core: ICE, glow: LILAC, alpha: 1 },
    vault: 'gem',
    labels: { breach: 'SHATTER!', clear: 'CRYSTAL CLEAR', rush: 'DOPA RUSH!', rushSub: 'BACKDOOR OPEN' },
  },
  sound: {
    hit: crystalHit,
    breakLayer: crystalBreak,
    impact: crystalImpact,
    fail: crystalFail,
    rushNote: crystalRushNote,
    backdoor: crystalBackdoor,
    // 見せ場の音は lumina-sfx: クリアは rune-puzzle-solved、購入は crystal-pickup-tick、
    // 層の破壊には arcade-glass-cluster-scattering（intensity 0.3・distance 0.7・dry・0.5秒）を重ねる。逆探知の警報は全テーマ共通。
    // 音量は 衝突音（連打）＜ 購入・破壊・失敗 ＜ クリア になるように合わせた
    breakSample: true,
    samples: { clear: 'audio/crystal-clear.wav', buy: 'audio/crystal-buy.wav', breach: 'audio/crystal-break.wav' },
    sampleGain: { clear: 1.2, buy: 2.2, breach: 0.7 },
  },
};
