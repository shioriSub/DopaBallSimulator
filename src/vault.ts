/**
 * 最後のファイアウォールの下にある、データの保管庫の絵（PixiJS の Graphics で描く）。
 * 本体・ふた・錠の3つに分けて描き、開くときはふたと錠だけを動かす（render.ts）。
 * 形はテーマの vault で選ぶ。色は差し色（accent）と、層の地の色・明るい色から決める。
 */
import type { Graphics } from 'pixi.js';
import type { VaultKind } from './themes/types';

/** 保管庫の幅と、本体の高さ（口＝本体の上の辺の中央に、ボールが吸い込まれる） */
export const VAULT_W = 64;
export const VAULT_H = 40;

export interface VaultColors {
  /** 輪郭・模様 */
  line: number;
  /** 本体の地 */
  base: number;
  /** つや・光 */
  light: number;
}

/** 本体（口の上の辺が y = 0、中央が x = 0） */
export function drawVaultBody(g: Graphics, kind: VaultKind, c: VaultColors): void {
  const w = VAULT_W;
  const h = VAULT_H;
  const x = -w / 2;
  g.clear();
  switch (kind) {
    case 'db': {
      // 円柱を3段に重ねたデータベース
      const ry = 7;
      g.rect(x, 0, w, h).fill({ color: c.base, alpha: 0.95 });
      g.ellipse(0, h, w / 2, ry).fill({ color: c.base, alpha: 0.95 });
      g.moveTo(x, 0).lineTo(x, h).moveTo(-x, 0).lineTo(-x, h).stroke({ width: 2, color: c.line });
      g.ellipse(0, h, w / 2, ry).stroke({ width: 2, color: c.line });
      for (const yy of [h / 3, (h * 2) / 3]) {
        g.moveTo(x, yy).bezierCurveTo(x, yy + ry * 1.3, -x, yy + ry * 1.3, -x, yy).stroke({ width: 1.5, color: c.line, alpha: 0.7 });
      }
      // 点滅するランプの台
      for (let i = 0; i < 3; i++) g.circle(x + 10 + i * 7, h / 3 + 9, 1.6).fill({ color: c.light, alpha: 0.8 });
      // 口（ふたの下の暗い楕円）
      g.ellipse(0, 0, w / 2, ry).fill({ color: 0x000000, alpha: 0.55 }).stroke({ width: 2, color: c.line });
      break;
    }
    case 'chest': {
      // 木の宝箱の箱の部分
      g.roundRect(x, 0, w, h, 4).fill({ color: c.base, alpha: 0.95 }).stroke({ width: 2, color: c.line });
      for (const xx of [x + 10, -x - 10]) g.rect(xx - 3, 0, 6, h).fill({ color: c.line, alpha: 0.55 });
      g.moveTo(x, h * 0.45).lineTo(-x, h * 0.45).stroke({ width: 1, color: c.line, alpha: 0.5 });
      g.rect(x + 2, 0, w - 4, 5).fill({ color: 0x000000, alpha: 0.5 });
      break;
    }
    case 'safe': {
      // 金庫（扉は本体の前面。ふたの代わりに上の口が開く）
      g.roundRect(x, 0, w, h + 4, 5).fill({ color: c.base, alpha: 0.95 }).stroke({ width: 2, color: c.line });
      g.roundRect(x + 5, 5, w - 10, h - 6, 3).stroke({ width: 1.5, color: c.line, alpha: 0.7 });
      g.circle(10, h / 2 + 2, 7).stroke({ width: 1.5, color: c.light, alpha: 0.9 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.moveTo(10 + Math.cos(a) * 4, h / 2 + 2 + Math.sin(a) * 4).lineTo(10 + Math.cos(a) * 7, h / 2 + 2 + Math.sin(a) * 7);
      }
      g.stroke({ width: 1, color: c.light, alpha: 0.7 });
      g.rect(x + 2, 0, w - 4, 4).fill({ color: 0x000000, alpha: 0.5 });
      break;
    }
    case 'gem': {
      // 結晶の台座（ふたは上にのった大きな結晶）
      g.poly([x + 4, 0, -x - 4, 0, -x, h * 0.6, w * 0.3, h, -w * 0.3, h, x, h * 0.6]).fill({ color: c.base, alpha: 0.95 }).stroke({ width: 2, color: c.line });
      g.moveTo(0, 0).lineTo(0, h).moveTo(x, h * 0.6).lineTo(-x, h * 0.6).stroke({ width: 1, color: c.line, alpha: 0.5 });
      g.moveTo(x + 8, 4).lineTo(x + 14, h * 0.5).stroke({ width: 2, color: c.light, alpha: 0.6 });
      g.ellipse(0, 0, w / 2 - 4, 5).fill({ color: 0x000000, alpha: 0.5 });
      break;
    }
  }
}

/** ふた（下の辺が y = 0。開くときは上へ持ち上げて傾ける） */
export function drawVaultLid(g: Graphics, kind: VaultKind, c: VaultColors): void {
  const w = VAULT_W;
  const x = -w / 2;
  g.clear();
  switch (kind) {
    case 'db':
      g.ellipse(0, -2, w / 2, 7).fill({ color: c.base }).stroke({ width: 2, color: c.line });
      g.ellipse(0, -2, w / 2 - 10, 3).stroke({ width: 1, color: c.light, alpha: 0.5 });
      break;
    case 'chest':
      g.moveTo(x, 0).lineTo(x, -8).bezierCurveTo(x, -20, -x, -20, -x, -8).lineTo(-x, 0).closePath()
        .fill({ color: c.base }).stroke({ width: 2, color: c.line });
      for (const xx of [x + 10, -x - 10]) g.rect(xx - 3, -16, 6, 16).fill({ color: c.line, alpha: 0.55 });
      break;
    case 'safe':
      g.roundRect(x - 2, -7, w + 4, 8, 2).fill({ color: c.base }).stroke({ width: 2, color: c.line });
      break;
    case 'gem':
      g.poly([-14, 0, -8, -22, 0, -30, 8, -20, 14, 0]).fill({ color: c.base }).stroke({ width: 2, color: c.line });
      g.moveTo(0, -30).lineTo(0, 0).stroke({ width: 1, color: c.light, alpha: 0.6 });
      break;
  }
}

/** 錠（中心が y = 0） */
export function drawVaultLock(g: Graphics, c: VaultColors): void {
  g.clear();
  g.arc(0, -3, 5, Math.PI, 0).stroke({ width: 2.2, color: c.light });
  g.roundRect(-7, -3, 14, 11, 2).fill({ color: c.line }).stroke({ width: 1.5, color: c.light });
  g.circle(0, 2, 1.8).fill({ color: 0x000000, alpha: 0.7 });
}
