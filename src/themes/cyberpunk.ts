/**
 * サイバーパンク。黒〜濃紺のボールにシアンとマゼンタのネオン、細いネオンの軌跡、電気の火花とグリッチの破片。
 * 音は高めで鋭い電子音の「ピシュッ」「バチッ」（cyberpunk-sound.ts）。
 * グリッチは小さく・まれにして、強い点滅は作らない（目への負担を避けるため）
 */
import { tr } from '../i18n';
import { cycleColor } from '../zone';
import { cyberBackdoor, cyberBreak, cyberFail, cyberHit, cyberImpact, cyberRushNote } from './cyberpunk-sound';
import { canvas } from './textures';
import type { ThemePack } from './types';

const CYAN = 0x00f0ff;
const MAGENTA = 0xff2bd6;
/** 差し色（深度で少しずつ変わる）: シアン・電気の青・紫・マゼンタ・ホットピンク・青紫 */
const NEON = [CYAN, 0x3d7bff, 0x9d4dff, MAGENTA, 0xff3d8b, 0x7a5cff];

/**
 * ボール: 黒〜濃紺の玉に、シアンの輪郭とマゼンタの内側の光、回路のような細い線。
 * 描画側はボールの直径の 2.4 倍の大きさで置くので、玉は画像の幅の 1/2.4 に描き、外側にはネオンのにじみだけを描く。
 * 色は画像に直接入れる（ballTint は白）
 */
function makeNeonBall(): HTMLCanvasElement {
  const S = 192;
  const r = S / 2.4 / 2;
  const c0 = S / 2;
  const [c, ctx] = canvas(S, S);
  // 外側のにじみ（シアン）
  const halo = ctx.createRadialGradient(c0, c0, r * 0.9, c0, c0, r * 1.7);
  halo.addColorStop(0, 'rgba(0, 240, 255, 0.35)');
  halo.addColorStop(1, 'rgba(0, 240, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, S, S);
  // 本体（黒〜濃紺）
  ctx.save();
  ctx.beginPath();
  ctx.arc(c0, c0, r, 0, Math.PI * 2);
  ctx.clip();
  const body = ctx.createRadialGradient(c0 - r * 0.3, c0 - r * 0.35, r * 0.1, c0, c0, r);
  body.addColorStop(0, '#16204a');
  body.addColorStop(0.6, '#0a0f26');
  body.addColorStop(1, '#03040c');
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, S, S);
  // 内側の光（マゼンタ。下側からにじむ）
  const inner = ctx.createRadialGradient(c0 + r * 0.15, c0 + r * 0.3, 0, c0 + r * 0.15, c0 + r * 0.3, r * 0.75);
  inner.addColorStop(0, 'rgba(255, 43, 214, 0.55)');
  inner.addColorStop(1, 'rgba(255, 43, 214, 0)');
  ctx.fillStyle = inner;
  ctx.fillRect(0, 0, S, S);
  // 回路の線（デジタル感）
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(c0 - r * 0.7, c0 - r * 0.1);
  ctx.lineTo(c0 - r * 0.15, c0 - r * 0.1);
  ctx.lineTo(c0 + r * 0.05, c0 - r * 0.35);
  ctx.lineTo(c0 + r * 0.6, c0 - r * 0.35);
  ctx.moveTo(c0 - r * 0.4, c0 + r * 0.35);
  ctx.lineTo(c0 + r * 0.25, c0 + r * 0.35);
  ctx.stroke();
  ctx.fillStyle = 'rgba(0, 240, 255, 0.8)';
  ctx.fillRect(c0 + r * 0.58, c0 - r * 0.42, 5, 5);
  ctx.fillRect(c0 - r * 0.46, c0 + r * 0.29, 5, 5);
  ctx.restore();
  // 輪郭（シアンのネオン。光らせてから芯を細く白っぽく）
  ctx.save();
  ctx.shadowColor = 'rgba(0, 240, 255, 1)';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(c0, c0, r - 2, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.95)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(c0, c0, r - 2, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(210, 255, 255, 0.9)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // マゼンタの反射（右下の弧）
  ctx.beginPath();
  ctx.arc(c0, c0, r - 6, Math.PI * 0.15, Math.PI * 0.6);
  ctx.strokeStyle = 'rgba(255, 43, 214, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  return c;
}

/** 電気の火花（細長い光の筋。飛んでいく向きに回す） */
function makeSpark(): HTMLCanvasElement {
  const [c, ctx] = canvas(32, 8);
  const g = ctx.createLinearGradient(0, 0, 32, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.7)');
  g.addColorStop(1, 'rgba(255,255,255,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 2, 32, 4);
  ctx.fillStyle = 'rgba(255,255,255,1)';
  ctx.fillRect(22, 3, 10, 2);
  return c;
}

/** グリッチの破片（横に長い帯や、四角いピクセルの塊）。k で形を変える */
function makeGlitch(k: number): HTMLCanvasElement {
  const [c, ctx] = canvas(32, 32);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  if (k === 0) {
    ctx.fillRect(0, 13, 32, 5);
    ctx.fillRect(6, 19, 14, 2);
  } else if (k === 1) {
    ctx.fillRect(4, 10, 24, 3);
    ctx.fillRect(10, 16, 18, 3);
    ctx.fillRect(2, 22, 10, 3);
  } else if (k === 2) {
    for (const [x, y] of [[8, 8], [16, 8], [16, 16], [24, 16], [8, 24]]) ctx.fillRect(x, y, 7, 7);
  } else {
    ctx.fillRect(10, 10, 12, 12);
    ctx.clearRect(13, 13, 6, 6);
  }
  return c;
}

/** 背景: 細い方眼と、うっすらした走査線 */
function makeCyberGrid(): HTMLCanvasElement {
  const [c, ctx] = canvas(48, 48);
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < 48; y += 3) ctx.fillRect(0, y, 48, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(0, 0, 48, 1);
  ctx.fillRect(0, 0, 1, 48);
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(0, 0, 2, 2);
  return c;
}

/** 広がる輪（細く、くっきりしたネオンの線） */
function makeNeonRing(): HTMLCanvasElement {
  const size = 128;
  const [c, ctx] = canvas(size, size);
  const r = size / 2;
  const g = ctx.createRadialGradient(r, r, r * 0.86, r, r, r);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.3)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

/** 決まった並びの乱数（ボールの番号と時刻から、グリッチを起こすかを決める） */
function hash(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const cyberpunk: ThemePack<'cyberpunk'> = {
  id: 'cyberpunk',
  name: () => tr('サイバーパンク'),
  desc: () => tr('黒いボールにシアンとマゼンタのネオン。細いネオンの軌跡、電気の火花、鋭い電子音'),
  swatch: MAGENTA,
  visual: {
    bg: 0x05030d,
    accent: (depth) => cycleColor(NEON, depth),
    grid: makeCyberGrid,
    gridAlpha: 1,
    layerBase: 0x120a24,
    layerStripe: MAGENTA,
    ball: makeNeonBall,
    ballBlend: 'normal',
    ballTint: () => 0xffffff,
    // グリッチ: 0.12秒ごとに、4% のボールが横へずれて少し伸びる（小さく・まれに）
    animateBall: (s, i, time) => {
      const slot = Math.floor(time / 0.12);
      if (hash(i, slot) < 0.04) {
        s.x += hash(slot, i) < 0.5 ? -3 : 3;
        s.scale.x *= 1.3;
      }
    },
    particle: makeSpark,
    particleBlend: 'add',
    ring: makeNeonRing,
    shards: () => [0, 1, 2, 3].map(makeGlitch),
    shardTint: (accent) => accent,
    popupGlow: MAGENTA,
    fx: {
      hitCount: 1, burst: 0.9, speed: 1.3, gravity: 0.5, particleSize: 0.8,
      shake: 0.7, flash: 0.6, ring: 1, shardCount: 0.8, shardGlint: 1, light: MAGENTA,
      hitLightRatio: 0.4, particleAspect: 3, particleAlign: true,
    },
    trail: { length: 8, width: 1.2, core: CYAN, glow: MAGENTA, alpha: 0.55 },
    labels: { breach: 'CRACKED', clear: 'NODE CLEARED', rush: 'DOPA RUSH!', rushSub: 'BACKDOOR OPEN' },
  },
  sound: {
    hit: cyberHit,
    breakLayer: cyberBreak,
    impact: cyberImpact,
    fail: cyberFail,
    rushNote: cyberRushNote,
    backdoor: cyberBackdoor,
    // 見せ場の音は lumina-sfx: クリアは hologram-scan-ping（audio/cyber-clear.wav）に合成音を重ねる。
    // コインと購入は標準の WAV（lumina-sfx）のまま（購入は衝突音の連打より大きくなるように少し上げる）。逆探知の警報は全テーマ共通
    samples: { clear: 'audio/cyber-clear.wav' },
    sampleGain: { clear: 1.4, buy: 1.6 },
  },
};
