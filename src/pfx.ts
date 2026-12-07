/**
 * プレステージまわりで、ほかの計算（強化の値段・アドオン・ミッション）に効くもの。
 * プレステージの強化とプレステージミッションの状況から、syncPrestige（prestige.ts）で設定する。
 * ほかのファイルから読むだけにして、循環した import を避けるため何も import しない。
 */
export const pfx = {
  /** データで買う強化の値段の倍率（先行投資で半分、MANUAL OVERRIDE で2倍） */
  costMult: 1,
  /** 効くアドオンの装備スロットの数（THIN CLIENT で2） */
  slotLimit: Infinity,
  /** 落ちるアドオンが COMMON だけか（SCRAP HEAP） */
  commonOnly: false,
  /** 通常ミッションの報酬が効かないか（AMNESIA） */
  missionRewardsOff: false,
  /** ボールの上限（NARROW BAND で50） */
  ballCap: Infinity,
};
export const BASE_PFX = { ...pfx };
