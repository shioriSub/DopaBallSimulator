/**
 * 大型DLC: 特殊ボール（隕石・パルサー・原始星）の描画。画像は使わず、線と図形で描く。
 * 使うところは、必ず `if (COSMIC_ENABLED)` の中に置く。
 */
import { Graphics } from 'pixi.js';
import { PULSAR_INTERVAL, PULSAR_WARN_SEC } from './config';
import type { StageSim } from './sim';

const METEOR_R = 10;
const PROTO_R = 9;
/** 原始星の軌跡の長さ（フレーム数） */
const PROTO_TRAIL = 22;
const METEOR_TRAIL = 14;

/** 色相（0〜1）から色を作る（原始星のカラフルな軌跡） */
function hue(h: number): number {
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return Math.round(255 * (1 - Math.max(0, Math.min(1, Math.min(k, 4 - k)))));
  };
  return (f(5) << 16) | (f(3) << 8) | f(1);
}

export class SpecialView {
  readonly g = new Graphics();
  private protoHist: { x: number; y: number }[] = [];
  private meteorHist: { x: number; y: number }[] = [];
  private time = 0;

  reset(): void {
    this.protoHist = [];
    this.meteorHist = [];
    this.g.clear();
  }

  draw(sim: StageSim, dt: number): void {
    this.time += dt;
    const g = this.g;
    g.clear();
    const sp = sim.specials;
    const layerY = sim.layers[Math.min(sim.cur, sim.layers.length - 1)]?.y ?? 0;

    // パルサー: 中心の円と、それを囲む2つの楕円がゆらゆら動く
    if (sp.pulsar) {
      const p = sp.pulsar;
      const t = this.time;
      // 発射の予告: 下に横長の楕円が3つ、上から順に出る（下ほど小さい。大きい状態から縮んで決まった大きさになる）
      const warn = (p.t - (PULSAR_INTERVAL - PULSAR_WARN_SEC)) / PULSAR_WARN_SEC;
      if (warn > 0) {
        for (let i = 0; i < 3; i++) {
          const k = Math.max(0, Math.min(1, (warn - i / 3) * 3));
          if (k <= 0) continue;
          const w = [26, 18, 11][i] * (1 + (1 - k) * 0.8);
          g.ellipse(p.x, p.y + 24 + i * 13, w, w * 0.22).fill({ color: 0x8fb8ff, alpha: 0.55 * k });
        }
      }
      for (let i = 0; i < 2; i++) {
        const a = Math.sin(t * (1.3 + i * 0.4) + i * 2) * 0.5 + (i === 0 ? 0.5 : -0.5);
        this.tiltedEllipse(p.x, p.y, 24 - i * 4, 6, a);
        g.stroke({ width: 1.5, color: 0xbcd6ff, alpha: 0.85 });
      }
      g.circle(p.x, p.y, 7 + Math.sin(t * 6) * 0.8).fill({ color: 0xe6f0ff });
      g.circle(p.x, p.y, 12).fill({ color: 0x8fb8ff, alpha: 0.25 });
    }
    // 弾とレーザー
    for (const b of sp.bullets) {
      g.rect(b.x - 1, b.y - 9, 2, 9).fill({ color: 0x8fb8ff, alpha: 0.5 });
      g.circle(b.x, b.y, 2.4).fill({ color: 0xffffff });
    }
    if (sp.laser) {
      const a = 1 - sp.laser.t / 0.4;
      g.rect(sp.laser.x - 9, sp.laser.y, 18, layerY - sp.laser.y).fill({ color: 0x8fb8ff, alpha: 0.45 * a });
      g.rect(sp.laser.x - 3, sp.laser.y, 6, layerY - sp.laser.y).fill({ color: 0xffffff, alpha: 0.9 * a });
    }

    // 隕石: 急降下中は、お尻から炎のような軌跡を出す
    if (sp.meteor) {
      const m = sp.meteor;
      this.push(this.meteorHist, m, m.dive ? METEOR_TRAIL : 0);
      this.meteorHist.forEach((h, i) => {
        const k = (i + 1) / this.meteorHist.length;
        g.circle(h.x + (Math.random() - 0.5) * 3, h.y, METEOR_R * (0.3 + 0.7 * k)).fill({ color: k > 0.6 ? 0xffd166 : 0xff5a2e, alpha: 0.45 * k });
      });
      g.circle(m.x, m.y, METEOR_R + 4).fill({ color: 0xff8f3f, alpha: 0.25 });
      g.circle(m.x, m.y, METEOR_R).fill({ color: 0x5a2a16 }).stroke({ width: 2, color: 0xff8f3f });
      g.circle(m.x - 3, m.y - 2, 2.5).fill({ color: 0x2a140a });
      g.circle(m.x + 3, m.y + 3, 1.8).fill({ color: 0x2a140a });
    } else this.meteorHist = [];

    // 原始星: 星の形。通った跡にカラフルな軌跡
    if (sp.proto) {
      const b = sp.proto;
      this.push(this.protoHist, b, PROTO_TRAIL);
      this.protoHist.forEach((h, i) => {
        const k = (i + 1) / this.protoHist.length;
        g.circle(h.x, h.y, 2 + 4 * k).fill({ color: hue((this.time * 0.6 + i * 0.05) % 1), alpha: 0.55 * k });
      });
      const pts: number[] = [];
      const rot = this.time * 3;
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? PROTO_R : PROTO_R * 0.45;
        const a = rot + (i * Math.PI) / 5;
        pts.push(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r);
      }
      g.circle(b.x, b.y, PROTO_R + 5).fill({ color: 0xffd166, alpha: 0.2 });
      g.poly(pts).fill({ color: 0xfff2b3 }).stroke({ width: 1.5, color: 0xffd166 });
    } else this.protoHist = [];
  }

  private push(list: { x: number; y: number }[], p: { x: number; y: number }, max: number): void {
    // 層をまたいでワープしたら（新しいステージなど）、軌跡を切る
    const last = list[list.length - 1];
    if (last && Math.abs(last.y - p.y) > 200) list.length = 0;
    list.push({ x: p.x, y: p.y });
    while (list.length > max) list.shift();
  }

  /** 傾けた楕円の線（パルサーのまわりの輪） */
  private tiltedEllipse(cx: number, cy: number, rx: number, ry: number, angle: number): void {
    const pts: number[] = [];
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    for (let i = 0; i < 28; i++) {
      const t = (i / 28) * Math.PI * 2;
      const x = Math.cos(t) * rx;
      const y = Math.sin(t) * ry;
      pts.push(cx + x * c - y * s, cy + x * s + y * c);
    }
    this.g.poly(pts, true);
  }
}
