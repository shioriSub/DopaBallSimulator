/**
 * カジノ。ボールは金色のコイン（厚みと丸みのある金属の反射、ギザギザの縁、星の刻印）。軌跡はきらめく金粉、衝突ではコインが弾ける。
 * 音は「チャリン」「ジャラッ」のコインの音と、景品を獲得したような明るいチャイム（casino-sound.ts）。
 * 見た目と音だけで、ボールの大きさ・当たり判定・動き・報酬量は通常のボールと同じ（輪郭は当たり判定と同じ円）
 */
import { tr } from '../i18n';
import { cycleColor, mixColor } from '../zone';
import { casinoBackdoor, casinoBreak, casinoFail, casinoHit, casinoImpact, casinoRushNote } from './casino-sound';
import { canvas } from './textures';
import type { ThemePack } from './types';

const GOLD = 0xffc93c;
/** 差し色（深度で少しずつ変わる）: 金・山吹・明るい金・琥珀・淡い金・古金 */
const GOLDS = [GOLD, 0xffb02e, 0xffd76b, 0xf5a623, 0xffe08a, 0xe8b33d];

/** 5つの角の星の頂点 */
function star(cx: number, cy: number, r: number, inner: number): [number, number][] {
  return Array.from({ length: 10 }, (_, k) => {
    const a = -Math.PI / 2 + (k / 10) * Math.PI * 2;
    const rr = k % 2 ? r * inner : r;
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
  });
}

function path(ctx: CanvasRenderingContext2D, pts: [number, number][]): void {
  ctx.beginPath();
  pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/**
 * ボール: 金色のコイン。少し上から見た形で、表の面の下に側面（厚み）が見える。
 * 外形は当たり判定と同じ円（画像の幅の 1/2.4）に収め、その中に、側面・ギザギザの縁・表の面・星の刻印・反射を描く。
 * 色は画像に直接入れる（差し色はほんのり映すだけ）
 */
function makeCoinBall(): HTMLCanvasElement {
  const S = 192;
  const r = S / 2.4 / 2;
  const c0 = S / 2;
  const [c, ctx] = canvas(S, S);
  // 外側のやわらかい金の光
  const halo = ctx.createRadialGradient(c0, c0, r * 0.9, c0, c0, r * 1.6);
  halo.addColorStop(0, 'rgba(255, 200, 80, 0.3)');
  halo.addColorStop(1, 'rgba(255, 200, 80, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, S, S);

  // 側面（厚み）: 外形いっぱいの暗めの金。表の面を少し上にずらして、下側に見せる
  const thick = r * 0.12;
  const side = ctx.createLinearGradient(0, c0 - r, 0, c0 + r);
  side.addColorStop(0, '#8a5a10');
  side.addColorStop(1, '#5a3606');
  ctx.fillStyle = side;
  ctx.beginPath();
  ctx.arc(c0, c0, r, 0, Math.PI * 2);
  ctx.fill();
  // 側面のギザギザ（下側に見える細い縦線）
  ctx.strokeStyle = 'rgba(255, 215, 120, 0.55)';
  ctx.lineWidth = 1.2;
  for (let a = 0.15; a < Math.PI - 0.15; a += 0.13) {
    const x = c0 + Math.cos(a) * (r - 1);
    const y = c0 + Math.sin(a) * (r - 1);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - thick * 0.9);
    ctx.stroke();
  }

  // 表の面（少し上へ）
  const fy = c0 - thick * 0.6;
  const fr = r - thick * 0.5;
  // 金属の反射: 斜めに明るい帯と暗い帯
  const metal = ctx.createLinearGradient(c0 - fr, fy - fr, c0 + fr, fy + fr);
  metal.addColorStop(0, '#fff3b8');
  metal.addColorStop(0.25, '#ffd24a');
  metal.addColorStop(0.5, '#c98a12');
  metal.addColorStop(0.72, '#ffd75a');
  metal.addColorStop(1, '#a86a0a');
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.arc(c0, fy, fr, 0, Math.PI * 2);
  ctx.fill();
  // 縁取り（外側の明るい縁と、内側のくぼみ）
  ctx.strokeStyle = '#fff0b0';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(c0, fy, fr - 1.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120, 70, 5, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(c0, fy, fr * 0.8, 0, Math.PI * 2);
  ctx.stroke();
  // 縁の点の模様
  ctx.fillStyle = 'rgba(255, 245, 200, 0.85)';
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(c0 + Math.cos(a) * fr * 0.9, fy + Math.sin(a) * fr * 0.9, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  // 内側の面（少し暗く、くぼんだ感じ）
  const inner = ctx.createRadialGradient(c0 - fr * 0.25, fy - fr * 0.3, 0, c0, fy, fr * 0.78);
  inner.addColorStop(0, '#ffe680');
  inner.addColorStop(1, '#d99a1c');
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.arc(c0, fy, fr * 0.78, 0, Math.PI * 2);
  ctx.fill();
  // 星の刻印（影と光で浮き彫りに）
  path(ctx, star(c0 + 1.2, fy + 1.5, fr * 0.48, 0.45));
  ctx.fillStyle = 'rgba(110, 60, 0, 0.6)';
  ctx.fill();
  path(ctx, star(c0, fy, fr * 0.48, 0.45));
  const sg = ctx.createLinearGradient(c0 - fr * 0.4, fy - fr * 0.4, c0 + fr * 0.4, fy + fr * 0.4);
  sg.addColorStop(0, '#fffbe0');
  sg.addColorStop(1, '#f0b530');
  ctx.fillStyle = sg;
  ctx.fill();
  // 反射（左上のつやと、小さなきらめき）
  ctx.save();
  ctx.beginPath();
  ctx.arc(c0, fy, fr, 0, Math.PI * 2);
  ctx.clip();
  const spec = ctx.createRadialGradient(c0 - fr * 0.45, fy - fr * 0.5, 0, c0 - fr * 0.45, fy - fr * 0.5, fr * 0.45);
  spec.addColorStop(0, 'rgba(255,255,255,0.85)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spec;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();
  const sx = c0 + fr * 0.5;
  const sy = fy - fr * 0.45;
  ctx.fillStyle = 'rgba(255,255,255,1)';
  ctx.beginPath();
  ctx.moveTo(sx, sy - 8); ctx.lineTo(sx + 1.5, sy); ctx.lineTo(sx, sy + 8); ctx.lineTo(sx - 1.5, sy); ctx.closePath();
  ctx.moveTo(sx - 8, sy); ctx.lineTo(sx, sy - 1.5); ctx.lineTo(sx + 8, sy); ctx.lineTo(sx, sy + 1.5); ctx.closePath();
  ctx.fill();
  return c;
}

/**
 * 小さなコイン（衝突で弾ける粒・破片）。白〜灰で描き、差し色や金色に色付けする。
 * tilt で傾き（横から見るほど細い楕円になり、厚みの帯が見える）
 */
function makeMiniCoin(size: number, tilt: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size, size);
  const r = size / 2 - 1.5;
  const ry = r * tilt;
  const thick = Math.max(1, r * 0.25 * (1 - tilt) + 1);
  const cx = size / 2;
  const cy = size / 2 - thick / 2;
  // 側面
  ctx.fillStyle = 'rgba(150,150,150,1)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + thick, r, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - r, cy, r * 2, thick);
  // 表
  const g = ctx.createLinearGradient(cx - r, cy - ry, cx + r, cy + ry);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(200,200,200,1)');
  g.addColorStop(1, 'rgba(250,250,250,1)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,140,140,1)';
  ctx.lineWidth = Math.max(1, size / 20);
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
  ctx.stroke();
  return c;
}

/** 背景: カジノのテーブルのような、ひし形の細い模様 */
function makeFelt(): HTMLCanvasElement {
  const [c, ctx] = canvas(40, 40);
  ctx.strokeStyle = 'rgba(255, 215, 120, 0.06)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(40, 20); ctx.lineTo(20, 40); ctx.lineTo(0, 20); ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 215, 120, 0.15)';
  ctx.fillRect(19, 19, 2, 2);
  return c;
}

/** 広がる輪（金の細い輪に、点の飾り） */
function makeGoldRing(): HTMLCanvasElement {
  const size = 128;
  const [c, ctx] = canvas(size, size);
  const r = size / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(r, r, r - 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(r + Math.cos(a) * (r - 11), r + Math.sin(a) * (r - 11), 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

export const casino: ThemePack<'casino'> = {
  id: 'casino',
  name: () => tr('カジノ'),
  desc: () => tr('金色のコインのボール。きらめく金粉の軌跡、弾けるコイン、「チャリン」「ジャラッ」のコインの音'),
  swatch: GOLD,
  visual: {
    bg: 0x05170f,
    accent: (depth) => cycleColor(GOLDS, depth),
    grid: makeFelt,
    gridAlpha: 1,
    layerBase: 0x2a0e14,
    layerStripe: 0xffd36b,
    ball: makeCoinBall,
    ballBlend: 'normal',
    // 金色は画像に入れてあるので、差し色はほんのり
    ballTint: (accent) => mixColor(accent, 0xffffff, 0.8),
    // コインが少し傾いて戻る（横幅だけ少し縮む。当たり判定は変わらない）
    animateBall: (s, i, time) => {
      s.scale.x *= 0.92 + 0.08 * Math.cos(time * (2.2 + (i % 4) * 0.3) + i);
    },
    particle: () => makeMiniCoin(16, 0.7),
    particleBlend: 'normal',
    ring: makeGoldRing,
    shards: () => [1, 0.6, 0.35, 0.8].map((tilt) => makeMiniCoin(32, tilt)),
    shardTint: (accent) => mixColor(accent, GOLD, 0.5),
    popupGlow: GOLD,
    fx: {
      hitCount: 0.9, burst: 1, speed: 1.1, gravity: 1.6, particleSize: 1,
      shake: 0.7, flash: 0.7, ring: 1, shardCount: 1, shardGlint: 1, light: 0xfff3c4,
      hitLightRatio: 0.35, particleAspect: 1, particleAlign: false,
    },
    trail: { style: 'sparkle', length: 20, dots: 5, width: 12, core: 0xfff1b0, glow: GOLD, alpha: 0.9 },
    vault: 'safe',
    labels: { breach: 'BONUS!', clear: 'JACKPOT!', rush: 'DOPA RUSH!', rushSub: 'BACKDOOR OPEN' },
  },
  sound: {
    hit: casinoHit,
    breakLayer: casinoBreak,
    impact: casinoImpact,
    fail: casinoFail,
    rushNote: casinoRushNote,
    backdoor: casinoBackdoor,
    // 見せ場の音は lumina-sfx: 層の破壊には coin-pile-drop（distance 0.45・dry・0.45秒。「ジャラッ」）、
    // クリアは同じコインの山の音をそのままの長さで（distance 0.35・small_room）、購入は coin-counter-payout-settle。
    // クリアのコインの音（coin.wav）は全テーマ共通。逆探知の警報も全テーマ共通
    breakSample: true,
    samples: { clear: 'audio/casino-clear.wav', buy: 'audio/casino-buy.wav', breach: 'audio/casino-break.wav' },
    // 音量は 衝突音（連打）＜ 購入・破壊・失敗 ＜ クリア になるように合わせた（コインの山の WAV は大きいので下げる）
    sampleGain: { clear: 0.6, buy: 1.4, breach: 0.4 },
  },
};
