/**
 * アドオンや実績による効果の合計（強化の値に上乗せするもの）。
 * 同じ能力値に効く % はすべて足し合わせ、そのあとで強化の値に掛ける。
 * 値はすべて割合（0.1 = 10%）。ドロップ率だけは確率そのもの（0.03 = +3pt）。
 */
export interface Mods {
  /** ボール威力 +% */
  powerPct: number;
  /** ボール威力を (1 + この値) 乗する（LOCKDOWN レベル5） */
  powerExpAdd: number;
  /** ボス戦でのボール威力 +% */
  bossPowerPct: number;
  /** ボス戦と通常ミッションでのボール威力 +%（Rootkit） */
  bossMissionPowerPct: number;
  /** 逆探知ゲージが 30% 未満の間のボール威力 +% */
  lowTracePowerPct: number;
  /** 逆探知ゲージが 75% を超えている間のボール威力 +% */
  highTracePowerPct: number;
  /** 最も深く到達した深度 1 につき、ボール威力 +%（計算時に powerPct へ足す） */
  perDepthPowerPct: number;
  /** クリアしたミッションのレベル 1 つにつき、ボール威力 +%（Payload） */
  missionLevelPowerPct: number;
  /** 最初の3枚の層へのダメージ +% */
  topLayersPct: number;
  /** クリティカル（基本はダメージ3倍）の確率 */
  critChance: number;
  /** 衝突ごとの威力上昇 +% */
  hitGainPct: number;
  /** 衝突ごとの威力上昇に直接足す値（代償でマイナスになる。合計は 0 未満にならない） */
  hitGainFlat: number;
  /** 衝突ごとの威力上昇を、最後にこの割合だけ減らす（Overload の代償） */
  hitGainCutPct: number;
  /** 耐久値が半分を切った層へのクリティカル率 */
  halfHpCrit: number;
  /** クリティカルのダメージ倍率への上乗せ（基本3倍） */
  critMultAdd: number;
  /** クリティカルのたびに、共有の威力が「衝突ごとの威力上昇」のこの回数分 追加で上がる */
  critChainHits: number;
  /** クリティカルのたびに、層1枚分のデータのこの割合が手に入る */
  critDataPct: number;
  /** 増殖数に直接足す個数 */
  splitAdd: number;
  /** ステージクリアのたびに手に入るフラグメント */
  clearFragments: number;
  /** ステージ開始時、共有の威力が「衝突ごとの威力上昇」のこの回数分から始まる */
  startSharedHits: number;
  /** 過剰複製の倍率 +%（上限を超えたボール1個あたりの威力） */
  overflowPct: number;
  /** ボールが上限に達している間、衝突ごとの威力上昇 +% */
  capHitGainPct: number;
  /** ボールが上限に達している間、ボール威力 +% */
  capPowerPct: number;
  /** クリアした時点でボールが上限なら、クリアボーナスにかける倍率の上乗せ（0.5 = ×1.5） */
  capClearPct: number;
  /** 同じ層を攻撃している間、1秒ごとにボール威力 +% */
  timePowerPct: number;
  /** 落ちたアドオンのレア度が1段階上がる確率 */
  dropUpgrade: number;
  /** クリティカルのとき、もう一度倍率をかける確率（クリティカル率とは別） */
  doubleCrit: number;
  /** 耐久値が半分を切った層へのダブルクリティカル率（Heartbleed+） */
  halfHpDoubleCrit: number;
  /** Persistence でゲージが戻ったあと、そのステージの間のボール威力 +%（Persistence+） */
  revivePowerPct: number;
  /** 衝突するたびに、今プレステージしたときにもらえるキーのこの割合を獲得（Typosquatting+） */
  hitKeyPct: number;
  /** ステージクリアの演出をこの割合だけ短くする（Overclock+） */
  clearFxCut: number;
  /** 1以上なら、ステージ開始時にボールが最初の層の少し上から勢いよく落ちてくる（Overclock+） */
  fastStart: number;
  /** ステージ開始から10秒間のボール威力 +% */
  startPowerPct: number;
  /** ゲージが満タンになったとき、1ステージに1回だけゲージをこの量だけ戻す（0.2 = 80% まで戻す） */
  reviveDrop: number;
  /** 最も深く到達した深度より浅いステージで、クリアボーナスにかける倍率の上乗せ（1 = ×2） */
  shallowClearPct: number;
  /** 最後の3枚の層へのダメージ +% */
  bottomLayersPct: number;
  /** 所持データの4乗根 × この値を、衝突ごとの威力上昇（強化の値）に足す（Daemon） */
  heldDataHitGain: number;
  /** 所持データの平方根 × この値を、衝突ごとの威力上昇（強化の値）に足す（Daemon+） */
  heldDataHitGainSqrt: number;
  /** プレステージでもらえるキー +%（実績9行目） */
  keyPct: number;
  /** ファイアウォールに衝突するたびに手に入る決まった量のデータ（獲得データ量の倍率はかからない） */
  hitDataFlat: number;
  /** 1以上なら、層を壊したときに余ったダメージを次の層に持ち越す */
  overkill: number;
  /** 1以上なら、過剰複製のボールにも衝突ごとの威力上昇がかかる（TIME BOMB レベル3） */
  overflowHitGain: number;
  /** 1以上なら、データが手に入らない（代償。2026-12-12 からはどのアドオンにも付かない） */
  noData: number;
  /** 獲得データ量 -%（代償。0.9 なら10分の1。合計は 99% まで） */
  dataCut: number;
  /** 耐久値が半分を切った層へのクリティカルのダメージ倍率 +倍（Heartbleed） */
  halfHpCritMultAdd: number;
  /** 上限を超えた初期ボールのうち、ステージ開始時から過剰複製にする割合（DDoS） */
  startOverflowPct: number;
  /** ボール速度 +%（マイナスもある） */
  speedPct: number;
  /** 逆探知速度 -%（正の値で遅くなる） */
  traceRedPct: number;
  /** 逆探知速度 +%（代償。正の値で速くなる） */
  tracePenaltyPct: number;
  /** 初期ボール数 +% */
  startBallsPct: number;
  /** 増殖のとき、今のボール数のこの割合を追加で増やす */
  replicatorPct: number;
  /** 獲得データ量 +% */
  dataPct: number;
  /** 逆探知ゲージが 50% 未満の間に手に入れたデータ +% */
  earlyDataPct: number;
  /** クリアボーナス +% */
  clearPct: number;
  /** ボスステージのクリアボーナス +% */
  bossClearPct: number;
  /** クリアした時点で、逆探知ゲージの残り 1% ごとのクリアボーナス +% */
  ransomPct: number;
  /** アドオンのドロップ率 +（確率） */
  dropPt: number;
  /** 層を1枚壊すたびに逆探知ゲージが回復する量（0.02 = 2%） */
  breakHeal: number;
  /** 衝突ごとに、層1枚分のデータのこの割合が手に入る */
  hitDataPct: number;
  /** 失敗したとき、そのステージで手に入れたデータ +% */
  failDataPct: number;
}

export function emptyMods(): Mods {
  return {
    powerPct: 0, powerExpAdd: 0, bossPowerPct: 0, bossMissionPowerPct: 0, lowTracePowerPct: 0, highTracePowerPct: 0, perDepthPowerPct: 0, missionLevelPowerPct: 0,
    topLayersPct: 0, critChance: 0, hitGainPct: 0, hitGainFlat: 0, hitGainCutPct: 0, halfHpCrit: 0, critMultAdd: 0,
    critChainHits: 0, critDataPct: 0, splitAdd: 0, clearFragments: 0, noData: 0, dataCut: 0, halfHpCritMultAdd: 0, startOverflowPct: 0, startSharedHits: 0,
    overflowPct: 0, capHitGainPct: 0, capPowerPct: 0, capClearPct: 0, timePowerPct: 0,
    dropUpgrade: 0, doubleCrit: 0, halfHpDoubleCrit: 0, revivePowerPct: 0, hitKeyPct: 0, clearFxCut: 0, fastStart: 0,
    startPowerPct: 0, reviveDrop: 0, shallowClearPct: 0, bottomLayersPct: 0, heldDataHitGain: 0, heldDataHitGainSqrt: 0, keyPct: 0, hitDataFlat: 0, overkill: 0, overflowHitGain: 0, speedPct: 0, traceRedPct: 0, tracePenaltyPct: 0,
    startBallsPct: 0, replicatorPct: 0, dataPct: 0, earlyDataPct: 0, clearPct: 0, bossClearPct: 0,
    ransomPct: 0, dropPt: 0, breakHeal: 0, hitDataPct: 0, failDataPct: 0,
  };
}

export type ModKey = keyof Mods;

/** 2つの効果の合計を足し合わせる */
export function addMods(into: Mods, from: Partial<Mods>): Mods {
  for (const k of Object.keys(from) as ModKey[]) into[k] += from[k] ?? 0;
  return into;
}
