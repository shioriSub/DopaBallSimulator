/**
 * ウォーター。みずみずしい青〜水色の、少し透けた水の玉。表面に水滴と光の揺らぎ。軌跡は浮かんで消える泡、衝突では小さな水滴が飛び散る。
 * 音は封印中（2026-12-12）: スタンダードの効果音を使う。水滴・泡の音のプリセット（water-sound.ts）と WAV（audio/water-*.wav）は、
 * 作り直すときのために残してある。戻すときは、下の sound を WATER_SOUND に替え、名前の説明の文も直す。
 * 透明感と液体感は、半透明の塗り・縁の明るさ・中の光の揺らぎ（コースティクス）・大きなつやを重ねた画像と、玉がぷるぷる揺れる動きで近づける
 */
import { tr } from '../i18n';
import { playBackdoor, playBreak, playFail, playHit, playImpact, playRushNote } from '../sfx-synth';
import { cycleColor, mixColor } from '../zone';
import { canvas } from './textures';
import type { SoundSkin, ThemePack } from './types';
import { waterBackdoor, waterBreak, waterFail, waterHit, waterImpact, waterRushNote } from './water-sound';

/**
 * 封印中の効果音（水滴と泡の「プクッ」「ポチャン」）。今は使っていない（water.sound はスタンダードの音）。
 * 見せ場の音は lumina-sfx: 層の破壊には軽い水しぶきの shallow-water-footstep（size 0.3・dry・0.3秒）、
 * クリアは shallow-water-burst の水しぶき（weight 0.7・small_room）、購入は potion-bottle-fizz（泡の「プクプク」）。
 * 音量は 衝突音（連打）＜ 購入・破壊・失敗 ＜ クリア になるように合わせてある
 */
export const WATER_SOUND: SoundSkin = {
  hit: waterHit,
  breakLayer: waterBreak,
  impact: waterImpact,
  fail: waterFail,
  rushNote: waterRushNote,
  backdoor: waterBackdoor,
  breakSample: true,
  samples: { clear: 'audio/water-clear.wav', buy: 'audio/water-buy.wav', breach: 'audio/water-break.wav' },
  sampleGain: { clear: 1, buy: 1.6, breach: 1.5 },
};

/** 差し色（深度で少しずつ変わる）: 空色・水色・青緑・深い青・明るい青・ターコイズ */
const AQUA = [0x2fb8ff, 0x3fe0ff, 0x4fd6c8, 0x2f8bff, 0x5ac8fa, 0x36e0e0];
const FOAM = 0xe8fbff;

/**
 * ボール: 少し透けた水の玉。
 * 描画側はボールの直径の 2.4 倍の大きさで置くので、玉は画像の幅の 1/2.4 に描き、外側にはうっすらした水色の光だけを描く
 */
function makeWaterBall(): HTMLCanvasElement {
  const S = 192;
  const r = S / 2.4 / 2;
  const c0 = S / 2;
  const [c, ctx] = canvas(S, S);
  const halo = ctx.createRadialGradient(c0, c0, r * 0.9, c0, c0, r * 1.6);
  halo.addColorStop(0, 'rgba(90, 200, 255, 0.22)');
  halo.addColorStop(1, 'rgba(90, 200, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, S, S);

  ctx.save();
  ctx.beginPath();
  ctx.arc(c0, c0, r, 0, Math.PI * 2);
  ctx.clip();
  // 本体: 中は透けて、縁ほど濃く明るい（水の玉の縁の反射）
  const body = ctx.createRadialGradient(c0 - r * 0.15, c0 - r * 0.2, r * 0.1, c0, c0, r);
  body.addColorStop(0, 'rgba(120, 225, 255, 0.35)');
  body.addColorStop(0.65, 'rgba(40, 150, 240, 0.5)');
  body.addColorStop(0.9, 'rgba(60, 190, 255, 0.8)');
  body.addColorStop(1, 'rgba(190, 245, 255, 0.95)');
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, S, S);
  // 下側の、底で集まった光（水の玉らしさ）
  const bottom = ctx.createRadialGradient(c0 + r * 0.1, c0 + r * 0.6, 0, c0 + r * 0.1, c0 + r * 0.6, r * 0.55);
  bottom.addColorStop(0, 'rgba(200, 250, 255, 0.65)');
  bottom.addColorStop(1, 'rgba(200, 250, 255, 0)');
  ctx.fillStyle = bottom;
  ctx.fillRect(0, 0, S, S);
  // 中の光の揺らぎ（コースティクス）: 細い波線
  ctx.strokeStyle = 'rgba(210, 250, 255, 0.45)';
  ctx.lineWidth = 2;
  for (const [y0, amp, ph] of [[-0.15, 0.12, 0], [0.15, 0.1, 1.7], [0.4, 0.08, 3.1]] as const) {
    ctx.beginPath();
    for (let x = -r; x <= r; x += 3) {
      const y = c0 + r * y0 + Math.sin(x / r * 4 + ph) * r * amp;
      if (x === -r) ctx.moveTo(c0 + x, y);
      else ctx.lineTo(c0 + x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  // 大きなつや（左上の、丸みに沿った白い光）
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(c0 - r * 0.32, c0 - r * 0.42, r * 0.42, r * 0.2, -0.6, 0, Math.PI * 2);
  const gloss = ctx.createLinearGradient(c0 - r * 0.6, c0 - r * 0.7, c0 - r * 0.1, c0 - r * 0.2);
  gloss.addColorStop(0, 'rgba(255,255,255,0.95)');
  gloss.addColorStop(1, 'rgba(255,255,255,0.1)');
  ctx.fillStyle = gloss;
  ctx.fill();
  ctx.restore();
  // 表面の小さな水滴（白い点と、その影の青）
  for (const [dx, dy, dr] of [[0.45, -0.2, 0.09], [0.3, 0.35, 0.06], [-0.5, 0.25, 0.05]] as const) {
    const x = c0 + r * dx;
    const y = c0 + r * dy;
    ctx.fillStyle = 'rgba(20, 90, 170, 0.45)';
    ctx.beginPath();
    ctx.arc(x + 1, y + 1.5, r * dr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(235, 252, 255, 0.95)';
    ctx.beginPath();
    ctx.arc(x, y, r * dr * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  // 縁（細く明るい）
  ctx.beginPath();
  ctx.arc(c0, c0, r - 1, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(220, 250, 255, 0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
  return c;
}

/** 飛び散る水滴（右が頭の、しずくの形。飛ぶ向きに回す） */
function makeDroplet(): HTMLCanvasElement {
  const [c, ctx] = canvas(24, 16);
  ctx.beginPath();
  ctx.moveTo(1, 8);
  ctx.quadraticCurveTo(10, 3, 16, 3);
  ctx.arc(16, 8, 5, -Math.PI / 2, Math.PI / 2);
  ctx.quadraticCurveTo(10, 13, 1, 8);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 24, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.2)');
  g.addColorStop(1, 'rgba(255,255,255,0.95)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,1)';
  ctx.beginPath();
  ctx.arc(17, 6.5, 1.6, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

/** ファイアウォールの破片: 大小の水のかたまり（ゆがんだ丸に、つやの点）。k で形を変える */
function makeSplash(k: number): HTMLCanvasElement {
  const [c, ctx] = canvas(32, 32);
  const blobs: [number, number, number][][] = [
    [[16, 16, 10]],
    [[12, 18, 7], [21, 12, 5]],
    [[16, 16, 6], [24, 22, 3.5], [8, 10, 3]],
    [[14, 16, 8], [23, 18, 4]],
  ];
  for (const [x, y, r] of blobs[k % blobs.length]) {
    ctx.beginPath();
    // 少しゆがんだ丸（液体のかたまり）
    for (let a = 0; a <= 24; a++) {
      const t = (a / 24) * Math.PI * 2;
      const rr = r * (1 + 0.12 * Math.sin(t * 3 + k));
      const px = x + Math.cos(t) * rr;
      const py = y + Math.sin(t) * rr;
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0.85)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,1)';
    ctx.beginPath();
    ctx.arc(x - r * 0.35, y - r * 0.4, Math.max(1, r * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/** 背景: 水底に揺れる光のような、ゆるい波線 */
function makeWaves(): HTMLCanvasElement {
  const [c, ctx] = canvas(64, 48);
  ctx.strokeStyle = 'rgba(160, 220, 255, 0.08)';
  ctx.lineWidth = 1.5;
  for (const y0 of [12, 36]) {
    ctx.beginPath();
    for (let x = 0; x <= 64; x += 2) {
      const y = y0 + Math.sin((x / 64) * Math.PI * 2 + y0) * 4;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return c;
}

/** 広がる波紋（細い輪が2重） */
function makeRipple(): HTMLCanvasElement {
  const size = 128;
  const [c, ctx] = canvas(size, size);
  const r = size / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(r, r, r - 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(r, r, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  return c;
}

export const water: ThemePack<'water'> = {
  id: 'water',
  name: () => tr('ウォーター'),
  desc: () => tr('みずみずしい青い水の玉。浮かぶ泡の軌跡、飛び散る水滴（効果音はスタンダードと同じ）'),
  swatch: 0x3fc8ff,
  visual: {
    bg: 0x031423,
    accent: (depth) => cycleColor(AQUA, depth),
    grid: makeWaves,
    gridAlpha: 1,
    layerBase: 0x0b2a44,
    layerStripe: 0x9fe8ff,
    ball: makeWaterBall,
    ballBlend: 'normal',
    // 差し色を少し映す（青〜水色の中で深度ごとに色合いが変わる）
    ballTint: (accent) => mixColor(accent, 0xffffff, 0.65),
    // ぷるぷる揺れる（横に伸びると縦に縮む。玉ごとに速さと向きを変える）
    animateBall: (s, i, time) => {
      const w = Math.sin(time * (5 + (i % 3)) + i * 1.3) * 0.05;
      s.scale.x *= 1 + w;
      s.scale.y *= 1 - w;
    },
    particle: makeDroplet,
    particleBlend: 'normal',
    ring: makeRipple,
    shards: () => [0, 1, 2, 3].map(makeSplash),
    shardTint: (accent) => mixColor(accent, FOAM, 0.5),
    popupGlow: 0x4fc8ff,
    fx: {
      hitCount: 0.8, burst: 0.8, speed: 0.85, gravity: 1.4, particleSize: 1,
      shake: 0.5, flash: 0.5, ring: 1, shardCount: 0.8, shardGlint: 0.4, light: FOAM,
      hitLightRatio: 0.4, particleAspect: 1.5, particleAlign: true,
    },
    trail: { style: 'bubble', length: 30, dots: 5, width: 9, core: 0xd8f6ff, glow: 0x9fdcff, alpha: 0.8 },
    vault: 'chest',
    labels: { breach: 'SPLASH!', clear: 'STAGE CLEAR', rush: 'DOPA RUSH!', rushSub: 'BACKDOOR OPEN' },
  },
  // 効果音は封印中: スタンダードの音（WAV もスタンダードのまま）。水の音に戻すときは WATER_SOUND に替える
  sound: {
    hit: playHit,
    breakLayer: playBreak,
    impact: playImpact,
    fail: playFail,
    rushNote: playRushNote,
    backdoor: playBackdoor,
  },
};
