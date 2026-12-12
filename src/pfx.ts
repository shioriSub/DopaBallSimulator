/**
 * プレステージまわりで、ほかの計算（強化の値段・アドオン・ミッション・ステージ）に効くもの。
 * プレステージの強化とプレステージミッションの状況から、syncPrestige（prestige.ts）で設定する。
 * ほかのファイルから読むだけにして、循環した import を避けるため何も import しない。
 */
export const pfx = {
  /** データで買う強化の値段の倍率（先行投資で10分の1） */
  costMult: 1,
  /** 手に入るデータの倍率（DATA LEAK で大きく下がる。Typosquatting の決まった量にはかからない） */
  dataMult: 1,
  /** レベルを上げられない強化（FIRMWARE LOCK） */
  lockedUpgrades: [] as readonly string[],
  /** 効くアドオンの装備スロットの数（THIN CLIENT で2） */
  slotLimit: Infinity,
  /** ボールの上限（NARROW BAND で50） */
  ballCap: Infinity,
  /** 通常のステージにかかるギミック（DEJA VU。通常ミッションのステージには、かからない） */
  stageGimmick: null as null | { ballLossPerSec?: number; regenPct?: number; fixedHitGain?: number },
  /** 強化の合計レベルがこの数の倍数でないとき、ボール威力の指数を下げる（CHECKSUM。0 なら無効） */
  checksumMod: 0,
  /** CHECKSUM がそろっていないときに、ボール威力の指数にかける値 */
  checksumExp: 1,
  /** 通常のステージの耐久値を、この深度だけ深いものにする（ZERO TRUST） */
  hpDepthAdd: 0,
  /** すべてのステージ（通常ミッションのステージも）の耐久値を、この深度だけ深いものにする（シンギュラリティミッション） */
  smHpDepth: 0,
  /** 最終的なダメージ（クリティカルや層への倍率をかけたあと）にかける指数（ENTROPY で 0.5） */
  damageExp: 1,
  /** 通常のステージの層が3枚（ボスは6枚）になる（QUARANTINE。耐久値は smHpDepth で上げる） */
  quarantine: false,
  /** データで買う強化の内部レベルの上限（Infinity なら上限なし。今は使っていない） */
  levelCap: Infinity,
  /** 通常のステージで、1秒に128個ランダムなボールが消える（STARVATION。開始から0.5秒は消えない） */
  ballVanish: false,
  /** 通常のステージで、衝突1回ごとに逆探知ゲージが進む量（HONEYPOT。逆探知の倍率をかける） */
  tracePerHit: 0,
};
export const BASE_PFX = { ...pfx };
