/**
 * ボールのエリアの描画（PixiJS）。
 * 計算は StageSim が行い、ここでは見た目と演出だけを担当する。
 * 色・テクスチャ・演出の文字はテーマ（themes/）から読む。逆探知の警告と耐久値の数字はテーマで変えない。
 */
import { bodyFont } from './i18n';
import { Container, Graphics, Sprite, Text, Texture, TilingSprite } from 'pixi.js';
import { BALL_R, FIELD_H, FIELD_W, LAYER_THICK } from './config';
import { formatNum } from './format';
import { hpRatio, type StageSim } from './sim';
import { canvas } from './themes/textures';
import type { ThemePack, VisualSkin } from './themes/types';
import { drawVaultBody, drawVaultLid, drawVaultLock, VAULT_H, VAULT_W, type VaultColors } from './vault';
import { mixColor } from './zone';
import { COSMIC_ENABLED } from './features';
import { SpecialView } from './render-special';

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
/** 最後のファイアウォールの下の辺から、保管庫の口までの間 */
const VAULT_GAP = 34;
/** 吸い込まれたあとに流れ出す、伏せ字の個人情報（# は数字に置き換える） */
const LEAKS = [
  'NAME: ●●●● ●●●', 'TEL: 090-●●●●-####', 'CARD: ●●●● ●●●● ●●●● ####', 'MAIL: ●●●●●@●●●.com',
  'PASS: ********', 'ADDR: ●●-●●-##', 'ID: #######', 'BIRTH: 19##/●●/●●',
];

/** 流れ出す個人情報の文字（保管庫の口から、画面の右上の所持データのほうへ飛ぶ） */
interface Leak {
  t: Text;
  x0: number;
  y0: number;
  /** 飛び始めるまで・飛ぶ時間（秒） */
  wait: number;
  dur: number;
  age: number;
  done: boolean;
}

/** クリアの演出の進み具合（dur 秒で、錠が外れる → ボールが吸い込まれる → 個人情報が流れ出す） */
interface ClearFx {
  t: number;
  dur: number;
  opened: boolean;
}

/** テーマごとのテクスチャ（一度作ったら使い回す） */
interface ThemeTextures {
  dot: Texture;
  ball: Texture;
  ring: Texture;
  grid: Texture;
  shards: Texture[];
}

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
  /**
   * ボールの軌跡（テーマに trail があるときだけ描く）。ボールごとに、外側の光と内側の芯の2本の細長いスプライトを、
   * 少し前の位置から今の位置へ伸ばす（先へ行くほど薄くなるグラデーションの画像）。
   * 線を毎フレーム描き直すと 500 個で重いので、スプライトの向きと長さを変えるだけにしている
   */
  private readonly trailBox = new Container();
  private readonly trailTex: Texture;
  /** 光の粒の軌跡（trail.style が 'sparkle'）の、4方向に光る小さな星 */
  private readonly sparkleTex: Texture;
  /** 泡の軌跡（trail.style が 'bubble'）の、縁が光る小さな泡 */
  private readonly bubbleTex: Texture;
  /** ボールごとの軌跡のスプライト（線なら外側の光と芯の2本、光の粒なら trail.dots 個） */
  private trailSprites: Sprite[][] = [];
  /** 描いたフレームの数（光の粒の軌跡で、粒をその場に残すため） */
  private frameNo = 0;
  /** ボールごとの最近の位置 [x0, y0, x1, y1, …]（新しい順） */
  private trailHist: number[][] = [];
  private readonly fxBox = new Container();
  /** データの保管庫（最後のファイアウォールの下） */
  private readonly vaultBox = new Container();
  private readonly vaultGlow = new Graphics();
  private readonly vaultBody = new Graphics();
  private readonly vaultLid = new Graphics();
  private readonly vaultLock = new Graphics();
  private readonly vaultLabel: Text;
  /** 保管庫の口の y（ワールド座標）。ステージを始めるときに決める */
  private vaultY = 0;
  /** 保管庫を描いたときの色（変わったときだけ描き直す） */
  private vaultKey = '';
  private clearFx: ClearFx | null = null;
  private leaks: Leak[] = [];
  /** 流れ出した個人情報が所持データに届いたとき（画面の数字を光らせる） */
  onLeak: (() => void) | null = null;
  private particles: Particle[] = [];
  private rings: Ring[] = [];
  private shards: Shard[] = [];
  private shardBudget = SHARD_BUDGET;

  private popups: Popup[] = [];
  private readonly screenBox = new Container();
  private readonly flashG = new Graphics();
  private readonly danger: Sprite;
  private readonly bg = new Graphics();

  private skin: VisualSkin;
  private themeId = '';
  private readonly texCache = new Map<string, ThemeTextures>();
  private dotTex!: Texture;
  private ballTex!: Texture;
  private ringTex!: Texture;
  private shardTex!: Texture[];

  private camY = 0;
  /** 大型DLC: 特殊ボール */
  private readonly special = COSMIC_ENABLED ? new SpecialView() : null;
  private shake = 0;
  private flash = 0;
  private hitGlow: number[] = [];
  private accent = 0x3fe0ff;
  private targetAccent = 0x3fe0ff;
  private time = 0;

  constructor(private readonly settings: () => FxSettings, theme: ThemePack) {
    this.skin = theme.visual;
    this.grid = new TilingSprite({ texture: Texture.WHITE, width: FIELD_W, height: FIELD_H });
    this.danger = new Sprite(Texture.from(makeVignette()));
    this.danger.width = FIELD_W;
    this.danger.height = FIELD_H;
    this.danger.alpha = 0;
    this.trailTex = Texture.from(makeTrail());
    this.sparkleTex = Texture.from(makeSparkle());
    this.bubbleTex = Texture.from(makeBubble());
    this.setTheme(theme);

    const content = new Container();
    content.addChild(this.bg, this.grid, this.world, this.screenBox);
    this.vaultLabel = new Text({ text: 'CUSTOMER DATA', style: { fontFamily: FONT, fontSize: 8, fontWeight: '700', fill: 0xd6ecff } });
    this.vaultLabel.anchor.set(0.5, 0);
    this.vaultBox.addChild(this.vaultGlow, this.vaultBody, this.vaultLid, this.vaultLock, this.vaultLabel);
    this.world.addChild(this.layerBox, this.vaultBox, this.fxBox, this.trailBox, this.ballBox);
    if (this.special) this.world.addChild(this.special.g);
    this.screenBox.addChild(this.danger, this.flashG);
    // はみ出した演出（揺れなど）を切り取る
    const maskG = new Graphics().rect(0, 0, FIELD_W, FIELD_H).fill({ color: 0xffffff });
    content.mask = maskG;
    this.root.addChild(content, maskG);
  }

  /** テーマを切り替える（すぐに見た目が変わる。計算には影響しない） */
  setTheme(theme: ThemePack): void {
    if (theme.id === this.themeId) return;
    this.themeId = theme.id;
    const v = theme.visual;
    this.skin = v;
    let tex = this.texCache.get(theme.id);
    if (!tex) {
      tex = {
        dot: Texture.from(v.particle()),
        ball: Texture.from(v.ball()),
        ring: Texture.from(v.ring()),
        grid: Texture.from(v.grid()),
        shards: v.shards().map((c) => Texture.from(c)),
      };
      this.texCache.set(theme.id, tex);
    }
    this.dotTex = tex.dot;
    this.ballTex = tex.ball;
    this.ringTex = tex.ring;
    this.shardTex = tex.shards;
    this.grid.texture = tex.grid;
    this.grid.alpha = v.gridAlpha;
    this.bg.clear().rect(0, 0, FIELD_W, FIELD_H).fill({ color: v.bg });
    // もう出ているものも、新しいテクスチャに替える（破片は形が違うので消す）
    for (const s of this.balls) {
      s.texture = tex.ball;
      s.blendMode = v.ballBlend;
      s.rotation = 0;
      s.scale.set(1);
    }
    // 飛んでいる粒は前のテーマの色なので消す
    for (const p of this.particles) {
      p.s.texture = tex.dot;
      p.s.blendMode = v.particleBlend;
      p.life = 0;
      p.s.visible = false;
    }
    for (const r of this.rings) r.s.texture = tex.ring;
    for (const p of this.shards) {
      p.life = 0;
      p.s.visible = false;
    }
    this.vaultKey = '';
    this.trailHist = [];
    for (const list of this.trailSprites) for (const s of list) s.destroy();
    this.trailSprites = [];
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
    this.trailHist = [];
    this.special?.reset();
    // 保管庫は最後のファイアウォールの下に置き、錠をかけ直す
    const last = sim.layers[sim.layers.length - 1];
    this.vaultY = (last ? last.y : 0) + LAYER_THICK + VAULT_GAP;
    this.clearFx = null;
    for (const l of this.leaks) { l.done = true; l.t.visible = false; }
    this.ballBox.visible = this.trailBox.visible = true;
  }

  /** 毎フレームの描画 */
  update(sim: StageSim, dt: number): void {
    this.time += dt;
    this.accent = mixColor(this.accent, this.targetAccent, Math.min(1, dt * 1.5));
    const accent = this.accent;
    const fx = this.settings();

    // カメラは今の層を追いかけて下へスクロールする
    const idx = Math.min(sim.cur, sim.layers.length - 1);
    // クリアの演出の間は、保管庫が見えるように少しだけ下へ
    const lower = this.clearFx ? 40 * Math.min(1, this.clearFx.t / (this.clearFx.dur * 0.3)) : 0;
    const target = Math.max(0, sim.layers[idx].y - FIELD_H * 0.62 + lower);
    this.camY += (target - this.camY) * Math.min(1, dt * 4);
    const shake = fx.shake ? this.shake : 0;
    this.world.x = (Math.random() - 0.5) * shake;
    this.world.y = -this.camY + (Math.random() - 0.5) * shake;
    this.grid.tilePosition.y = -this.camY * 0.5;
    this.grid.tint = accent;
    this.shake *= Math.pow(0.002, dt);

    this.drawLayers(sim, accent, dt);
    if (this.clearFx) this.clearFx.t += dt;
    this.drawVault(accent);
    this.drawTrails(sim);
    this.drawBalls(sim, accent);
    if (this.special) {
      // クリアの演出の間は、特殊ボールを隠す
      this.special.g.visible = !this.clearFx;
      this.special.draw(sim, dt);
    }
    this.updateClear(dt);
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

      g.rect(0, y, FIELD_W, LAYER_THICK).fill({ color: this.skin.layerBase, alpha: 0.9 * a });
      // 残り耐久値（中央から左右に縮む）
      const w = FIELD_W * ratio;
      g.rect((FIELD_W - w) / 2, y, w, LAYER_THICK).fill({ color: accent, alpha: (active ? 0.32 + hit * 0.45 : 0.14) });
      // 斜めの模様
      for (let x = -LAYER_THICK; x < FIELD_W; x += 18) {
        g.moveTo(x, y + LAYER_THICK - 3).lineTo(x + LAYER_THICK - 6, y + 3);
      }
      g.stroke({ width: 1, color: this.skin.layerStripe, alpha: 0.08 * a });
      g.moveTo(0, y + 0.5).lineTo(FIELD_W, y + 0.5);
      g.moveTo(0, y + LAYER_THICK - 0.5).lineTo(FIELD_W, y + LAYER_THICK - 0.5);
      g.stroke({ width: active ? 2 : 1, color: hit > 0.4 ? this.skin.fx.light : accent, alpha: a });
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
      s.blendMode = this.skin.ballBlend;
      this.ballBox.addChild(s);
      this.balls.push(s);
    }
    const tint = this.skin.ballTint(accent);
    const size = (BALL_R * 2 * 24) / 10;
    const animate = this.skin.animateBall;
    const fx = this.clearFx;
    for (let i = 0; i < this.balls.length; i++) {
      const s = this.balls[i];
      if (i >= n) { s.visible = false; continue; }
      const b = sim.balls[i];
      s.visible = true;
      s.position.set(b.x, b.y);
      s.width = s.height = size;
      s.tint = tint;
      if (animate) animate(s, i, this.time);
      if (!fx) continue;
      // クリアの演出: ボールが保管庫の口へ吸い込まれる（ボールごとに少しずつ遅らせ、渦を巻くように曲げる）
      const delay = ((i * 0.6180339) % 1) * 0.3;
      const k = Math.max(0, Math.min(1, (fx.t / fx.dur - 0.12 - delay) / 0.38));
      if (k >= 1) { s.visible = false; continue; }
      const e = k * k * (3 - 2 * k);
      const mx = FIELD_W / 2;
      const my = this.vaultY;
      const swirl = Math.sin(e * Math.PI) * 26 * (i % 2 === 0 ? 1 : -1);
      s.position.set(b.x + (mx - b.x) * e + swirl, b.y + (my - b.y) * e);
      s.width = s.height = size * (1 - 0.75 * e);
    }
  }

  /**
   * ボールの軌跡。ワープしたボール（新しいステージや番号の入れ替わり）は、その手前までしか描かない。
   * - 線（style 'line'）: 外側の光（glow 色）は trail.length フレーム前から、内側の芯（core 色）はその半分から、今の位置まで伸ばす
   * - 光の粒（style 'sparkle'）: 通った場所に小さな星を置いていき、その場でまたたきながら薄く小さくなって消える。
   *   粒は trail.length フレームの間に trail.dots 個。色は core と glow を交互に
   * - 泡（style 'bubble'）: 通った場所に小さな泡を置いていき、泡は左右に揺れながらゆっくり浮かび、少しふくらんで消える
   */
  private drawTrails(sim: StageSim): void {
    // 吸い込まれている間は、止まった位置の軌跡を出さない
    this.trailBox.visible = !this.clearFx;
    const tr = this.skin.trail;
    const n = tr ? sim.balls.length : 0;
    this.frameNo++;
    if (this.trailHist.length > n) this.trailHist.length = n;
    const bubble = tr?.style === 'bubble';
    const sparkle = tr?.style === 'sparkle' || bubble;
    const per = !tr ? 0 : sparkle ? Math.max(1, tr.dots ?? 3) : 2;
    while (this.trailSprites.length < n) {
      const list: Sprite[] = [];
      for (let k = 0; k < per; k++) {
        const s = new Sprite(bubble ? this.bubbleTex : sparkle ? this.sparkleTex : this.trailTex);
        if (sparkle) s.anchor.set(0.5);
        else s.anchor.set(1, 0.5);
        s.blendMode = bubble ? 'normal' : 'add';
        this.trailBox.addChild(s);
        list.push(s);
      }
      this.trailSprites.push(list);
    }
    for (let i = n; i < this.trailSprites.length; i++) for (const s of this.trailSprites[i]) s.visible = false;
    if (!tr) return;
    const keep = (tr.length + 1) * 2;
    const half = Math.max(1, Math.ceil(tr.length / 2));
    // 光の粒: step フレームごとに1つ置く。いちばん新しい粒は (frameNo % step) フレーム前の位置
    const step = Math.max(1, Math.round(tr.length / per));
    for (let i = 0; i < n; i++) {
      const b = sim.balls[i];
      const h = (this.trailHist[i] ??= []);
      // 前の位置から大きく離れていたらワープなので、軌跡をやり直す
      if (h.length >= 2) {
        const dx = b.x - h[0];
        const dy = b.y - h[1];
        if (dx * dx + dy * dy > 60 * 60) h.length = 0;
      }
      h.unshift(b.x, b.y);
      if (h.length > keep) h.length = keep;
      const list = this.trailSprites[i];
      if (!sparkle) {
        this.placeTrail(list[0], h, tr.length, tr.width * 3, tr.glow, tr.alpha * 0.35);
        this.placeTrail(list[1], h, half, tr.width, tr.core, tr.alpha);
        continue;
      }
      const offset = (this.frameNo + i) % step;
      for (let k = 0; k < per; k++) {
        const s = list[k];
        const age = offset + k * step + 1;
        // ボールの光に隠れるほど新しい粒（3フレーム未満）と、記録より古い粒は出さない
        if (age < 3 || age * 2 + 1 >= h.length) { s.visible = false; continue; }
        const life = 1 - age / (tr.length + 1);
        const born = this.frameNo - age;
        // 光の粒は粒ごとに違う速さでまたたく。泡はまたたかない
        const tw = bubble ? 1 : 0.6 + 0.4 * Math.sin(this.time * 14 + i * 1.7 + born * 0.9);
        s.visible = true;
        // 粒ごとに少しだけ横へ散らす（置いたフレームで決まるので、その場から動かない）
        let jx = Math.sin(born * 12.9898 + i * 78.233) * 3;
        let jy = Math.cos(born * 4.1414 + i * 17.17) * 3;
        // 泡は左右に揺れながら浮かぶ
        if (bubble) {
          jx += Math.sin(this.time * 7 + born * 1.3 + i) * 1.5;
          jy -= age * 0.45;
        }
        s.position.set(h[age * 2] + jx, h[age * 2 + 1] + jy);
        // 光の粒は小さくなって消え、泡は少しふくらんで消える（大きさも粒ごとに少し変える）
        const vary = 0.75 + 0.5 * (0.5 + 0.5 * Math.sin(born * 7.31 + i * 3.7));
        const size = tr.width * vary * (bubble ? 0.6 + 0.4 * (1 - life) : 0.5 + 0.5 * life);
        s.width = s.height = size;
        s.rotation = 0;
        s.tint = born % 2 === 0 ? tr.core : tr.glow;
        s.alpha = tr.alpha * life * tw;
      }
    }
  }

  /** 軌跡のスプライトを、points フレーム前の位置から今の位置へ伸ばす */
  private placeTrail(s: Sprite, h: number[], points: number, width: number, color: number, alpha: number): void {
    const k = Math.min(points, h.length / 2 - 1) * 2;
    if (k < 2) { s.visible = false; return; }
    const dx = h[0] - h[k];
    const dy = h[1] - h[k + 1];
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1) { s.visible = false; return; }
    s.visible = true;
    s.position.set(h[0], h[1]);
    s.rotation = Math.atan2(dy, dx);
    s.width = len;
    s.height = width;
    s.tint = color;
    s.alpha = alpha;
  }

  /** ボールが層に当たったときの火花 */
  onHits(xs: number[], y: number): void {
    const f = this.skin.fx;
    const n = Math.min(xs.length, Math.round(10 * f.hitCount));
    for (let i = 0; i < n; i++) {
      // 二色のテーマ（サイバーパンクのシアンとマゼンタなど）は、light の色も混ぜる
      const color = f.hitLightRatio > 0 && Math.random() < f.hitLightRatio ? f.light : this.accent;
      this.spawn(xs[i], y, (Math.random() - 0.5) * 140, -40 - Math.random() * 120, 3.5, 300, color);
    }
  }

  markHit(index: number): void {
    if (this.hitGlow[index] !== undefined) this.hitGlow[index] = 1;
  }

  /** 層を壊したとき */
  onBreak(y: number, data: string, big: boolean): void {
    const f = this.skin.fx;
    for (let x = 6; x < FIELD_W; x += 9 / f.burst) {
      const white = Math.random() < 0.4;
      this.spawn(x, y + LAYER_THICK / 2, (Math.random() - 0.5) * 200, -80 - Math.random() * 260,
        white ? 4 : 5, 420, white ? f.light : this.accent, 1.2 + Math.random() * 0.8);
    }
    this.breakGlass(y, big);
    if (f.ring > 0) this.ring(FIELD_W / 2, y + LAYER_THICK / 2, (big ? 2.6 : 1.6) * f.ring);
    this.shake = Math.max(this.shake, (big ? 12 : 6) * f.shake);
    this.flash = Math.max(this.flash, (big ? 1 : 0.55) * f.flash);
    this.popup(this.skin.labels.breach, FIELD_W / 2, y - 18, 18, 0.9, false);
    this.popup(`+${data}`, FIELD_W / 2, y + 44, 12, 0.9, false, 0x9fffd8);
  }

  /** DOPA RUSH が始まったとき */
  onRushStart(): void {
    const f = this.skin.fx;
    this.flash = f.flash;
    this.shake = Math.max(this.shake, 10 * f.shake);
    this.popup(this.skin.labels.rush, FIELD_W / 2, FIELD_H * 0.36, 30, 1.6, true, 0xffd23f);
    this.popup(this.skin.labels.rushSub, FIELD_W / 2, FIELD_H * 0.36 + 36, 13, 1.6, true, 0xfff2b3);
  }

  /**
   * ステージをクリアしたとき。seconds は次のステージまでの、この描画の時間（DOPA RUSH や Overclock で短くなる）。
   * 錠が外れて保管庫が開き、ボールが吸い込まれ、伏せ字の個人情報が所持データへ流れ出す。
   * 短いときは同じ流れを速くし、とても短いときは文字の代わりに光の粒だけを流す
   */
  onClear(bonus: string, seconds = 1.5): void {
    const f = this.skin.fx;
    this.flash = f.flash;
    this.shake = 14 * f.shake;
    this.popup(this.skin.labels.clear, FIELD_W / 2, FIELD_H * 0.3, 30, Math.max(0.6, seconds), true);
    this.popup(`BONUS +${bonus}`, FIELD_W / 2, FIELD_H * 0.3 + 40, 15, Math.max(0.6, seconds), true, 0x9fffd8);
    this.clearFx = { t: 0, dur: Math.max(0.05, seconds), opened: false };
  }

  /** 保管庫を描く（色が変わったときだけ描き直し、ふたと錠は開き具合に合わせて動かす） */
  private drawVault(accent: number): void {
    const y = this.vaultY;
    const visible = y > this.camY - 80 && y < this.camY + FIELD_H + 60;
    this.vaultBox.visible = visible;
    if (!visible) return;
    const kind = this.skin.vault ?? 'db';
    const c: VaultColors = { line: accent, base: this.skin.layerBase, light: this.skin.fx.light };
    const key = `${kind}:${c.line}:${c.base}:${c.light}`;
    if (key !== this.vaultKey) {
      this.vaultKey = key;
      drawVaultBody(this.vaultBody, kind, c);
      drawVaultLid(this.vaultLid, kind, c);
      drawVaultLock(this.vaultLock, c);
    }
    const fx = this.clearFx;
    // 開き具合（最初の 15% で開ききる）
    const open = fx ? Math.min(1, fx.t / (fx.dur * 0.15)) : 0;
    this.vaultBody.position.set(FIELD_W / 2, y);
    this.vaultLid.position.set(FIELD_W / 2 - open * 10, y - open * 16);
    this.vaultLid.rotation = -0.5 * open;
    this.vaultLid.alpha = 1 - open * 0.25;
    this.vaultLock.position.set(FIELD_W / 2, y + VAULT_H * 0.45 - open * 20);
    this.vaultLock.scale.set(1 + open * 0.6);
    this.vaultLock.alpha = 1 - open;
    this.vaultLabel.position.set(FIELD_W / 2, y + VAULT_H + 10);
    this.vaultLabel.style.fill = accent;
    this.vaultLabel.alpha = 0.7;
    // 口の光（閉じている間はかすかに脈打ち、開くと強く光る）
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 2.5);
    const glow = fx ? 0.35 + 0.65 * open * (1 - Math.min(1, Math.max(0, fx.t / fx.dur - 0.7) / 0.3)) : 0.12 + 0.08 * pulse;
    this.vaultGlow.clear();
    this.vaultGlow.ellipse(FIELD_W / 2, y, VAULT_W * 0.42, 9).fill({ color: this.skin.fx.light, alpha: glow * 0.6 });
    this.vaultGlow.ellipse(FIELD_W / 2, y, VAULT_W * 0.7, 18).fill({ color: accent, alpha: glow * 0.2 });
  }

  /** クリアの演出を進める（錠が外れた瞬間の火花、流れ出す個人情報） */
  private updateClear(dt: number): void {
    const fx = this.clearFx;
    const f = this.skin.fx;
    const mx = FIELD_W / 2;
    const my = this.vaultY;
    if (fx && !fx.opened) {
      fx.opened = true;
      this.ring(mx, my + VAULT_H * 0.45, 1.2 * Math.max(0.5, f.ring));
      for (let i = 0; i < Math.round(40 * f.burst); i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
        const sp = 140 + Math.random() * 260;
        this.spawn(mx, my, Math.cos(a) * sp, Math.sin(a) * sp, 4.5, 260, Math.random() < 0.5 ? f.light : this.accent, 1);
      }
      this.spawnLeaks(fx.dur);
    }
    // 所持データの数字（右上）へ向かう
    const tx = FIELD_W - 28;
    const ty = this.camY - 14;
    for (const l of this.leaks) {
      if (l.done) continue;
      l.age += dt;
      const k = (l.age - l.wait) / l.dur;
      if (k < 0) { l.t.visible = false; continue; }
      if (k >= 1) {
        l.done = true;
        l.t.visible = false;
        this.leakArrived();
        continue;
      }
      // 口から上へ噴き出し、右上へ曲がっていく
      const e = k * k;
      const up = Math.sin(Math.min(1, k * 1.6) * Math.PI / 2);
      l.t.visible = true;
      l.t.position.set(l.x0 + (tx - l.x0) * e, l.y0 + (ty - l.y0) * (0.55 * up + 0.45 * e));
      l.t.alpha = Math.min(1, k * 6) * (1 - Math.max(0, k - 0.8) / 0.2);
      l.t.scale.set(1 - 0.4 * e);
    }
    // 演出が終わっても、次のステージを始める（reset）までは clearFx を残す。
    // 消すと、吸い込んだボールが止まった位置にもう一度映ってしまう（演出の時間は待ち時間より少し短い）
  }

  /** 流れ出す個人情報を用意する。時間が短いときは数を減らし、とても短いときは光の粒だけにする */
  private spawnLeaks(dur: number): void {
    const n = dur >= 1.2 ? 5 : dur >= 0.6 ? 3 : dur >= 0.35 ? 1 : 0;
    const mx = FIELD_W / 2;
    const my = this.vaultY;
    if (n === 0) {
      // とても短い: 右上へ光の粒を飛ばすだけ（すぐ数字を光らせる）
      for (let i = 0; i < 14; i++) {
        const sp = 500 + Math.random() * 300;
        const a = Math.atan2(this.camY - my, FIELD_W - 28 - mx) + (Math.random() - 0.5) * 0.4;
        this.spawn(mx, my, Math.cos(a) * sp, Math.sin(a) * sp, 3.5, 0, this.skin.fx.light, 0.5);
      }
      this.leakArrived();
      return;
    }
    for (let i = 0; i < n; i++) {
      let l = this.leaks.find((q) => q.done);
      if (!l) {
        const t = new Text({ text: '', style: { fontFamily: FONT, fontSize: 10, fontWeight: '700', fill: 0x9fffd8 } });
        t.anchor.set(0.5);
        this.fxBox.addChild(t);
        l = { t, x0: 0, y0: 0, wait: 0, dur: 0, age: 0, done: true };
        this.leaks.push(l);
      }
      const src = LEAKS[Math.floor(Math.random() * LEAKS.length)];
      l.t.text = src.replace(/#/g, () => String(Math.floor(Math.random() * 10)));
      l.t.style.fill = i % 2 === 0 ? 0x9fffd8 : this.skin.fx.light;
      l.t.visible = false;
      l.x0 = mx + (Math.random() - 0.5) * 30;
      l.y0 = my - 4;
      // 吸い込みが半分ほど進んだころから、順に飛び出す（演出の時間の中で届くように）
      l.wait = dur * (0.35 + (0.3 * i) / n);
      l.dur = dur * 0.32;
      l.age = 0;
      l.done = false;
    }
  }

  private leakArrived(): void {
    this.onLeak?.();
  }

  onFail(reason: string): void {
    this.shake = 10 * this.skin.fx.shake;
    this.popup('CONNECTION LOST', FIELD_W / 2, FIELD_H * 0.42, 24, 2, true, 0xff4d6d);
    this.popup(reason, FIELD_W / 2, FIELD_H * 0.42 + 34, 12, 2, true, 0xffb3c1);
  }

  private spawn(x: number, y: number, vx: number, vy: number, size: number, g: number, color: number, life = 0.7): void {
    let p: Particle | undefined;
    if (this.particles.length < MAX_PARTICLES) {
      const s = new Sprite(this.dotTex);
      s.anchor.set(0.5);
      s.blendMode = this.skin.particleBlend;
      this.fxBox.addChild(s);
      p = { s, vx, vy, life: 0, decay: 1, g };
      this.particles.push(p);
    } else {
      // 一番古いものを使い回す
      p = this.particles.reduce((m, q) => (q.life < m.life ? q : m));
    }
    p.s.visible = true;
    const f = this.skin.fx;
    p.s.position.set(x, y);
    p.s.width = size * 2 * f.particleSize * f.particleAspect;
    p.s.height = size * 2 * f.particleSize;
    p.s.rotation = f.particleAlign ? Math.atan2(vy, vx) : f.particleSize === 1 ? 0 : Math.random() * Math.PI * 2;
    p.s.tint = color;
    p.vx = vx * f.speed;
    p.vy = vy * f.speed;
    p.g = g * f.gravity;
    p.life = 1;
    p.decay = 1 / life;
  }

  /**
   * ガラスの破片を飛び散らせる。数は SHARDS_PER_BREAK まで。短い間に何枚も壊れたら減らす（shardBudget）。
   * 画面に同時に出る数は MAX_SHARDS まで（超えたら一番古いものを使い回す）
   */
  private breakGlass(y: number, big: boolean): void {
    if (!this.settings().shards) return;
    const n = Math.min(Math.floor(this.shardBudget), Math.round((big ? SHARDS_PER_BREAK * 2 : SHARDS_PER_BREAK) * this.skin.fx.shardCount));
    this.shardBudget -= n;
    const color = this.skin.shardTint(this.accent);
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
      p.s.tint = Math.random() < 0.35 ? this.skin.fx.light : color;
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
          dropShadow: { color: this.skin.popupGlow, blur: 10, distance: 0, alpha: 0.9, angle: 0 },
        },
      });
      t.anchor.set(0.5);
      p = { t, life: 0, vy: 0, screen };
      this.popups.push(p);
    }
    p.t.text = text;
    // テーマを切り替えたあとに使い回すとき、光の色を合わせる
    const shadow = p.t.style.dropShadow;
    if (shadow && shadow.color !== this.skin.popupGlow) p.t.style.dropShadow = { ...shadow, color: this.skin.popupGlow };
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
    const glint = 0.45 * this.skin.fx.shardGlint;
    for (const p of this.shards) {
      if (p.life <= 0) continue;
      p.vy += 900 * dt;
      p.vx *= Math.pow(0.35, dt);
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      p.s.rotation += p.vr * dt;
      p.life -= p.decay * dt;
      // ガラスのきらめき（回転に合わせて明るさが揺れる）
      p.s.alpha = Math.max(0, Math.min(1, p.life * 1.6)) * (1 - glint * (1 - Math.abs(Math.sin(p.s.rotation * 2))));
      if (p.life <= 0) p.s.visible = false;
    }
    const align = this.skin.fx.particleAlign;
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.vy += p.g * dt;
      p.vx *= Math.pow(0.2, dt);
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      // 火花の向きを、飛んでいく向きに合わせる
      if (align) p.s.rotation = Math.atan2(p.vy, p.vx);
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

/* ---------- テクスチャ（テーマで変えないもの） ---------- */

/** 光の粒の軌跡の星（4方向に細く光り、中心がやわらかく光る） */
function makeSparkle(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const S = 32;
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.2, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  // 4方向のとがった光（細いひし形を2つ重ねる）
  ctx.moveTo(S / 2, 0);
  ctx.lineTo(S / 2 + 2.5, S / 2);
  ctx.lineTo(S / 2, S);
  ctx.lineTo(S / 2 - 2.5, S / 2);
  ctx.closePath();
  ctx.moveTo(0, S / 2);
  ctx.lineTo(S / 2, S / 2 - 2.5);
  ctx.lineTo(S, S / 2);
  ctx.lineTo(S / 2, S / 2 + 2.5);
  ctx.closePath();
  ctx.fill();
  const core = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.18);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, S, S);
  return c;
}

/** 泡の軌跡の泡（中は透けて、縁が明るく、左上に小さな光） */
function makeBubble(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const S = 32;
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const r = S / 2 - 1.5;
  const g = ctx.createRadialGradient(S / 2, S / 2, r * 0.55, S / 2, S / 2, r);
  g.addColorStop(0, 'rgba(255,255,255,0.08)');
  g.addColorStop(0.8, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0.9)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.ellipse(S * 0.36, S * 0.34, 3.2, 2.2, -0.6, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

/** 軌跡の線（左の尾から右の頭へ濃くなる。上下の端はやわらかく） */
function makeTrail(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 8;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(255,255,255,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 2, 64, 4);
  ctx.globalAlpha = 0.4;
  ctx.fillRect(0, 1, 64, 1);
  ctx.fillRect(0, 6, 64, 1);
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
