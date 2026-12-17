/**
 * バックドアと DOPA RUSH（実績2行目をそろえると解放）。
 *
 * - 約15分（±10%）に一度、ボールのエリアにバックドアが20秒だけ現れる。押すと DOPA RUSH が30秒続く
 * - 待ち時間はゲームを遊んでいる間だけ進む。通常ミッションの間も進め、出る時間が来ていたら通常のステージに戻ったときに出す
 * - 待ち時間はプレステージ・シンギュラリティでもリセットしない（save.rush）
 * - ラッシュ中（通常ミッションのステージを除く）: ボールが今の層の真上から出る・ボール威力 ×10・ボール速度 ×2・
 *   逆探知が止まる・ステージクリアの演出が 1/4（Overclock+ の 1/4 とは重ならない）
 */
import { rowDone } from './achievements';
import type { SaveData } from './save';
import type { Stats } from './upgrades';

/** バックドアが出る間隔（秒。15分）と、そのぶれ（±10%） */
export const RUSH_INTERVAL = 900;
export const RUSH_JITTER = 0.1;
/** バックドアが出ている秒数 */
export const BACKDOOR_SECONDS = 20;
/** DOPA RUSH の秒数 */
export const RUSH_SECONDS = 30;
export const RUSH_POWER = 10;
export const RUSH_SPEED = 2;
/** ステージクリアの演出の長さの倍率（Overclock+ と同じ 1/4。重ならない） */
export const RUSH_CLEAR_FX = 0.25;

export interface RushState {
  /** 次にバックドアが出るまでの秒数（0 以下なら、出せるときに出す） */
  wait: number;
  /** 今までに DOPA RUSH に突入した回数 */
  count: number;
}

export function newRushState(rand: () => number = Math.random): RushState {
  return { wait: nextWait(rand), count: 0 };
}

/** 次のバックドアまでの秒数（15分 ±10%） */
export function nextWait(rand: () => number = Math.random): number {
  return RUSH_INTERVAL * (1 - RUSH_JITTER + 2 * RUSH_JITTER * rand());
}

export function rushUnlocked(save: SaveData): boolean {
  return rowDone(save, 1);
}

/** ラッシュ中の能力値（dataMult: 獲得データ量にかける倍率。大型DLC の実績 BREAK INFINITY） */
export function applyRush(st: Stats, dataMult = 1): Stats {
  return {
    ...st,
    // 大型DLC: 実績 BREAK INFINITY の報酬（ラッシュ中の獲得データ量）
    dataMult: st.dataMult * dataMult,
    finalPowerMult: st.finalPowerMult * RUSH_POWER,
    speed: st.speed * RUSH_SPEED,
    traceMult: 0,
    clearFxMult: Math.min(st.clearFxMult, RUSH_CLEAR_FX),
    fastStart: true,
  };
}

/** 画面に出ている状態（セーブには入れない） */
export type RushPhase = 'idle' | 'backdoor' | 'rush';

/**
 * バックドアとラッシュの時間を進める。画面の出し入れは呼んだ側で行う。
 * canShow: バックドアを出してよいか（通常ミッションではない・ステージが進行中）
 */
export class RushClock {
  phase: RushPhase = 'idle';
  /** バックドアかラッシュの残り秒数 */
  left = 0;

  constructor(private readonly state: () => RushState, private readonly rand: () => number = Math.random) {}

  /** 進めて、切り替わったら新しい状態を返す */
  tick(dt: number, canShow: boolean): RushPhase | null {
    const st = this.state();
    // 出ている間に通常ミッションを始めた: いったん引っ込め、通常のステージに戻ったらすぐまた出す
    if (this.phase === 'backdoor' && !canShow) {
      this.phase = 'idle';
      st.wait = 0;
      return 'idle';
    }
    if (this.phase === 'idle') {
      // 間隔を短くしたときに、前の長い待ち時間が残らないように
      st.wait = Math.min(st.wait, RUSH_INTERVAL * (1 + RUSH_JITTER)) - dt;
      if (st.wait <= 0 && canShow) {
        this.phase = 'backdoor';
        this.left = BACKDOOR_SECONDS;
        return 'backdoor';
      }
      return null;
    }
    this.left -= dt;
    if (this.left > 0) return null;
    // バックドアを見逃した・ラッシュが終わった: 次の待ち時間を始める
    this.phase = 'idle';
    st.wait = nextWait(this.rand);
    return 'idle';
  }

  /** バックドアを押した */
  open(): boolean {
    if (this.phase !== 'backdoor') return false;
    this.phase = 'rush';
    this.left = RUSH_SECONDS;
    this.state().count++;
    return true;
  }

  get rushing(): boolean {
    return this.phase === 'rush';
  }
}
