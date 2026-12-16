/**
 * 1ステージ分のゲームの計算（描画や音とは切り離す）。
 *
 * - 横幅いっぱいのファイアウォールが縦に重なり、上から順に壊していく
 * - ボールは重力で跳ね、今攻撃している層にだけ当たる
 * - 層を壊すとボールが増える。最下層を壊すとクリア
 * - 逆探知ゲージが満タンになると失敗
 */
import {
  BALL_R, BASE_TRACE_SECONDS, BOUNCE_HEIGHT, BOUNCE_PERIOD, COMPRESS_HIT_GAIN, COMPRESS_POWER, DDOS_OVERFLOW_CAP, FIELD_W,
  LAYER_GAP, LAYER_TOP,
} from './config';
import { Decimal, ZERO } from './big';
import { makeRng } from './rng';
import { shrinkBalls } from './upgrades';
import { clearBonus, isBoss, layerCount, layerData, layerHp, QUARANTINE_LAYERS, quarantineLayerCount, STARVATION_GRACE_SEC, STARVATION_VANISH_PER_SEC, traceSeconds } from './stage';
import type { Gimmick, MissionStage } from './missions';
import { applyPowerExp, type Stats } from './upgrades';
import { COSMIC_ENABLED } from './features';

/** 通常のステージにかかる変更（プレステージミッションの弱体化） */
export interface StageExtra {
  /** ボールが消える・層が回復する・衝突ごとの威力上昇の固定（DEJA VU） */
  gimmick?: Gimmick | null;
  /** 耐久値を、この深度だけ深いものにする（ZERO TRUST。データは元の深度のまま） */
  hpDepthAdd?: number;
  /** 耐久値を、この深度だけ深いものにする（シンギュラリティミッション。通常ミッションのステージにもかかる） */
  smHpDepth?: number;
  /** 層が3枚（ボスは6枚）になる（QUARANTINE。通常ミッションのステージも3枚。耐久値は smHpDepth で上げる） */
  quarantine?: boolean;
  /** 1秒に STARVATION_VANISH_PER_SEC 個、ランダムなボールが消える（STARVATION。ミッションのギミックとは別に数える） */
  ballVanish?: boolean;
  /** 衝突1回ごとに逆探知ゲージが進む量（HONEYPOT。逆探知の倍率をかける） */
  tracePerHit?: number;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Layer {
  y: number;
  hp: Decimal;
  max: Decimal;
}

/** 残りの耐久値の割合（0〜1。最大耐久値が 0 なら 0） */
export function hpRatio(l: Layer): number {
  return l.max.lte(0) ? 0 : l.hp.div(l.max).toNumber();
}

export interface BrokenLayer {
  index: number;
  y: number;
  data: Decimal;
}

/** 1回の step で起きたこと（描画と音で使う） */
export interface StepEvents {
  hits: number;
  /** クリティカルの回数 */
  crits: number;
  /** ダブルクリティカルの回数 */
  doubleCrits: number;
  /** 火花を出す位置の見本（多すぎると重くなるので数を絞る） */
  hitXs: number[];
  broken: BrokenLayer[];
  cleared: boolean;
  failed: boolean;
  /** このステップで手に入れたデータ */
  data: Decimal;
  /** クリアボーナス（cleared のときだけ） */
  bonus: Decimal;
}

export type StageState = 'running' | 'cleared' | 'failed';

const MAX_HIT_SAMPLES = 24;

export class StageSim {
  readonly depth: number;
  readonly boss: boolean;
  readonly layers: Layer[] = [];
  readonly balls: Ball[] = [];
  /** 今攻撃している層の番号 */
  cur = 0;
  /** 逆探知ゲージ（0〜1） */
  trace = 0;
  time = 0;
  /** 衝突で上がった威力。全てのボールで共有し、ステージごとにリセットする */
  shared: Decimal = ZERO;
  /** 上限を超えて威力に変換されたボールの数 */
  overflow = 0;
  /** このステージで手に入れたデータ（失敗時のボーナス計算に使う） */
  stageData: Decimal = ZERO;
  state: StageState = 'running';
  /** ステージを始めたときの圧縮の段階（途中で変えても、増殖数も威力も次のステージから） */
  readonly compress: number;
  private st!: Stats;
  get stats(): Stats {
    return this.st;
  }
  set stats(stats: Stats) {
    const d = this.compress - stats.compress;
    this.st = d === 0 ? stats : {
      ...stats,
      compress: this.compress,
      split: shrinkBalls(stats.splitRaw, this.compress),
      finalPowerMult: stats.finalPowerMult * COMPRESS_POWER ** d,
      hitGain: stats.hitGain.mul(COMPRESS_HIT_GAIN ** d),
      hitGainAtCap: stats.hitGainAtCap.mul(COMPRESS_HIT_GAIN ** d),
    };
  }
  /** ミッションのステージなら、その設定 */
  readonly mission: MissionStage | null;
  /** 耐久値とデータの基準にする深度（ミッションでは depth と違う） */
  readonly hpDepth: number;
  /** かかっているギミック（ミッションのもの、なければプレステージミッションのもの） */
  readonly gimmick: Gimmick | null;
  /** ボールが消えるギミックの端数 */
  private lossAcc = 0;
  /** 今の層を攻撃し始めてからの秒数（PrivilegeEscalation） */
  layerTime = 0;
  /** Persistence の復活をもう使ったか */
  revived = false;
  /** 層1枚を壊したときのデータの倍率（QUARANTINE で層が少ないぶん増やす） */
  private layerDataMult = 1;
  /** 1秒ごとに、ランダムなボールが消える（STARVATION） */
  private readonly ballVanish: boolean;
  /** STARVATION で消えるボールの端数 */
  private starveAcc = 0;
  /** 衝突1回ごとに逆探知ゲージが進む量（HONEYPOT） */
  private readonly tracePerHit: number;
  /** 最後にボールが当たった位置（ボールが全て消えたあとの増殖の位置に使う） */
  private lastHitX = FIELD_W / 2;

  private readonly cap: number;
  private readonly rand: () => number;

  constructor(
    depth: number, stats: Stats, cap: number, seed = Date.now(), mission: MissionStage | null = null,
    /** 通常のステージだけにかかる変更（ミッションのステージでは無視する） */
    extra: StageExtra | null = null,
  ) {
    this.depth = depth;
    this.mission = mission;
    this.hpDepth = mission ? mission.hpDepth : depth;
    const ex = mission ? null : extra;
    this.gimmick = mission ? mission.gimmick : ex?.gimmick ?? null;
    // ZERO TRUST（通常のステージだけ）と、シンギュラリティミッション（ミッションのステージにもかかる）
    const hpDepth = this.hpDepth + (ex?.hpDepthAdd ?? 0) + (extra?.smHpDepth ?? 0);
    this.boss = !mission && isBoss(depth);
    this.compress = stats.compress;
    this.stats = stats;
    // BANDWIDTH CAP: ミッションでボールの上限が下がる
    this.cap = mission?.gimmick.ballCap ? Math.min(cap, mission.gimmick.ballCap) : cap;
    this.rand = makeRng(seed);

    this.ballVanish = !!ex?.ballVanish;
    this.tracePerHit = ex?.tracePerHit ?? 0;
    // QUARANTINE: 層が少なくなる（通常ミッションのステージも3枚。耐久値は smHpDepth で深くする）。
    // 層1枚のデータは、本来の枚数分を割り振る
    const q = !!extra?.quarantine;
    const full = mission ? mission.layers : layerCount(depth);
    const n = q ? Math.min(full, mission ? QUARANTINE_LAYERS : quarantineLayerCount(depth)) : full;
    if (q) this.layerDataMult = full / n;
    for (let i = 0; i < n; i++) {
      const hp = layerHp(hpDepth, i, mission?.gimmick.layerStepMult ?? 1);
      this.layers.push({ y: LAYER_TOP + i * LAYER_GAP, hp, max: hp });
    }
    // ボールは上側に配置してスタート
    const start = Math.min(stats.startBalls, this.cap);
    // DDoS: 上限を超えた初期ボールの一部を、最初から過剰複製にする（上限の DDOS_OVERFLOW_CAP 倍まで）
    if (stats.startOverflowPct > 0 && stats.startBalls > this.cap) {
      this.overflow = Math.min(this.cap * DDOS_OVERFLOW_CAP, Math.floor((stats.startBalls - this.cap) * stats.startOverflowPct + 1e-9));
    }
    // Overclock+: 最初の層の少し上から、落ちてきた勢いのまま始まる
    const fallSpeed = (4 * BOUNCE_HEIGHT / BOUNCE_PERIOD) * stats.speed;
    for (let i = 0; i < start; i++) {
      this.balls.push(stats.fastStart
        ? {
          x: FIELD_W * (0.15 + 0.7 * this.rand()),
          y: LAYER_TOP - BALL_R - 20 - this.rand() * 50,
          vx: (this.rand() - 0.5) * 200,
          vy: fallSpeed * (0.8 + 0.2 * this.rand()),
        }
        : {
          x: FIELD_W * (0.15 + 0.7 * this.rand()),
          y: 60 + this.rand() * 120,
          vx: (this.rand() - 0.5) * 200,
          vy: 0,
        });
    }
    this.shared = this.hitGain.mul(stats.startSharedHits);
  }

  /**
   * DOPA RUSH が始まったとき: すべてのボールを今の層のすぐ上へ移し、層へ向かって落とす（裏口から入り込む）
   */
  warpToCurrent(): void {
    const idx = Math.min(this.cur, this.layers.length - 1);
    const top = this.layers[idx].y;
    const fall = (4 * BOUNCE_HEIGHT / BOUNCE_PERIOD) * this.stats.speed;
    for (const b of this.balls) {
      b.x = FIELD_W * (0.08 + 0.84 * this.rand());
      b.y = top - BALL_R - 10 - this.rand() * 60;
      b.vx = (this.rand() - 0.5) * 200;
      b.vy = fall * (0.8 + 0.2 * this.rand());
    }
  }

  /** 衝突ごとの威力上昇（ミッションで固定されることがある） */
  get hitGain(): Decimal {
    const fixed = this.gimmick?.fixedHitGain;
    if (fixed !== undefined && fixed !== null) return new Decimal(fixed);
    return this.atCap ? this.stats.hitGainAtCap : this.stats.hitGain;
  }

  /** ボールが上限に達しているか */
  get atCap(): boolean {
    return this.balls.length >= this.cap;
  }

  get ballCap(): number {
    return this.cap;
  }

  /** 今の威力にかかる倍率（アドオン・実績の % と、条件付きの % を足したもの） */
  get powerMult(): number {
    const st = this.stats;
    let m = st.powerMult;
    if (this.boss) m += st.bossPowerPct;
    // Rootkit: ボス戦と通常ミッション（this.mission があるのは通常ミッションのステージだけ）
    if (this.boss || this.mission) m += st.bossMissionPowerPct;
    if (this.trace < 0.3) m += st.lowTracePowerPct;
    if (this.trace > 0.75) m += st.highTracePowerPct;
    // Persistence+: ゲージが戻ったあとは威力が上がる
    if (this.revived) m += st.revivePowerPct;
    if (st.capPowerPct && this.atCap) m += st.capPowerPct;
    // SQLInjection: 壊した層の数だけ、PrivilegeEscalation: 同じ層にいる秒数だけ上がる
    m += st.timePowerPct * this.layerTime;
    // Payload: ステージ開始から10秒間
    if (st.startPowerPct && this.time < 10) m += st.startPowerPct;
    return m;
  }

  /** 今の1回あたりの威力（基本の威力 + 共有の上昇分）× 倍率 × 過剰複製の倍率（LOCKDOWN レベル5 ならさらに指数） */
  get hitPower(): Decimal {
    const base = this.shared.add(this.stats.power).mul(this.powerMult * this.overflowMult).mul(this.stats.finalPowerMult);
    return applyPowerExp(this.postExp(applyPowerExp(base, this.stats.powerExp)), this.stats.damageExp);
  }

  /** 大型DLC: CALAMITY の威力の倍率（重力の指数のあとにかける） */
  private postExp(d: Decimal): Decimal {
    if (COSMIC_ENABLED && this.stats.postExpPower.neq(1)) return d.mul(this.stats.postExpPower);
    return d;
  }

  /** データの倍率（ゲージ50%未満の間は上乗せがある） */
  private get dataMult(): number {
    const st = this.stats;
    return st.dataMult * (this.trace < 0.5 ? 1 + st.earlyDataPct : 1);
  }

  /** 威力にかかる過剰複製の倍率 */
  get overflowMult(): number {
    // 上限を超えた分は、ボールが本当に増えたのと同じ強さにする（衝突回数がボール数に比例するため）
    return (this.cap + this.overflow * (1 + this.stats.overflowPct) * this.stats.overflowX) / this.cap;
  }

  get layerCount(): number {
    return this.layers.length;
  }

  get currentLayer(): Layer | undefined {
    return this.layers[this.cur];
  }

  step(dt: number): StepEvents {
    const ev: StepEvents = { hits: 0, crits: 0, doubleCrits: 0, hitXs: [], broken: [], cleared: false, failed: false, data: ZERO, bonus: ZERO };
    if (this.state !== 'running') return ev;
    this.time += dt;
    this.layerTime += dt;

    // ボール速度は跳ねる高さを変えずにテンポだけを上げる
    const s = this.stats.speed;
    const v = (4 * BOUNCE_HEIGHT / BOUNCE_PERIOD) * s;
    const g = (8 * BOUNCE_HEIGHT / (BOUNCE_PERIOD * BOUNCE_PERIOD)) * s * s;
    const layer = this.layers[this.cur];
    const st = this.stats;
    // 威力の倍率は1ステップの間は変わらないので、先にまとめておく
    // ボール威力の倍率（指数をかける前）と、層によるダメージの倍率（指数のあとにかける）
    const mult = new Decimal(this.overflowMult * this.powerMult).mul(st.finalPowerMult);
    const layerMult = (this.cur < 3 ? st.topLayersMult : 1) * (this.cur >= this.layers.length - 3 ? st.bottomLayersMult : 1);
    const rand = this.rand;
    const maxVx = 150 * s;
    // TIME BOMB レベル3: 過剰複製のボールも当たったものとして、威力の上昇に過剰複製の倍率をかける
    const hitGain = st.overflowHitGain ? this.hitGain.mul(this.overflowMult) : this.hitGain;
    const chainGain = st.critChainHits ? hitGain.mul(st.critChainHits) : ZERO;
    const nonCritMult = 1 - (this.mission?.gimmick.nonCritCut ?? 0);
    const exp = st.powerExp;
    const dExp = st.damageExp;
    // 耐久値が半分を切ったか（層の最大耐久値はステップの間は変わらない）
    const halfMax = layer ? layer.max.div(2) : ZERO;

    for (const b of this.balls) {
      b.vy += g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx); }
      else if (b.x > FIELD_W - BALL_R) { b.x = FIELD_W - BALL_R; b.vx = -Math.abs(b.vx); }

      // 層は横幅いっぱいなので、上から落ちてきたら必ず当たる（すり抜けない）
      if (layer && b.vy > 0 && b.y + BALL_R >= layer.y) {
        b.y = layer.y - BALL_R;
        b.vy = -v * (0.9 + 0.2 * rand());
        b.vx = clamp(b.vx + (rand() - 0.5) * 70 * s, -maxVx, maxVx);
        // 小さい倍率（層・クリティカル）は number でまとめてから、最後に1回だけ Decimal にかける
        let k = layerMult;
        const base = this.postExp(applyPowerExp(this.shared.add(st.power).mul(mult), exp));
        const halfHp = layer.hp.lt(halfMax);
        const crit = st.critChance + (halfHp ? st.halfHpCrit : 0);
        const dCrit = st.doubleCrit + (halfHp ? st.halfHpDoubleCrit : 0);
        if (crit > 0 && rand() < crit) {
          // Heartbleed: 耐久値が半分を切った層へのクリティカルは倍率が上がる
          const cm = halfHp ? st.halfHpCritMult : st.critMult;
          k *= cm;
          // ダブルクリティカル: クリティカル率とは別の確率で、もう一度倍率をかける
          if (dCrit > 0 && rand() < dCrit) {
            k *= cm;
            ev.doubleCrits++;
          }
          if (st.critChainHits) this.shared = this.shared.add(chainGain);
          ev.crits++;
        } else if (nonCritMult !== 1) {
          // ENCRYPTION: クリティカル以外のダメージが減る
          k *= nonCritMult;
        }
        const dmg = base.mul(k);
        // ENTROPY: クリティカルや層への倍率をかけたあとの、最終的なダメージに指数をかける
        layer.hp = layer.hp.sub(applyPowerExp(dmg, dExp));
        // どのボールが当たっても、全てのボールの威力が上がる
        this.shared = this.shared.add(hitGain);
        ev.hits++;
        if (ev.hitXs.length < MAX_HIT_SAMPLES) ev.hitXs.push(b.x);
        this.lastHitX = b.x;
        // HONEYPOT: 当たるたびに逆探知ゲージが進む
        if (this.tracePerHit > 0) this.trace += this.tracePerHit * st.traceMult;
      }
    }
    // 衝突ごとのデータ（Typosquatting の決まった量は、獲得データ量の倍率をかけない）とクリティカルごとのデータ
    if (ev.hits > 0 && (st.hitDataPct > 0 || st.hitDataFlat > 0)) {
      const per = (st.hitDataPct > 0 ? layerData(this.hpDepth).mul(st.hitDataPct * this.dataMult) : ZERO).add(st.hitDataFlat);
      ev.data = ev.data.add(this.gravityData(per).mul(ev.hits));
    }
    if (ev.crits > 0 && st.critDataPct > 0) ev.data = ev.data.add(this.gravityData(layerData(this.hpDepth).mul(st.critDataPct * this.dataMult)).mul(ev.crits));

    if (layer && layer.hp.lte(0)) {
      // 余ったダメージ（TIME BOMB の報酬で次の層に持ち越す）
      const excess = layer.hp.neg();
      layer.hp = ZERO;
      const data = this.gravityData(layerData(this.hpDepth).mul(this.layerDataMult * this.dataMult));
      ev.data = ev.data.add(data);
      if (st.breakHeal > 0) this.trace = Math.max(0, this.trace - st.breakHeal);
      ev.broken.push({ index: this.cur, y: layer.y, data });
      this.multiply();
      this.cur++;
      this.layerTime = 0;
      const next = this.layers[this.cur];
      // 負になってもよい（次のステップでその層も壊れ、さらに余りを持ち越す）
      if (next && st.overkill && excess.gt(0)) next.hp = next.hp.sub(excess);
      if (this.cur >= this.layers.length) {
        this.state = 'cleared';
        ev.cleared = true;
        // Cryptojacker: クリアした時点でボールが上限なら、さらに倍率をかける
        const bonusMult = (st.clearMult + (this.boss ? st.bossClearPct : 0) + st.ransomPct * (1 - this.trace) * 100)
          * (this.atCap ? 1 + st.capClearPct : 1)
          // Exfiltration: もうクリアした深度なら、さらに倍率をかける
          * (!this.mission && this.depth < st.maxDepth ? 1 + st.shallowClearPct : 1);
        const base = this.mission ? layerData(this.hpDepth).mul(this.layers.length * this.layerDataMult) : clearBonus(this.depth);
        ev.bonus = this.gravityData(base.mul(this.dataMult * bonusMult));
        ev.data = ev.data.add(ev.bonus);
      }
    }

    if (this.state === 'running' && this.gimmick) this.applyGimmick(dt);
    // STARVATION: 1秒に128個、ランダムなボールが消える（ミッションのギミックで消える分とは別）。
    // ステージ開始から STARVATION_GRACE_SEC 秒（0.5秒）たつまでは消えない（説明文には書かない効果。またぐステップは、またいだあとの分だけ数える）
    if (this.state === 'running' && this.ballVanish) {
      const t = Math.min(dt, this.time - STARVATION_GRACE_SEC);
      // 過剰複製が残っていれば、そちらから先に減らす（威力の倍率が下がる）。なくなってからフィールドのボールが消える
      if (t > 0) this.starveAcc = this.loseBalls(this.starveAcc + STARVATION_VANISH_PER_SEC * t);
    }

    if (this.state === 'running') {
      // ミッションは基準の深度がボスの深度でも、逆探知までの時間は通常と同じ
      const seconds = this.mission ? (this.mission.gimmick.traceSeconds ?? BASE_TRACE_SECONDS) : traceSeconds(this.depth);
      this.trace += (dt / seconds) * st.traceMult;
      if (this.trace >= 1 && !this.revived && st.reviveDrop > 0) {
        // Persistence: 1ステージに1回だけ、満タンになったゲージを下げる
        this.revived = true;
        this.trace = 1 - st.reviveDrop;
      }
      if (this.trace >= 1) {
        this.trace = 1;
        this.state = 'failed';
        ev.failed = true;
      } else if (this.balls.length === 0) {
        // ボールが0個になったら、その時点で失敗
        this.state = 'failed';
        ev.failed = true;
      }
    }
    if (ev.data.gt(0)) this.stageData = this.stageData.add(ev.data);
    if (ev.failed && st.failDataPct > 0) {
      // 失敗しても、そのステージで手に入れたデータの一部を上乗せする
      const extra = this.stageData.mul(st.failDataPct);
      ev.data = ev.data.add(extra);
      this.stageData = this.stageData.add(extra);
    }
    return ev;
  }

  /** 重力（DLC）: 手に入るデータに指数をかける（1回分ずつ。重力がなければそのまま） */
  private gravityData(d: Decimal): Decimal {
    if (COSMIC_ENABLED) return applyPowerExp(d, this.stats.dataExp);
    return d;
  }

  /** ギミック（ボールが消える、層が回復する） */
  private applyGimmick(dt: number): void {
    const g = this.gimmick!;
    // 過剰複製が残っていれば、そちらから先に減らす（STARVATION と同じ）
    if (g.ballLossPerSec) this.lossAcc = this.loseBalls(this.lossAcc + g.ballLossPerSec * dt);
    const layer = this.layers[this.cur];
    if (g.regenPct && layer) layer.hp = Decimal.min(layer.max, layer.hp.add(layer.max.mul(g.regenPct * dt)));
  }

  /** acc 個（端数つき）のボールを消し、残りの端数を返す。過剰複製が残っていればそちらから先に減らし、なくなったらランダムなボールを消す */
  private loseBalls(acc: number): number {
    if (this.overflow > 0 && acc >= 1 - 1e-9) {
      const n = Math.min(this.overflow, Math.floor(acc + 1e-9));
      this.overflow -= n;
      acc -= n;
    }
    while (acc >= 1 - 1e-9 && this.balls.length > 0) {
      acc -= 1;
      // どのボールが消えるかはランダム（最後の要素と入れ替えて取り除く）
      const i = Math.floor(this.rand() * this.balls.length);
      this.balls[i] = this.balls[this.balls.length - 1];
      this.balls.pop();
    }
    return acc;
  }

  /** 層を壊したときにボールを増やす。上限を超えた分は威力に変換する */
  private multiply(): void {
    const n = this.balls.length;
    // ボールが全て消えていたら（念のため）、最後に当たった位置から増やす
    const fallback = { x: this.lastHitX, y: (this.layers[this.cur]?.y ?? LAYER_TOP) - BALL_R, vx: 0, vy: 0 };
    // 増殖数に加えて、今のボール数の一定割合を追加（端数は確率で1個）
    let count = this.stats.split;
    if (this.stats.replicatorPct > 0) {
      const extra = n * this.stats.replicatorPct;
      count += Math.floor(extra) + (this.rand() < extra % 1 ? 1 : 0);
    }
    for (let k = 0; k < count; k++) {
      if (this.balls.length >= this.cap) {
        this.overflow += count - k;
        break;
      }
      const parent = n > 0 ? this.balls[Math.floor(this.rand() * n)] : fallback;
      this.balls.push({
        x: parent.x,
        y: parent.y - 2,
        vx: (this.rand() - 0.5) * 260,
        vy: -200 - this.rand() * 200,
      });
    }
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
