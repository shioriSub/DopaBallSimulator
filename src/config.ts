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
/** 大型DLC: 地球の外での、圧縮1段階ごとの衝突ごとの威力上昇（2026-12-17 に決定。地球は限定公開のプレイヤーが遊び終わってから調整する） */
export const COMPRESS_HIT_GAIN_COSMIC = 10;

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

// 特殊ボール（CALAMITY の隕石・パルサー・原始星。数値は GAME_DESIGN.md 13.9 の 💡 初案）
/** 隕石: 上昇にかける秒数と、急降下の速さ（通常のボールの移動速度に対する割合。80% まで） */
export const METEOR_RISE_SEC = 2.3;
export const METEOR_DIVE_SPEED = 0.8;
/** 隕石が昇る高さ（今の層からの距離） */
export const METEOR_APEX = 300;
/** パルサー: 発射の間隔（秒。時間を参照する効果には含めない）・予告の長さ・弾の速さ・描く弾の数の上限（超えたらレーザー1本にまとめる） */
export const PULSAR_INTERVAL = 5;
export const PULSAR_WARN_SEC = 0.9;
export const PULSAR_BULLET_SPEED = 700;
export const PULSAR_MAX_BULLETS = 60;
/** 原始星: 当たるたびに上がる移動速度（基礎に対して足し算）と、その上限（超えた分は威力に変える） */
export const PROTOSTAR_SPEED_STEP = 0.05;
export const PROTOSTAR_SPEED_CAP = 20;
/** 原始星: 当たるたびの威力 ×(1 + X)。熱異常の発動中は X が大きくなる */
export const PROTOSTAR_X = 0.01;
export const PROTOSTAR_X_THERMAL = 0.015;
