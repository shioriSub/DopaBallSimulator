/**
 * ASMR（木目）。木のボールと木くず、木を軽く叩く「コトッ」「ポコッ」という音。
 * 落ち着いて長く遊べるように、演出の量・揺れ・光をほかのテーマより抑える。
 */
import { tr } from '../i18n';
import { cycleColor, mixColor } from '../zone';
import { asmrBackdoor, asmrBreak, asmrFail, asmrHit, asmrImpact, asmrRushNote } from './asmr-sound';
import { canvas } from './textures';
import type { ThemePack } from './types';

/** 差し色（明るめ〜中間の木の色。深度で少しずつ変わる）: メープル・オーク・チーク・アッシュ・ヒノキ・ウォルナット寄り */
const WOOD = [0xe6c193, 0xd9a46a, 0xc98f5f, 0xbfa77e, 0xe3c9a0, 0xb88660];
/** 白の代わりに使う、明るい生成り */
const CREAM = 0xf6e6cb;

/** 同じ木目を毎回描くための、決まった並びの乱数 */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * 木のボール。描画側はボールの直径の 2.4 倍の大きさで置くので、円は画像の幅の 1/2.4 に描く
 * （見た目の大きさを当たり判定と同じにする）。
 * つるつるにしないよう、光はぼんやり広く、縁は少し暗くして、温かい色の木目を入れる
 */
function makeWoodBall(): HTMLCanvasElement {
  const S = 192;
  const r = S / 2.4 / 2;
  const cx = S / 2;
  const [c, ctx] = canvas(S, S);
  const rnd = seeded(7);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cx, r, 0, Math.PI * 2);
  ctx.clip();
  // 地の色（左上が明るい、中間の木の色）
  const base = ctx.createRadialGradient(cx - r * 0.35, cx - r * 0.4, r * 0.1, cx, cx, r * 1.05);
  base.addColorStop(0, '#f5dcb4');
  base.addColorStop(0.55, '#ddb27e');
  base.addColorStop(1, '#b4834f');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  // 木目: ゆるく波打つ線を、少しずつ太さと濃さを変えて重ねる
  for (let i = 0; i < 14; i++) {
    const y = cx - r + (i + 0.5) * ((r * 2) / 14) + (rnd() - 0.5) * 3;
    const amp = 2 + rnd() * 4;
    ctx.beginPath();
    ctx.moveTo(cx - r - 4, y);
    ctx.bezierCurveTo(cx - r * 0.3, y - amp, cx + r * 0.3, y + amp, cx + r + 4, y + (rnd() - 0.5) * 4);
    ctx.lineWidth = 0.8 + rnd() * 2.2;
    ctx.strokeStyle = `rgba(122, 78, 40, ${0.18 + rnd() * 0.22})`;
    ctx.stroke();
  }
  // 小さな節
  ctx.beginPath();
  ctx.ellipse(cx + r * 0.32, cx + r * 0.18, r * 0.14, r * 0.07, -0.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(120, 76, 40, 0.35)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(120, 76, 40, 0.3)';
  ctx.stroke();
  // ぼんやりした光（つやは控えめ）
  const hl = ctx.createRadialGradient(cx - r * 0.35, cx - r * 0.45, 0, cx - r * 0.35, cx - r * 0.45, r * 0.8);
  hl.addColorStop(0, 'rgba(255, 248, 235, 0.35)');
  hl.addColorStop(1, 'rgba(255, 248, 235, 0)');
  ctx.fillStyle = hl;
  ctx.fillRect(0, 0, S, S);
  // 右下の陰
  const shade = ctx.createRadialGradient(cx - r * 0.2, cx - r * 0.25, r * 0.6, cx, cx, r * 1.05);
  shade.addColorStop(0, 'rgba(70, 40, 18, 0)');
  shade.addColorStop(1, 'rgba(70, 40, 18, 0.4)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();
  // 縁
  ctx.beginPath();
  ctx.arc(cx, cx, r - 0.75, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(92, 58, 30, 0.55)';
  ctx.stroke();
  return c;
}

/** 木くず（小さな不規則なかけら。加算合成にしないので、白で塗って tint で色を付ける） */
function makeChip(): HTMLCanvasElement {
  const [c, ctx] = canvas(16, 16);
  ctx.beginPath();
  ctx.moveTo(3, 6);
  ctx.lineTo(9, 3);
  ctx.lineTo(13, 8);
  ctx.lineTo(10, 13);
  ctx.lineTo(4, 11);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(200,190,180,0.9)';
  ctx.lineWidth = 1;
  ctx.stroke();
  return c;
}

/** 木片（細長く、木目の筋が入ったかけら）。k で形を変える */
function makeSplinter(k: number): HTMLCanvasElement {
  const [c, ctx] = canvas(32, 32);
  const shapes = [
    [[2, 18], [14, 13], [30, 12], [16, 19]],
    [[3, 22], [20, 10], [29, 9], [12, 21]],
    [[4, 14], [28, 13], [27, 17], [6, 18]],
    [[2, 16], [12, 12], [24, 14], [30, 18], [14, 19]],
  ];
  const pts = shapes[k % shapes.length];
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts.slice(1)) ctx.lineTo(x, y);
    ctx.closePath();
  };
  outline();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(150,130,110,0.5)';
  ctx.lineWidth = 0.8;
  for (let y = 9; y < 24; y += 2.5) {
    ctx.beginPath();
    ctx.moveTo(0, y + 2);
    ctx.lineTo(32, y - 2);
    ctx.stroke();
  }
  ctx.restore();
  // 木目の線のあとなので、縁の形を描き直してから線を引く
  outline();
  ctx.strokeStyle = 'rgba(170,150,130,0.8)';
  ctx.lineWidth = 1;
  ctx.stroke();
  return c;
}

/** 背景: 横に並んだ板の継ぎ目と、うっすらした木目（差し色で色を付ける） */
function makePlanks(): HTMLCanvasElement {
  const W = 192;
  const H = 96;
  const [c, ctx] = canvas(W, H);
  const rnd = seeded(3);
  // 板の継ぎ目（2枚分）
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fillRect(0, 0, W, 1);
  ctx.fillRect(0, H / 2, W, 1);
  ctx.fillRect(Math.floor(W * 0.62), 0, 1, H / 2);
  ctx.fillRect(Math.floor(W * 0.18), H / 2, 1, H / 2);
  // 木目
  for (let i = 0; i < 16; i++) {
    const y = 3 + i * 6 + rnd() * 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(W * 0.3, y - 2 - rnd() * 2, W * 0.6, y + 2 + rnd() * 2, W, y);
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(255,255,255,${0.025 + rnd() * 0.035})`;
    ctx.stroke();
  }
  return c;
}

/** 広がる輪（細く、やわらかく） */
function makeSoftRing(): HTMLCanvasElement {
  const size = 128;
  const [c, ctx] = canvas(size, size);
  const r = size / 2;
  const g = ctx.createRadialGradient(r, r, r * 0.8, r, r, r);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

export const asmr: ThemePack<'asmr'> = {
  id: 'asmr',
  name: () => tr('ASMR'),
  desc: () => tr('木目のボールと、木を軽く叩くやさしい音。演出は控えめで、長く聞いても疲れにくい'),
  swatch: 0xd9a46a,
  visual: {
    bg: 0x1e150e,
    accent: (depth) => cycleColor(WOOD, depth),
    grid: makePlanks,
    gridAlpha: 1,
    layerBase: 0x3a2818,
    layerStripe: CREAM,
    ball: makeWoodBall,
    ballBlend: 'normal',
    // 深度の色をほんの少しだけ木目に移す
    ballTint: (accent) => mixColor(accent, 0xffffff, 0.75),
    // ゆっくり転がる（番号ごとに速さと向きを変える）
    animateBall: (s, i, time) => {
      s.rotation = time * (0.5 + (i % 5) * 0.12) * (i % 2 ? 1 : -1) + i;
    },
    particle: makeChip,
    particleBlend: 'normal',
    ring: makeSoftRing,
    shards: () => [0, 1, 2, 3].map(makeSplinter),
    shardTint: (accent) => mixColor(accent, CREAM, 0.35),
    popupGlow: 0xc98f5f,
    fx: {
      hitCount: 0.4, burst: 0.45, speed: 0.65, gravity: 1.5, particleSize: 0.75,
      shake: 0.35, flash: 0.35, ring: 0.7, shardCount: 0.6, shardGlint: 0, light: CREAM,
      hitLightRatio: 0, particleAspect: 1, particleAlign: false,
    },
    vault: 'chest',
    labels: { breach: 'KNOCK', clear: 'STAGE CLEAR', rush: 'DOPA RUSH!', rushSub: 'BACKDOOR OPEN' },
  },
  sound: {
    hit: asmrHit,
    breakLayer: asmrBreak,
    impact: asmrImpact,
    fail: asmrFail,
    rushNote: asmrRushNote,
    backdoor: asmrBackdoor,
    // 見せ場の音は lumina-sfx の木の音（作り方は仕様書の「テーマパック」）。
    // クリアは木の WAV に木琴（asmrImpact）を重ね、コインの音は鳴らさない。逆探知の警報は全テーマ共通
    // 層の破壊は木が割れる「バキッ」の WAV に合成音（重さ・音階・木くず）を重ねる
    breakSample: true,
    samples: { clear: 'audio/asmr-clear.wav', coin: null, buy: 'audio/asmr-buy.wav', breach: 'audio/asmr-break.wav' },
    sampleGain: { clear: 0.8, buy: 2, breach: 2 },
  },
};
