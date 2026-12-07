/**
 * 1ステージ分のゲームの計算（描画や音とは切り離す）。
 *
 * - 横幅いっぱいのファイアウォールが縦に重なり、上から順に壊していく
 * - ボールは重力で跳ね、今攻撃している層にだけ当たる
 * - 層を壊すとボールが増える。最下層を壊すとクリア
 * - 逆探知ゲージが満タンになると失敗
 */
import {
  BALL_R, BASE_TRACE_SECONDS, BOUNCE_HEIGHT, BOUNCE_PERIOD, FIELD_W,
  LAYER_GAP, LAYER_TOP,
} from './config';
import { makeRng } from './rng';
import { clearBonus, isBoss, layerCount, layerData, layerHp, traceSeconds } from './stage';
import type { MissionStage } from './missions';
import type { Stats } from './upgrades';

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Layer {
  y: number;
  hp: number;
  max: number;
}

export interface BrokenLayer {
  index: number;
  y: number;
  data: number;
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
  data: number;
  /** クリアボーナス（cleared のときだけ） */
  bonus: number;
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
  shared = 0;
  /** 上限を超えて威力に変換されたボールの数 */
  overflow = 0;
  /** このステージで手に入れたデータ（失敗時のボーナス計算に使う） */
  stageData = 0;
  state: StageState = 'running';
  stats: Stats;
  /** ミッションのステージなら、その設定 */
  readonly mission: MissionStage | null;
  /** 耐久値とデータの基準にする深度（ミッションでは depth と違う） */
  readonly hpDepth: number;
  /** ボールが消えるギミックの端数 */
  private lossAcc = 0;
  /** 今の層を攻撃し始めてからの秒数（PrivilegeEscalation） */
  layerTime = 0;
  /** Persistence の復活をもう使ったか */
  revived = false;

  private readonly cap: number;
  private readonly rand: () => number;

  constructor(depth: number, stats: Stats, cap: number, seed = Date.now(), mission: MissionStage | null = null) {
    this.depth = depth;
    this.mission = mission;
    this.hpDepth = mission ? mission.hpDepth : depth;
    this.boss = !mission && isBoss(depth);
    this.stats = stats;
    // BANDWIDTH CAP: ミッションでボールの上限が下がる
    this.cap = mission?.gimmick.ballCap ? Math.min(cap, mission.gimmick.ballCap) : cap;
    this.rand = makeRng(seed);

    const n = mission ? mission.layers : layerCount(depth);
    for (let i = 0; i < n; i++) {
      const hp = layerHp(this.hpDepth, i, mission?.gimmick.layerStepMult ?? 1);
      this.layers.push({ y: LAYER_TOP + i * LAYER_GAP, hp, max: hp });
    }
    // ボールは上側に配置してスタート
    const start = Math.min(stats.startBalls, this.cap);
    for (let i = 0; i < start; i++) {
      this.balls.push({
        x: FIELD_W * (0.15 + 0.7 * this.rand()),
        y: 60 + this.rand() * 120,
        vx: (this.rand() - 0.5) * 200,
        vy: 0,
      });
    }
    this.shared = this.hitGain * stats.startSharedHits;
  }

  /** 衝突ごとの威力上昇（ミッションで固定されることがある） */
  get hitGain(): number {
    return this.mission?.gimmick.fixedHitGain ?? (this.atCap ? this.stats.hitGainAtCap : this.stats.hitGain);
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
    if (this.trace < 0.3) m += st.lowTracePowerPct;
    if (this.trace > 0.75) m += st.highTracePowerPct;
    if (st.capPowerPct && this.atCap) m += st.capPowerPct;
    // SQLInjection: 壊した層の数だけ、PrivilegeEscalation: 同じ層にいる秒数だけ上がる
    m += st.timePowerPct * this.layerTime;
    // Payload: ステージ開始から10秒間
    if (st.startPowerPct && this.time < 10) m += st.startPowerPct;
    return m;
  }

  /** 今の1回あたりの威力（基本の威力 + 共有の上昇分）× 倍率 × 過剰複製の倍率 */
  get hitPower(): number {
    return (this.stats.power + this.shared) * this.powerMult * this.overflowMult * this.stats.finalPowerMult;
  }

  /** データの倍率（ゲージ50%未満の間は上乗せがある） */
  private get dataMult(): number {
    const st = this.stats;
    return st.dataMult * (this.trace < 0.5 ? 1 + st.earlyDataPct : 1);
  }

  /** 威力にかかる過剰複製の倍率 */
  get overflowMult(): number {
    // 上限を超えた分は、ボールが本当に増えたのと同じ強さにする（衝突回数がボール数に比例するため）
    return (this.cap + this.overflow * (1 + this.stats.overflowPct)) / this.cap;
  }

  get layerCount(): number {
    return this.layers.length;
  }

  get currentLayer(): Layer | undefined {
    return this.layers[this.cur];
  }

  step(dt: number): StepEvents {
    const ev: StepEvents = { hits: 0, crits: 0, doubleCrits: 0, hitXs: [], broken: [], cleared: false, failed: false, data: 0, bonus: 0 };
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
    const mult = this.overflowMult * this.powerMult * st.finalPowerMult * (this.cur < 3 ? st.topLayersMult : 1)
      * (this.cur >= this.layers.length - 3 ? st.bottomLayersMult : 1);
    // Rowhammer: 層の最大耐久値の割合のダメージ（倍率はかからない）
    const pctDmg = layer ? layer.max * st.pctHpDmg : 0;
    const rand = this.rand;
    // Typosquatting の決まった量は、獲得データ量の倍率をかけない
    const hitData = (st.hitDataPct > 0 ? layerData(this.hpDepth) * st.hitDataPct * this.dataMult : 0) + st.hitDataFlat;
    const critData = st.critDataPct > 0 ? layerData(this.hpDepth) * st.critDataPct * this.dataMult : 0;
    const maxVx = 150 * s;
    // TIME BOMB レベル3: 過剰複製のボールも当たったものとして、威力の上昇に過剰複製の倍率をかける
    const hitGain = this.hitGain * (st.overflowHitGain ? this.overflowMult : 1);
    const nonCritMult = 1 - (this.mission?.gimmick.nonCritCut ?? 0);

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
        let dmg = (st.power + this.shared) * mult;
        const crit = st.critChance + (layer.hp * 2 < layer.max ? st.halfHpCrit : 0);
        if (crit > 0 && rand() < crit) {
          dmg *= st.critMult;
          // ダブルクリティカル: クリティカル率とは別の確率で、もう一度倍率をかける
          if (st.doubleCrit > 0 && rand() < st.doubleCrit) {
            dmg *= st.critMult;
            ev.doubleCrits++;
          }
          dmg += pctDmg;
          this.shared += hitGain * st.critChainHits;
          ev.data += critData;
          ev.crits++;
        } else if (nonCritMult !== 1) {
          // ENCRYPTION: クリティカル以外のダメージが減る
          dmg = (dmg + pctDmg) * nonCritMult;
        } else {
          dmg += pctDmg;
        }
        layer.hp -= dmg;
        // どのボールが当たっても、全てのボールの威力が上がる
        this.shared += hitGain;
        ev.data += hitData;
        ev.hits++;
        if (ev.hitXs.length < MAX_HIT_SAMPLES) ev.hitXs.push(b.x);
      }
    }

    if (layer && layer.hp <= 0) {
      // 余ったダメージ（TIME BOMB の報酬で次の層に持ち越す）
      const excess = -layer.hp;
      layer.hp = 0;
      // Typosquatting の固定データは倍率をかけない
      const data = layerData(this.hpDepth) * this.dataMult;
      ev.data += data;
      if (st.breakHeal > 0) this.trace = Math.max(0, this.trace - st.breakHeal);
      ev.broken.push({ index: this.cur, y: layer.y, data });
      this.multiply();
      this.cur++;
      this.layerTime = 0;
      const next = this.layers[this.cur];
      // 負になってもよい（次のステップでその層も壊れ、さらに余りを持ち越す）
      if (next && st.overkill && excess > 0) next.hp -= excess;
      if (this.cur >= this.layers.length) {
        this.state = 'cleared';
        ev.cleared = true;
        // Cryptojacker: クリアした時点でボールが上限なら、さらに倍率をかける
        const bonusMult = (st.clearMult + (this.boss ? st.bossClearPct : 0) + st.ransomPct * (1 - this.trace) * 100)
          * (this.atCap ? 1 + st.capClearPct : 1)
          // Exfiltration: もうクリアした深度なら、さらに倍率をかける
          * (!this.mission && this.depth < st.maxDepth ? 1 + st.shallowClearPct : 1);
        const base = this.mission ? layerData(this.hpDepth) * this.layers.length : clearBonus(this.depth);
        ev.bonus = base * this.dataMult * bonusMult;
        ev.data += ev.bonus;
      }
    }

    if (this.state === 'running' && this.mission) this.applyGimmick(dt);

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
    this.stageData += ev.data;
    if (ev.failed && st.failDataPct > 0) {
      // 失敗しても、そのステージで手に入れたデータの一部を上乗せする
      const extra = this.stageData * st.failDataPct;
      ev.data += extra;
      this.stageData += extra;
    }
    return ev;
  }

  /** ミッションのギミック（ボールが消える、層が回復する） */
  private applyGimmick(dt: number): void {
    const g = this.mission!.gimmick;
    if (g.ballLossPerSec) {
      this.lossAcc += g.ballLossPerSec * dt;
      while (this.lossAcc >= 1 - 1e-9 && this.balls.length > 0) {
        this.lossAcc -= 1;
        // どのボールが消えるかはランダム（最後の要素と入れ替えて取り除く）
        const i = Math.floor(this.rand() * this.balls.length);
        this.balls[i] = this.balls[this.balls.length - 1];
        this.balls.pop();
      }
    }
    const layer = this.layers[this.cur];
    if (g.regenPct && layer) layer.hp = Math.min(layer.max, layer.hp + layer.max * g.regenPct * dt);
  }

  /** 層を壊したときにボールを増やす。上限を超えた分は威力に変換する */
  private multiply(): void {
    const n = this.balls.length;
    if (n === 0) return;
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
      const parent = this.balls[Math.floor(this.rand() * n)];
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
