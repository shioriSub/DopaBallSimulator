/**
 * 大型DLC「COSMIC BREACH」: CALAMITY（災厄）と CHAOS（カオス）。
 *
 * - CALAMITY は惑星ごとにピックして持ち、CHAOS を使って好きなときに発動する（地球では使えない）
 * - 持続型は、再発動すると残り時間に本来の効果時間を足す（倍率は重ならない）
 * - CHAOS と効果時間は、ゲームを開いている間だけ進む（オフラインでは、たまらないし減らない）
 * - 倍率は「×N。深度100ごとに、さらに ×M」（深度はステージの深度）。威力の倍率は重力の指数のあとにかける
 *
 * 使うところは、必ず `if (COSMIC_ENABLED)` の中に置く。
 */
import { Decimal } from './big';
import {
  CALAMITY_DEPTH_STEP, CHAOS_PER_MIN, EDEN_CHAOS_RATE, PROTOSTAR_X, PROTOSTAR_X_THERMAL,
} from './config';
import { COSMIC_ENABLED } from './features';
import { tr } from './i18n';
import { chaosMax } from './travel';
import type { SaveData } from './save';
import type { Stats } from './upgrades';

export type CalamityId =
  | 'solar' | 'supernova' | 'geomagnetic' | 'fission' | 'chain' | 'swarm' | 'thermal' | 'criticality' | 'meteorShower'
  | 'gamma' | 'flood' | 'eclipse' | 'meteor' | 'pulsar' | 'protostar' | 'timeLeap' | 'golden' | 'collapse';

export interface CalamityDef {
  id: CalamityId;
  /** 効果時間（秒）。0 は即時発動 */
  time: number;
  cost: number;
  color: string;
  /** 効果を作ってあるか（作っていないものは、ピックの候補に出さない） */
  ready: boolean;
}

/** 18種類（数値は GAME_DESIGN.md 13.8 の 💡 初案） */
export const CALAMITIES: readonly CalamityDef[] = !COSMIC_ENABLED ? [] : [
  { id: 'solar', time: 300, cost: 9, color: '#ffb347', ready: true },
  { id: 'supernova', time: 30, cost: 15, color: '#ff6b6b', ready: false },
  { id: 'geomagnetic', time: 120, cost: 12, color: '#7dd3ff', ready: false },
  { id: 'fission', time: 300, cost: 9, color: '#9fff6b', ready: true },
  { id: 'chain', time: 120, cost: 12, color: '#c6ff6b', ready: false },
  { id: 'swarm', time: 300, cost: 9, color: '#e8ff9a', ready: true },
  { id: 'thermal', time: 180, cost: 9, color: '#ff5a2e', ready: true },
  { id: 'criticality', time: 300, cost: 9, color: '#ff4fa3', ready: false },
  { id: 'meteorShower', time: 300, cost: 9, color: '#7affd4', ready: false },
  { id: 'gamma', time: 30, cost: 9, color: '#b6ff3f', ready: false },
  { id: 'flood', time: 0, cost: 12, color: '#3fc8ff', ready: false },
  { id: 'eclipse', time: 0, cost: 12, color: '#c58bff', ready: false },
  { id: 'meteor', time: 300, cost: 9, color: '#ff8f3f', ready: true },
  { id: 'pulsar', time: 300, cost: 9, color: '#8fb8ff', ready: true },
  { id: 'protostar', time: 300, cost: 9, color: '#ffd166', ready: true },
  { id: 'timeLeap', time: 0, cost: 12, color: '#d4f6ff', ready: false },
  { id: 'golden', time: 120, cost: 15, color: '#ffe066', ready: false },
  { id: 'collapse', time: 120, cost: 15, color: '#a78bff', ready: false },
];

export const CALAMITY_BY_ID = Object.fromEntries(CALAMITIES.map((d) => [d.id, d])) as Record<CalamityId, CalamityDef>;

/** 画面に出す名前（英語・韓国語・中国語の画面では、それぞれの言語に訳す） */
export function calamityName(id: CalamityId): string {
  switch (id) {
    case 'solar': return tr('太陽嵐');
    case 'supernova': return tr('超新星爆発');
    case 'geomagnetic': return tr('磁気嵐');
    case 'fission': return tr('核分裂');
    case 'chain': return tr('連鎖反応');
    case 'swarm': return tr('群発');
    case 'thermal': return tr('熱異常');
    case 'criticality': return tr('臨界');
    case 'meteorShower': return tr('流星群');
    case 'gamma': return tr('ガンマ線');
    case 'flood': return tr('情報洪水');
    case 'eclipse': return tr('日食');
    case 'meteor': return tr('隕石');
    case 'pulsar': return tr('パルサー');
    case 'protostar': return tr('原始星');
    case 'timeLeap': return tr('時間跳躍');
    case 'golden': return tr('黄金律');
    case 'collapse': return tr('重力崩壊');
  }
}

// ---------- 倍率 ----------

/** 「×base。深度100ごとに、さらに ×step」の今の値 */
export function depthMult(base: number, step: number, depth: number): Decimal {
  return new Decimal(step).pow(Math.floor(Math.max(0, depth) / CALAMITY_DEPTH_STEP)).mul(base);
}

const SOLAR = { base: 1e3, step: 10 };
const FISSION_SPLIT = 10;
const FISSION_OVERFLOW = { base: 1e2, step: 10 };
/** 群発: 初期ボール数の倍率（上限を超えた分は過剰複製） */
const SWARM = { base: 1e3, step: 10 };
const THERMAL_SPEED = 3;
const THERMAL_HIT_GAIN = { base: 1e2, step: 10 };
/** 隕石・パルサーの倍率（説明文には書かず、辞典に書く） */
export const METEOR = { base: 1e3, step: 10 };
export const PULSAR = { base: 10, step: 10 };

/** 群発の今の倍率 */
function swarmMult(depth: number): number {
  return depthMult(SWARM.base, SWARM.step, depth).toNumber();
}

/** 効果の説明（今の深度での倍率も添える） */
export function calamityDesc(id: CalamityId, depth: number): string {
  const now = (m: { base: number; step: number }) => tr('今の深度では ×{0}', fmt(depthMult(m.base, m.step, depth)));
  switch (id) {
    case 'solar':
      return `${tr('ボール威力 ×{0}。深度100ごとに、さらに ×{1}', fmt(SOLAR.base), SOLAR.step)}<br><small>${now(SOLAR)}</small>`;
    case 'fission':
      return `${tr('ボールの増殖数 ×{0}。過剰複製の威力の倍率 ×{1}、深度100ごとに、さらに ×{2}', FISSION_SPLIT, fmt(FISSION_OVERFLOW.base), FISSION_OVERFLOW.step)}<br><small>${now(FISSION_OVERFLOW)}</small>`;
    case 'swarm':
      return `${tr('初期ボール数 ×{0}、深度100ごとに、さらに ×{1}。上限を超えた分は過剰複製になる。発動したときは、今のステージにもすぐボールが増える', fmt(SWARM.base), SWARM.step)}<br><small>${now(SWARM)}</small>`;
    case 'thermal':
      return `${tr('移動速度 ×{0}。衝突ごとの威力上昇 ×{1}、深度100ごとに、さらに ×{2}', THERMAL_SPEED, fmt(THERMAL_HIT_GAIN.base), THERMAL_HIT_GAIN.step)}<br><small>${now(THERMAL_HIT_GAIN)}</small>`;
    case 'meteor':
      return tr('ゆっくり昇っては急降下する隕石を呼ぶ。威力がとても高く、必ずクリティカルになる。壊した層を貫いて、次の層へ落ちていく');
    case 'pulsar':
      return tr('画面の上から弾を撃つパルサーを呼ぶ。増殖数が多いほど、弾が増える。弾が多いときは1本のレーザーにまとまり、層を壊したときに余ったダメージを次の層に持ち越す');
    case 'protostar':
      return tr('当たるたびに速く強くなる原始星を呼ぶ。育った強さは、効果時間が続くあいだ残る');
    default:
      return tr('準備中です');
  }
}

/** 倍率の表示（1,000 まではそのまま、それより大きければ 1e5 の形） */
function fmt(d: Decimal | number): string {
  const v = new Decimal(d);
  return v.lt(1e4) ? v.toNumber().toLocaleString('en-US') : `1e${Math.round(v.log10())}`;
}

/** 発動中の CALAMITY の効果を、能力値にかける（ステージの深度で倍率を決める） */
export function applyCalamity(st: Stats, save: SaveData, depth: number): Stats {
  if (!COSMIC_ENABLED) return st;
  const on = (id: CalamityId) => (save.cosmic.active[id] ?? 0) > 0;
  if (!(['solar', 'fission', 'swarm', 'thermal', 'meteor', 'pulsar', 'protostar'] as const).some(on)) return st;
  const out = { ...st };
  // 特殊ボール（倍率は重力の指数のあとにかける。sim.ts）
  if (on('meteor')) out.meteorMult = depthMult(METEOR.base, METEOR.step, depth);
  if (on('pulsar')) out.pulsarMult = depthMult(PULSAR.base, PULSAR.step, depth);
  if (on('protostar')) {
    out.protostar = save.cosmic.protostar;
    out.protoX = on('thermal') ? PROTOSTAR_X_THERMAL : PROTOSTAR_X;
  }
  if (on('solar')) out.postExpPower = st.postExpPower.mul(depthMult(SOLAR.base, SOLAR.step, depth));
  if (on('fission')) {
    out.split = st.split * FISSION_SPLIT;
    out.splitRaw = st.splitRaw * FISSION_SPLIT;
    out.overflowX = st.overflowX * depthMult(FISSION_OVERFLOW.base, FISSION_OVERFLOW.step, depth).toNumber();
  }
  if (on('swarm')) {
    out.startBalls = Math.round(st.startBalls * swarmMult(depth));
    out.startOverflowAll = true;
  }
  if (on('thermal')) {
    const m = depthMult(THERMAL_HIT_GAIN.base, THERMAL_HIT_GAIN.step, depth);
    out.speed = st.speed * THERMAL_SPEED;
    out.hitGain = st.hitGain.mul(m);
    out.hitGainAtCap = st.hitGainAtCap.mul(m);
  }
  return out;
}

// ---------- CHAOS と発動 ----------

/** CALAMITY が使える惑星か（地球では使えない） */
export function calamityUsable(save: SaveData): boolean {
  return save.sing.apocalypse && save.cosmic.planet !== 'earth';
}

/** CHAOS が1秒にたまる量 */
export function chaosRate(save: SaveData): number {
  if (!calamityUsable(save)) return 0;
  return (CHAOS_PER_MIN / 60) * (save.cosmic.planet === 'eden' ? EDEN_CHAOS_RATE : 1);
}

export function canActivate(save: SaveData, id: CalamityId): boolean {
  const def = CALAMITY_BY_ID[id];
  return !!def && def.ready && calamityUsable(save) && save.cosmic.calamities.includes(id) && save.cosmic.chaos >= def.cost;
}

/** 発動する。持続型は残り時間に本来の効果時間を足す。発動できなければ false */
export function activate(save: SaveData, id: CalamityId): boolean {
  if (!canActivate(save, id)) return false;
  const def = CALAMITY_BY_ID[id];
  const c = save.cosmic;
  c.chaos -= def.cost;
  if (def.time > 0) c.active[id] = (c.active[id] ?? 0) + def.time;
  c.activated = true;
  return true;
}

/**
 * CHAOS をためて、効果時間を減らす（ゲームを開いている間だけ呼ぶ）。
 * 効果が切れた CALAMITY を返す
 */
export function tickCalamity(save: SaveData, dt: number): CalamityId[] {
  const c = save.cosmic;
  if (!calamityUsable(save)) return [];
  c.chaos = Math.min(chaosMax(save), c.chaos + chaosRate(save) * dt);
  const ended: CalamityId[] = [];
  for (const id of Object.keys(c.active) as CalamityId[]) {
    c.active[id] -= dt;
    if (c.active[id] <= 0) {
      delete c.active[id];
      ended.push(id);
      // 原始星の育った強さは、効果が切れたらなくなる
      if (id === 'protostar') c.protostar = { hits: 0, log: 0 };
    }
  }
  return ended;
}

// ---------- ピック ----------

/** EDEN の最初の訪問で出す候補（GAME_DESIGN.md 13.9） */
const TUTORIAL_PICKS: Record<'arrival' | 'singularity', CalamityId[]> = {
  arrival: ['solar', 'swarm', 'thermal'],
  singularity: ['meteor', 'pulsar', 'protostar'],
};

/**
 * 無料ピックの候補（3つ。出せるものがなければ null）。
 * EDEN の最初の訪問では固定、それ以外はまだ持っていないものからランダム
 */
export function freePick(save: SaveData, when: 'arrival' | 'singularity', rand: () => number = Math.random): CalamityId[] | null {
  if (!COSMIC_ENABLED || save.cosmic.planet === 'earth') return null;
  const owned = save.cosmic.calamities;
  const ok = (id: CalamityId) => CALAMITY_BY_ID[id]?.ready && !owned.includes(id);
  let list: CalamityId[];
  if (save.cosmic.tutorial) list = TUTORIAL_PICKS[when].filter(ok);
  else {
    const pool = CALAMITIES.map((d) => d.id).filter(ok);
    list = [];
    while (list.length < 3 && pool.length > 0) list.push(...pool.splice(Math.floor(rand() * pool.length), 1));
  }
  return list.length > 0 ? list : null;
}

/**
 * これから無料ピックできる機会（カラミティ一覧に点線の枠で出す）。
 * 追加ピックの機会を足すときは、ここに1つずつ足す
 */
export function upcomingPicks(save: SaveData): string[] {
  if (!COSMIC_ENABLED || save.cosmic.planet === 'earth') return [];
  const out: string[] = [];
  if (save.sing.count === 0) out.push(tr('シンギュラリティ達成時に獲得可能'));
  return out;
}

/** ピックの候補から1つ選ぶ */
export function choosePick(save: SaveData, id: CalamityId): boolean {
  const c = save.cosmic;
  if (!c.pick?.includes(id)) return false;
  if (!c.calamities.includes(id)) c.calamities.push(id);
  c.pick = null;
  return true;
}
