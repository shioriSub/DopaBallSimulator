/**
 * ボールのエリアの描画（PixiJS）。
 * 計算は StageSim が行い、ここでは見た目と演出だけを担当する。
 */
import { bodyFont } from './i18n';
import { Container, Graphics, Sprite, Text, Texture, TilingSprite } from 'pixi.js';
import { BALL_R, FIELD_H, FIELD_W, LAYER_THICK } from './config';
import { formatNum } from './format';
import { hpRatio, type StageSim } from './sim';
import { mixColor } from './zone';

export interface FxSettings {
  shake: boolean;
  flash: boolean;
  shards: boolean;
}

interface Particle {
  s: Sprite;
  vx: number;
  vy: number;
  life: number;
  decay: number;
  g: number;
}

/** ガラスの破片（回りながら落ちる） */
interface Shard {
  s: Sprite;
  vx: number;
  vy: number;
  vr: number;
  life: number;
  decay: number;
}

interface Ring {
  s: Sprite;
  life: number;
}

interface Popup {
  t: Text;
  life: number;
  vy: number;
  screen: boolean;
}

const MAX_PARTICLES = 700;
/** ガラスの破片の上限（画面に同時に出る数） */
const MAX_SHARDS = 220;
/** 層1枚を壊したときの破片の数 */
const SHARDS_PER_BREAK = 26;
/**
 * 破片を出せる量（短い間に何枚も壊れたときに、1枚あたりの破片を減らすため）。
 * 1秒に SHARD_REFILL 個ずつ、SHARD_BUDGET 個まで戻る
 */
const SHARD_BUDGET = 90;
const SHARD_REFILL = 70;
const FONT = `Orbitron, ${bodyFont()}, sans-serif`;

export class FieldRenderer {
  readonly root = new Container();
  private readonly world = new Container();
  private readonly grid: TilingSprite;
  private readonly layerBox = new Container();
  private layerGfx: Graphics[] = [];
  private layerText: Text[] = [];
  private layerLabel: Text[] = [];
  private readonly ballBox = new Container();
  private balls: Sprite[] = [];
  private readonly fxBox = new Container();
  private particles: Particle[] = [];
  private rings: Ring[] = [];
  private shards: Shard[] = [];
  private shardBudget = SHARD_BUDGET;

  private popups: Popup[] = [];
  private readonly screenBox = new Container();
  private readonly flashG = new Graphics();
  private readonly danger: Sprite;

  private readonly dotTex: Texture;
  private readonly ballTex: Texture;
  private readonly ringTex: Texture;
  private readonly shardTex: Texture[];

  private camY = 0;
  private shake = 0;
  private flash = 0;
  private hitGlow: number[] = [];
  private accent = 0x3fe0ff;
  private targetAccent = 0x3fe0ff;
  private time = 0;

  constructor(private readonly settings: () => FxSettings) {
    this.dotTex = Texture.from(makeGlow(16, 0.35));
    this.ballTex = Texture.from(makeGlow(24, 0.22));
    this.ringTex = Texture.from(makeRing(128));
    this.shardTex = [0, 1, 2, 3].map((k) => Texture.from(makeShard(k)));
    this.grid = new TilingSprite({ texture: Texture.from(makeGrid()), width: FIELD_W, height: FIELD_H });
    this.grid.alpha = 0.9;
    this.danger = new Sprite(Texture.from(makeVignette()));
    this.danger.width = FIELD_W;
    this.danger.height = FIELD_H;
    this.danger.alpha = 0;

    const bg = new Graphics().rect(0, 0, FIELD_W, FIELD_H).fill({ color: 0x020611 });
    const content = new Container();
    content.addChild(bg, this.grid, this.world, this.screenBox);
    this.world.addChild(this.layerBox, this.fxBox, this.ballBox);
    this.screenBox.addChild(this.danger, this.flashG);
    // はみ出した演出（揺れなど）を切り取る
    const maskG = new Graphics().rect(0, 0, FIELD_W, FIELD_H).fill({ color: 0xffffff });
    content.mask = maskG;
    this.root.addChild(content, maskG);
  }

  setAccent(color: number, immediate = false): void {
    this.targetAccent = color;
    if (immediate) this.accent = color;
  }

  /** 新しいステージを始めるとき */
  reset(sim: StageSim): void {
    for (const g of this.layerGfx) g.destroy();
    for (const t of this.layerText) t.destroy();
    for (const t of this.layerLabel) t.destroy();
    this.layerGfx = [];
    this.layerText = [];
    this.layerLabel = [];
    this.hitGlow = [];
    sim.layers.forEach((_, i) => {
      const g = new Graphics();
      const t = new Text({ text: '', style: { fontFamily: FONT, fontSize: 12, fontWeight: '700', fill: 0xffffff } });
      t.anchor.set(0.5);
      const label = new Text({
        text: `FW-${String(i + 1).padStart(2, '0')}`,
        style: { fontFamily: FONT, fontSize: 8, fontWeight: '700', fill: 0xd6ecff },
      });
      label.anchor.set(0, 0.5);
      label.alpha = 0.6;
      this.layerBox.addChild(g, t, label);
      this.layerGfx.push(g);
      this.layerText.push(t);
      this.layerLabel.push(label);
      this.hitGlow.push(0);
    });
    this.camY = 0;
  }

  /** 毎フレームの描画 */
  update(sim: StageSim, dt: number): void {
    this.time += dt;
    this.accent = mixColor(this.accent, this.targetAccent, Math.min(1, dt * 1.5));
    const accent = this.accent;
    const fx = this.settings();

    // カメラは今の層を追いかけて下へスクロールする
    const idx = Math.min(sim.cur, sim.layers.length - 1);
    const target = Math.max(0, sim.layers[idx].y - FIELD_H * 0.62);
    this.camY += (target - this.camY) * Math.min(1, dt * 4);
    const shake = fx.shake ? this.shake : 0;
    this.world.x = (Math.random() - 0.5) * shake;
    this.world.y = -this.camY + (Math.random() - 0.5) * shake;
    this.grid.tilePosition.y = -this.camY * 0.5;
    this.grid.tint = accent;
    this.shake *= Math.pow(0.002, dt);

    this.drawLayers(sim, accent, dt);
    this.drawBalls(sim, accent);
    this.updateFx(dt);

    // 逆探知が残り少ないときの赤い点滅（強い点滅は避け、ゆっくり脈打つ）
    const danger = sim.state === 'running' && sim.trace > 0.75 ? (sim.trace - 0.75) / 0.25 : 0;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 6);
    this.danger.alpha = danger * (0.35 + 0.35 * pulse);

    this.flashG.clear();
    if (fx.flash && this.flash > 0.01) {
      this.flashG.rect(0, 0, FIELD_W, FIELD_H).fill({ color: accent, alpha: this.flash * 0.22 });
    }
    this.flash *= Math.pow(0.02, dt);
  }

  private drawLayers(sim: StageSim, accent: number, dt: number): void {
    sim.layers.forEach((layer, i) => {
      const g = this.layerGfx[i];
      const t = this.layerText[i];
      const label = this.layerLabel[i];
      g.clear();
      const visible = layer.hp.gt(0) && layer.y > this.camY - 60 && layer.y < this.camY + FIELD_H + 40;
      g.visible = t.visible = label.visible = visible;
      if (!visible) return;
      const active = i === sim.cur;
      const hit = this.hitGlow[i];
      this.hitGlow[i] = hit * Math.pow(0.0005, dt);
      const ratio = hpRatio(layer);
      const y = layer.y;
      const a = active ? 1 : 0.45;

      g.rect(0, y, FIELD_W, LAYER_THICK).fill({ color: 0x0b1a3a, alpha: 0.9 * a });
      // 残り耐久値（中央から左右に縮む）
      const w = FIELD_W * ratio;
      g.rect((FIELD_W - w) / 2, y, w, LAYER_THICK).fill({ color: accent, alpha: (active ? 0.32 + hit * 0.45 : 0.14) });
      // 斜めの模様
      for (let x = -LAYER_THICK; x < FIELD_W; x += 18) {
        g.moveTo(x, y + LAYER_THICK - 3).lineTo(x + LAYER_THICK - 6, y + 3);
      }
      g.stroke({ width: 1, color: 0xd6ecff, alpha: 0.08 * a });
      g.moveTo(0, y + 0.5).lineTo(FIELD_W, y + 0.5);
      g.moveTo(0, y + LAYER_THICK - 0.5).lineTo(FIELD_W, y + LAYER_THICK - 0.5);
      g.stroke({ width: active ? 2 : 1, color: hit > 0.4 ? 0xffffff : accent, alpha: a });
      if (active) {
        // 上面の光
        g.rect(0, y - 6, FIELD_W, 6).fill({ color: accent, alpha: 0.08 + hit * 0.25 });
      }

      t.text = formatNum(layer.hp.ceil());
      t.position.set(FIELD_W / 2, y + LAYER_THICK / 2 + 1);
      t.alpha = a;
      label.position.set(6, y + LAYER_THICK / 2 + 1);
      label.alpha = 0.6 * a;
    });
  }

  private drawBalls(sim: StageSim, accent: number): void {
    const n = sim.balls.length;
    while (this.balls.length < n) {
      const s = new Sprite(this.ballTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      this.ballBox.addChild(s);
      this.balls.push(s);
    }
    const tint = mixColor(accent, 0xffffff, 0.55);
    const size = (BALL_R * 2 * 24) / 10;
    for (let i = 0; i < this.balls.length; i++) {
      const s = this.balls[i];
      if (i >= n) { s.visible = false; continue; }
      const b = sim.balls[i];
      s.visible = true;
      s.position.set(b.x, b.y);
      s.width = s.height = size;
      s.tint = tint;
    }
  }

  /** ボールが層に当たったときの火花 */
  onHits(xs: number[], y: number): void {
    const n = Math.min(xs.length, 10);
    for (let i = 0; i < n; i++) {
      this.spawn(xs[i], y, (Math.random() - 0.5) * 140, -40 - Math.random() * 120, 3.5, 300, this.accent);
    }
  }

  markHit(index: number): void {
    if (this.hitGlow[index] !== undefined) this.hitGlow[index] = 1;
  }

  /** 層を壊したとき */
  onBreak(y: number, data: string, big: boolean): void {
    for (let x = 6; x < FIELD_W; x += 9) {
      const white = Math.random() < 0.4;
      this.spawn(x, y + LAYER_THICK / 2, (Math.random() - 0.5) * 200, -80 - Math.random() * 260,
        white ? 4 : 5, 420, white ? 0xffffff : this.accent, 1.2 + Math.random() * 0.8);
    }
    this.breakGlass(y, big);
    this.ring(FIELD_W / 2, y + LAYER_THICK / 2, big ? 2.6 : 1.6);
    this.shake = Math.max(this.shake, big ? 12 : 6);
    this.flash = Math.max(this.flash, big ? 1 : 0.55);
    this.popup('BREACH!', FIELD_W / 2, y - 18, 18, 0.9, false);
    this.popup(`+${data}`, FIELD_W / 2, y + 44, 12, 0.9, false, 0x9fffd8);
  }

  /** DOPA RUSH が始まったとき */
  onRushStart(): void {
    this.flash = 1;
    this.shake = Math.max(this.shake, 10);
    this.popup('DOPA RUSH!', FIELD_W / 2, FIELD_H * 0.36, 30, 1.6, true, 0xffd23f);
    this.popup('BACKDOOR OPEN', FIELD_W / 2, FIELD_H * 0.36 + 36, 13, 1.6, true, 0xfff2b3);
  }

  onClear(bonus: string): void {
    this.flash = 1;
    this.shake = 14;
    this.popup('STAGE CLEAR', FIELD_W / 2, FIELD_H * 0.4, 30, 1.8, true);
    this.popup(`BONUS +${bonus}`, FIELD_W / 2, FIELD_H * 0.4 + 40, 15, 1.8, true, 0x9fffd8);
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 120 + Math.random() * 380;
      this.spawn(FIELD_W / 2, this.camY + FIELD_H * 0.4, Math.cos(a) * sp, Math.sin(a) * sp, 5, 120,
        Math.random() < 0.5 ? 0xffffff : this.accent, 1.5);
    }
  }

  onFail(reason: string): void {
    this.shake = 10;
    this.popup('CONNECTION LOST', FIELD_W / 2, FIELD_H * 0.42, 24, 2, true, 0xff4d6d);
    this.popup(reason, FIELD_W / 2, FIELD_H * 0.42 + 34, 12, 2, true, 0xffb3c1);
  }

  private spawn(x: number, y: number, vx: number, vy: number, size: number, g: number, color: number, life = 0.7): void {
    let p: Particle | undefined;
    if (this.particles.length < MAX_PARTICLES) {
      const s = new Sprite(this.dotTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      this.fxBox.addChild(s);
      p = { s, vx, vy, life: 0, decay: 1, g };
      this.particles.push(p);
    } else {
      // 一番古いものを使い回す
      p = this.particles.reduce((m, q) => (q.life < m.life ? q : m));
    }
    p.s.visible = true;
    p.s.position.set(x, y);
    p.s.width = p.s.height = size * 2;
    p.s.tint = color;
    p.vx = vx;
    p.vy = vy;
    p.g = g;
    p.life = 1;
    p.decay = 1 / life;
  }

  /**
   * ガラスの破片を飛び散らせる。数は SHARDS_PER_BREAK まで。短い間に何枚も壊れたら減らす（shardBudget）。
   * 画面に同時に出る数は MAX_SHARDS まで（超えたら一番古いものを使い回す）
   */
  private breakGlass(y: number, big: boolean): void {
    if (!this.settings().shards) return;
    const n = Math.min(Math.floor(this.shardBudget), big ? SHARDS_PER_BREAK * 2 : SHARDS_PER_BREAK);
    this.shardBudget -= n;
    const color = mixColor(this.accent, 0xffffff, 0.55);
    for (let i = 0; i < n; i++) {
      let p: Shard | undefined;
      if (this.shards.length < MAX_SHARDS) {
        const s = new Sprite(this.shardTex[i % this.shardTex.length]);
        s.anchor.set(0.5);
        this.fxBox.addChild(s);
        p = { s, vx: 0, vy: 0, vr: 0, life: 0, decay: 1 };
        this.shards.push(p);
      } else {
        p = this.shards.reduce((m, q) => (q.life < m.life ? q : m));
      }
      const x = ((i + Math.random()) / n) * FIELD_W;
      const size = 6 + Math.random() * (big ? 16 : 11);
      p.s.texture = this.shardTex[Math.floor(Math.random() * this.shardTex.length)];
      p.s.visible = true;
      p.s.position.set(x, y + Math.random() * LAYER_THICK);
      p.s.width = size;
      p.s.height = size * (0.6 + Math.random() * 0.8);
      p.s.rotation = Math.random() * Math.PI * 2;
      p.s.tint = Math.random() < 0.35 ? 0xffffff : color;
      // 中央から外へ、上へはじけてから落ちる
      p.vx = (x - FIELD_W / 2) * (0.6 + Math.random()) + (Math.random() - 0.5) * 160;
      p.vy = -60 - Math.random() * (big ? 320 : 220);
      p.vr = (Math.random() - 0.5) * 18;
      p.life = 1;
      p.decay = 1 / (0.9 + Math.random() * 0.7);
    }
  }

  private ring(x: number, y: number, scale: number): void {
    let r = this.rings.find((q) => q.life <= 0);
    if (!r) {
      const s = new Sprite(this.ringTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      this.fxBox.addChild(s);
      r = { s, life: 0 };
      this.rings.push(r);
    }
    r.life = 1;
    r.s.position.set(x, y);
    r.s.scale.set(0.2);
    r.s.tint = this.accent;
    r.s.visible = true;
    (r.s as Sprite & { maxScale?: number }).maxScale = scale;
  }

  private popup(text: string, x: number, y: number, size: number, life: number, screen: boolean, color = 0xffffff): void {
    let p = this.popups.find((q) => q.life <= 0);
    if (!p) {
      const t = new Text({
        text,
        style: {
          fontFamily: FONT, fontSize: size, fontWeight: '900', fill: 0xffffff,
          dropShadow: { color: 0x3fe0ff, blur: 10, distance: 0, alpha: 0.9, angle: 0 },
        },
      });
      t.anchor.set(0.5);
      p = { t, life: 0, vy: 0, screen };
      this.popups.push(p);
    }
    p.t.text = text;
    p.t.style.fontSize = size;
    p.t.style.fill = color;
    p.t.position.set(x, screen ? y : y);
    p.t.visible = true;
    p.life = life;
    p.vy = screen ? -6 : -30;
    p.screen = screen;
    (screen ? this.screenBox : this.fxBox).addChild(p.t);
  }

  private updateFx(dt: number): void {
    this.shardBudget = Math.min(SHARD_BUDGET, this.shardBudget + SHARD_REFILL * dt);
    for (const p of this.shards) {
      if (p.life <= 0) continue;
      p.vy += 900 * dt;
      p.vx *= Math.pow(0.35, dt);
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      p.s.rotation += p.vr * dt;
      p.life -= p.decay * dt;
      // ガラスのきらめき（回転に合わせて明るさが揺れる）
      p.s.alpha = Math.max(0, Math.min(1, p.life * 1.6)) * (0.55 + 0.45 * Math.abs(Math.sin(p.s.rotation * 2)));
      if (p.life <= 0) p.s.visible = false;
    }
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.vy += p.g * dt;
      p.vx *= Math.pow(0.2, dt);
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      p.life -= p.decay * dt;
      p.s.alpha = Math.max(0, p.life);
      if (p.life <= 0) p.s.visible = false;
    }
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt * 2.2;
      const max = (r.s as Sprite & { maxScale?: number }).maxScale ?? 2;
      r.s.scale.set(0.2 + (1 - Math.max(0, r.life)) * max);
      r.s.alpha = Math.max(0, r.life);
      if (r.life <= 0) r.s.visible = false;
    }
    for (const p of this.popups) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.t.y += p.vy * dt;
      p.t.alpha = Math.min(1, p.life * 2);
      const pop = Math.min(1, (p.life + 0.001) * 6);
      p.t.scale.set(p.screen ? 1 + (1 - pop) * 0.1 : 1);
      if (p.life <= 0) p.t.visible = false;
    }
  }
}

/* ---------- テクスチャ（画像ファイルを使わずにその場で作る） ---------- */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** 中心が白く、外側がぼんやり光る丸 */
function makeGlow(size: number, core: number): HTMLCanvasElement {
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

function makeRing(size: number): HTMLCanvasElement {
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

/** 背景の方眼（白で描き、差し色で色を付ける） */
function makeGrid(): HTMLCanvasElement {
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
function makeShard(k: number): HTMLCanvasElement {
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

/** 画面の縁が赤くなる警報用の影 */
function makeVignette(): HTMLCanvasElement {
  const [c, ctx] = canvas(180, 320);
  const g = ctx.createRadialGradient(90, 160, 60, 90, 160, 200);
  g.addColorStop(0, 'rgba(255,40,80,0)');
  g.addColorStop(1, 'rgba(255,40,80,0.9)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 180, 320);
  return c;
}
