/**
 * スタンダード（初期のテーマ）。音響コンセプト「データの結晶」の、もとの見た目と音。
 */
import { tr } from '../i18n';
import { playBackdoor, playBreak, playFail, playHit, playImpact, playRushNote } from '../sfx-synth';
import { mixColor, zoneColor } from '../zone';
import { makeGlow, makeGrid, makeRing, makeShard } from './textures';
import type { ThemePack } from './types';

export const standard: ThemePack<'standard'> = {
  id: 'standard',
  name: () => tr('スタンダード'),
  desc: () => tr('データの結晶をイメージした、もとの見た目と音'),
  swatch: 0x3fe0ff,
  visual: {
    bg: 0x020611,
    accent: zoneColor,
    grid: makeGrid,
    gridAlpha: 0.9,
    layerBase: 0x0b1a3a,
    layerStripe: 0xd6ecff,
    ball: () => makeGlow(24, 0.22),
    ballBlend: 'add',
    ballTint: (accent) => mixColor(accent, 0xffffff, 0.55),
    particle: () => makeGlow(16, 0.35),
    particleBlend: 'add',
    ring: () => makeRing(128),
    shards: () => [0, 1, 2, 3].map(makeShard),
    shardTint: (accent) => mixColor(accent, 0xffffff, 0.55),
    popupGlow: 0x3fe0ff,
    fx: { hitCount: 1, burst: 1, speed: 1, gravity: 1, particleSize: 1, shake: 1, flash: 1, ring: 1, shardCount: 1, shardGlint: 1, light: 0xffffff, hitLightRatio: 0, particleAspect: 1, particleAlign: false },
    labels: { breach: 'BREACH!', clear: 'ACCESS GRANTED', rush: 'DOPA RUSH!', rushSub: 'BACKDOOR OPEN' },
  },
  sound: {
    hit: playHit,
    breakLayer: playBreak,
    impact: playImpact,
    fail: playFail,
    rushNote: playRushNote,
    backdoor: playBackdoor,
  },
};
