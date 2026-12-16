/**
 * ゲーム全体の定数と、試作用の仮の数値。
 * 調整したい数値はなるべくここに集める。
 */

/** ボールのエリアの論理サイズ（9:16）。表示サイズに関係なく、計算は常にこの大きさで行う */
export const FIELD_W = 360;
export const FIELD_H = 640;

/** 最初のファイアウォールの位置、層の間隔、層の厚み（論理座標） */
export const LAYER_TOP = 420;
export const LAYER_GAP = 96;
export const LAYER_THICK = 26;

export const BALL_R = 4;

/** ボールが跳ねる高さと、1回跳ねるのにかかる時間（ボール速度×1のとき） */
export const BOUNCE_HEIGHT = 190;
export const BOUNCE_PERIOD = 1.25;

/** 物理計算の回数（1秒あたり）。画面の更新頻度とは切り離す */
export const SIM_HZ = 60;

/** 逆探知ゲージが満タンになるまでの基本秒数 */
export const BASE_TRACE_SECONDS = 30;

/** 圧縮機能の倍率（1段階ごと） */
export const COMPRESS_BALLS = 0.1;
export const COMPRESS_POWER = 30;
export const COMPRESS_HIT_GAIN = 300;

/** 画面上のボール数の上限（PC・スマホ共通。攻略上の差をなくすため）。超えた分は「過剰複製」として威力に変換する */
export const BALL_CAP = 500;
/** DDoS: 上限を超えた初期ボールから作る過剰複製は、上限の何倍まで（STARVATION で強すぎないように） */
export const DDOS_OVERFLOW_CAP = 2;

/** ステージ結果を見せてから次へ進むまでの秒数 */
export const CLEAR_DELAY = 1.8;
export const FAIL_DELAY = 2.0;

// ---------- 大型DLC「COSMIC BREACH」 ----------

/** CHAOS の最大所持量（EDEN を滅ぼすと +CHAOS_EDEN_BONUS） */
export const CHAOS_MAX = 60;
export const CHAOS_EDEN_BONUS = 20;
/** 惑星の文明を滅ぼす深度 */
export const CIVILIZATION_DEPTH = 1000;
/** この深度ごとに REMNANT が1つ手に入る */
export const REMNANT_DEPTH_STEP = 100;
/** CHAOS が1分にたまる量（ゲームを開いている間だけ。オフラインではたまらない） */
export const CHAOS_PER_MIN = 1;
/** EDEN のギミック: CHAOS のたまる速さ +50% */
export const EDEN_CHAOS_RATE = 1.5;
/** CALAMITY の倍率が伸びる深度の間隔（「深度100ごとに、さらに ×M」） */
export const CALAMITY_DEPTH_STEP = 100;
