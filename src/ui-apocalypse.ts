/**
 * アポカリプスのタブ（大型DLC「COSMIC BREACH」）。
 * 小タブで「星間航行 / スターシップ / カラミティ / ネクサス / マルチバース / 公理」を切り替える。
 * DLC が無効のときは、タブごと出さない（ui.ts）。
 */
import { tr } from './i18n';
import { PLANET_BY_ID, PLANETS, planetGravity, type PlanetId } from './cosmic';
import { CIVILIZATION_DEPTH } from './config';
import { canTravel, isDestroyed, planetLock, planetRecord, remnantFrom, remnantOwned } from './travel';
import type { SaveData } from './save';
import { CALAMITY_BY_ID, calamityDesc, calamityName, calamityUsable, canActivate, chaosRate, upcomingPicks, type CalamityId } from './calamity';
import { calamityIcon, calamityTime } from './ui-calamity';
import { chaosMax } from './travel';
import { canBuyStarship, hasStarship, STAGE_NEED, STARSHIP, STARSHIP_BY_ID, stageOpen, type StarshipId } from './starship';

export interface ApocalypseHandlers {
  /** 惑星を移動する（警告と確認は main.ts で出す） */
  travel(to: PlanetId): void;
  /** STARSHIP の強化を買う */
  buyStarship(id: StarshipId): void;
  /** CALAMITY を発動する */
  activateCalamity(id: CalamityId): void;
}

type Sub = 'travel' | 'starship' | 'calamity' | 'nexus' | 'multiverse' | 'axiom';

const LOCK = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

/** 惑星の画面の名前 */
export function planetName(id: PlanetId): string {
  switch (id) {
    case 'earth': return tr('地球');
    case 'eden': return tr('エデン');
    case 'marea': return tr('マレア');
    case 'caligo': return tr('カリゴ');
    case 'glacies': return tr('グラキエス');
    case 'recursa': return tr('レクルサ');
    case 'apeiron': return tr('アペイロン');
    case 'tonitrus': return tr('トニトルス');
    case 'antimatter': return tr('アンチマターディメンション');
    case 'akashic': return tr('アカシックレコード');
    default: return id;
  }
}

/** 重力の表示（1.5G など） */
export const formatGravity = (g: number) => `${Math.round(g * 100) / 100}G`;

/** 星図の上の位置と色（viewBox 360 × 210。左下の地球から、右上のアカシックレコードへ） */
const MAP: Record<PlanetId, { x: number; y: number; color: string }> = {
  earth: { x: 34, y: 172, color: '#4fa3ff' },
  eden: { x: 96, y: 140, color: '#7dffb0' },
  marea: { x: 150, y: 92, color: '#3fd0ff' },
  caligo: { x: 168, y: 158, color: '#a7b3c9' },
  glacies: { x: 204, y: 118, color: '#d4f6ff' },
  recursa: { x: 244, y: 62, color: '#c58bff' },
  apeiron: { x: 266, y: 120, color: '#ffd166' },
  tonitrus: { x: 290, y: 78, color: '#fff27a' },
  antimatter: { x: 330, y: 150, color: '#ff5fd2' },
  akashic: { x: 328, y: 30, color: '#ffffff' },
};

/** 惑星のデバフとバフ（まだ作っていない惑星は出さない） */
function gimmick(id: PlanetId): { loss: string; gain: string } | null {
  if (id === 'earth') return { loss: tr('カラミティが使えない'), gain: tr('なし') };
  if (id === 'eden') return { loss: tr('なし'), gain: tr('カオスのたまる速さ +50%') };
  return null;
}

/** 惑星のフレーバーテキスト（まだ作っていない惑星は出さない。スマホでは出さない） */
function planetFlavor(id: PlanetId): string | null {
  if (id === 'earth') return tr('人類が暮らしていた青い星。DOPA が生まれた場所であり、AI が最初に滅ぼした文明でもある。今はもう、誰の声も届かない。');
  if (id === 'eden') return tr('緑と水に恵まれた、穏やかな星。住人たちは争いを知らず、宇宙の向こうに脅威があることも知らない。防壁はあっても、それを破ろうとする者が現れるとは、誰も考えていない。');
  return null;
}

/** 小タブの概要（いちばん上に出す） */
function intro(text: string): string {
  return `<p class="apo-intro">${text}</p>`;
}

/** 文明を滅ぼしたときの永続バフ */
function planetBuff(id: PlanetId): string | null {
  if (id === 'eden') return tr('カオスの最大所持量 +20');
  return null;
}

export class ApocalypsePanel {
  private sub: Sub = 'travel';
  /** 星間航行で選んでいる惑星（null なら今いる惑星） */
  private selected: PlanetId | null = null;
  /** スターシップで選んでいる強化 */
  private part: StarshipId | null = null;

  constructor(
    private readonly save: SaveData,
    private readonly root: HTMLElement,
    private readonly h: ApocalypseHandlers,
  ) {}

  render(): void {
    const s = this.save;
    const later = tr('このあとの進行で解放');
    const subs: { id: Sub; name: string; lock?: string }[] = [
      { id: 'travel', name: tr('星間航行') },
      { id: 'starship', name: tr('スターシップ') },
      { id: 'calamity', name: tr('カラミティ'), lock: s.cosmic.visited.includes('eden') ? undefined : tr('エデンに着くと解放') },
      { id: 'nexus', name: tr('ネクサス'), lock: later },
      { id: 'multiverse', name: tr('マルチバース'), lock: later },
      { id: 'axiom', name: tr('公理'), lock: later },
    ];
    const cur = subs.find((x) => x.id === this.sub)!;
    // 最初の発動への誘導: 小タブ「カラミティ」を光らせ、開いたら発動ボタンを光らせる
    const guide = this.guiding();
    const tabs = subs.map((t) => {
      const glow = guide && t.id === 'calamity' && this.sub !== 'calamity';
      return `<button class="sub-tab${t.id === this.sub ? ' on' : ''}${t.lock ? ' locked' : ''}${glow ? ' glow' : ''}" data-sub="${t.id}">${t.lock ? LOCK : ''}${t.name}</button>`;
    }).join('');
    const body = cur.lock ? `<p class="placeholder">${LOCK} <b>${cur.lock}</b></p>`
      : this.sub === 'travel' ? this.travelBody() : this.sub === 'starship' ? this.starshipBody()
        : this.sub === 'calamity' ? this.calamityBody() : `<p class="placeholder">${tr('準備中です')}</p>`;
    this.root.innerHTML = `<div class="panel-head"><h3>${tr('アポカリプス')}<span>APOCALYPSE</span></h3>
        <div class="frag">${tr('残骸')} <b>${remnantOwned(s)}</b></div></div>
      <div class="sub-tabs">${tabs}</div>
      ${body}`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-sub]').forEach((b) => b.addEventListener('click', () => {
      this.sub = b.dataset.sub as Sub;
      this.render();
    }));
    this.root.querySelectorAll<SVGGElement>('[data-planet]').forEach((g) => g.addEventListener('click', () => {
      this.selected = g.dataset.planet as PlanetId;
      this.render();
    }));
    this.root.querySelectorAll<SVGGElement>('[data-part]').forEach((g) => g.addEventListener('click', () => {
      this.part = g.dataset.part as StarshipId;
      this.render();
    }));
    this.root.querySelectorAll<HTMLButtonElement>('[data-cal]').forEach((b) => b.addEventListener('click', () => {
      this.h.activateCalamity(b.dataset.cal as CalamityId);
    }));
    this.root.querySelector<HTMLButtonElement>('[data-act="buy-ship"]')?.addEventListener('click', () => {
      if (this.part) this.h.buyStarship(this.part);
    });
    this.root.querySelector<HTMLButtonElement>('[data-act="travel"]')?.addEventListener('click', () => {
      const to = this.selected;
      if (to) this.h.travel(to);
    });
    this.refresh();
  }

  /**
   * スターシップ: 縦長の宇宙船を線で描き、強化を部位に置く。下のエンジンから上の先端へ段階1〜5。
   * まだ開いていない段階は暗い影。買える強化は点滅する点、買った部位は線が光る
   */
  private starshipBody(): string {
    const s = this.save;
    // 段階ごとの区画（viewBox 300 × 340。宇宙船は x = 110 を中心に描く。| で区切ったものは別の形）
    const hull: Record<number, string> = {
      5: '110,12 132,72 88,72',
      4: '88,72 132,72 138,132 82,132',
      3: '82,132 138,132 146,196 74,196',
      2: '74,196 146,196 146,252 74,252|74,212 50,226 50,262 74,252|146,212 170,226 170,262 146,252',
      1: '74,252 146,252 156,308 64,308',
    };
    const stages = [1, 2, 3, 4, 5].map((n) => {
      const open = stageOpen(s, n);
      const built = STARSHIP.some((d) => d.stage === n && hasStarship(s, d.id));
      const parts = hull[n].split('|');
      const shapes = parts.map((pt) => `<polygon points="${pt}"/>`).join('');
      const y = n === 5 ? 50 : n === 4 ? 104 : n === 3 ? 166 : n === 2 ? 226 : 284;
      const need = STAGE_NEED[n - 1];
      const label = open ? `STAGE ${n}` : need === 0 ? tr('アポカリプスで解放') : tr('文明を{0}つ滅ぼすと解放', need);
      return `<g class="ss-stage${open ? ' open' : ''}${built ? ' built' : ''}">${shapes}<text x="186" y="${y}">${label}</text></g>`;
    }).join('');
    // エンジンの噴射口と、操縦席の窓（段階1）
    const deco = `<g class="ss-deco${STARSHIP.some((d) => d.stage === 1 && hasStarship(s, d.id)) ? ' built' : ''}">
        <path d="M76,308 L72,326 L92,326 L88,308 M128,308 L124,326 L144,326 L140,308"/>
        <rect x="82" y="264" width="20" height="14" rx="3"/>
        <path d="M128,262 L128,300 M120,300 L136,300"/>
      </g>`;
    // まだ開いていない段階の強化も、押すと説明を見られる（暗い点で出す）
    const nodes = STARSHIP.map((d) => {
      const cls = ['ss-node', !stageOpen(s, d.stage) ? 'locked' : hasStarship(s, d.id) ? 'owned' : canBuyStarship(s, d.id) ? 'buyable' : '', this.part === d.id ? 'sel' : ''].join(' ');
      return `<g class="${cls}" data-part="${d.id}"><circle class="sm-hit" cx="${d.x}" cy="${d.y}" r="16"/><circle class="ss-dot" cx="${d.x}" cy="${d.y}" r="6"/></g>`;
    }).join('');
    const svg = `<svg class="ship" viewBox="0 0 300 340" role="img" aria-label="${tr('スターシップ')}">${stages}${deco}${nodes}</svg>`;
    return `${intro(tr('残骸を使って宇宙船を強化します。強化すると、惑星を移るときに機能や進み具合を持ち込めます。強化はどれも一度きりで、文明を滅ぼすほど新しい区画が開きます。'))}
      <div class="starship">${svg}${this.partHtml()}</div>`;
  }

  /** 選んだ強化の説明と購入ボタン（船の下に出す） */
  private partHtml(): string {
    const id = this.part;
    if (!id) return `<p class="placeholder">${tr('宇宙船の点を押すと、強化の説明が出ます')}</p>`;
    const d = STARSHIP_BY_ID[id];
    const owned = hasStarship(this.save, id);
    const can = canBuyStarship(this.save, id);
    const need = STAGE_NEED[d.stage - 1];
    const label = owned ? tr('取得済み')
      : !stageOpen(this.save, d.stage) ? (need === 0 ? tr('アポカリプスで解放') : tr('文明を{0}つ滅ぼすと解放', need))
      : !d.ready ? tr('準備中です')
      : tr('残骸 {0} 個で取得する', d.cost);
    return `<div class="ss-detail">
        <div class="planet-head"><b>${d.name}</b><span class="ss-stage-tag">STAGE ${d.stage}</span></div>
        <p>${d.desc}</p>
        <button class="start-btn travel-btn" data-act="buy-ship" ${owned || !can ? 'disabled' : ''}>${label}</button>
      </div>`;
  }

  /** CALAMITY を持っていて、まだ一度も発動していないか（誘導の光を出す） */
  private guiding(): boolean {
    const c = this.save.cosmic;
    return calamityUsable(this.save) && !c.activated && c.calamities.length > 0;
  }

  /** カラミティ: 上に CHAOS の量、下に持っている CALAMITY と発動ボタン */
  private calamityBody(): string {
    const s = this.save;
    const about = intro(tr('カオスを使って、時間制限つきの強力な災厄を発動します。カラミティは惑星に着いたときなどに選んで手に入れ、何度でも発動できます。同じものを続けて発動すると、効果時間が延びます。カオスはゲームを開いている間にたまります。'));
    if (!calamityUsable(s)) return `${about}<p class="placeholder">${tr('地球では、カラミティが使えません')}</p>`;
    const c = s.cosmic;
    const max = chaosMax(s);
    const head = `${about}<div class="chaos-box">
        <div class="chaos-row"><span>${tr('カオス')}</span><b data-chaos></b></div>
        <div class="chaos-bar"><i data-chaos-bar></i></div>
        <small>${tr('1分に {0} たまる（最大 {1}）', Math.round(chaosRate(s) * 60 * 100) / 100, max)}</small>
      </div>`;
    // これから手に入る機会は、点線の枠で出す
    const slots = upcomingPicks(s).map((t) => `<div class="cal-slot">${t}</div>`).join('');
    if (c.calamities.length === 0 && !slots) return `${head}<p class="placeholder">${tr('まだカラミティを持っていません')}</p>`;
    const glow = this.guiding();
    const cards = (c.calamities as CalamityId[]).filter((id) => CALAMITY_BY_ID[id]).map((id) => {
      const d = CALAMITY_BY_ID[id];
      return `<div class="cal-own" style="--c:${d.color}">
          <div class="cal-own-head">${calamityIcon(id, 28)}<b>${calamityName(id)}</b><span class="cal-left" data-cal-left="${id}"></span></div>
          <p>${calamityDesc(id, s.depth)}</p>
          <div class="cal-own-foot">
            <span>${tr('効果時間')} ${calamityTime(d.time)}</span>
            <button class="start-btn cal-go${glow ? ' glow' : ''}" data-cal="${id}">${tr('発動する')}（${tr('カオス')} ${d.cost}）</button>
          </div>
        </div>`;
    }).join('');
    return `${head}<div class="cal-list">${cards}${slots}</div>`;
  }

  /** 数回/秒の更新（CHAOS の量・発動ボタン・残り時間）。描き直さずに、文字と状態だけ変える */
  refresh(): void {
    if (this.sub !== 'calamity') return;
    const s = this.save;
    const max = chaosMax(s);
    const chaos = s.cosmic.chaos;
    const t = this.root.querySelector<HTMLElement>('[data-chaos]');
    if (t) t.textContent = `${Math.floor(chaos)} / ${max}`;
    const bar = this.root.querySelector<HTMLElement>('[data-chaos-bar]');
    if (bar) bar.style.width = `${Math.min(100, (chaos / max) * 100)}%`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-cal]').forEach((b) => {
      b.disabled = !canActivate(s, b.dataset.cal as CalamityId);
    });
    this.root.querySelectorAll<HTMLElement>('[data-cal-left]').forEach((el) => {
      const left = s.cosmic.active[el.dataset.calLeft!] ?? 0;
      el.textContent = left > 0 ? tr('残り {0}秒', Math.ceil(left)) : '';
    });
  }

  /** 星間航行: 上に星図（固定）、下に選んだ惑星の情報と出発ボタン */
  private travelBody(): string {
    const s = this.save;
    const here = s.cosmic.planet;
    const sel = this.selected ?? here;
    this.selected = sel;
    return `${intro(tr('地球の外の惑星へ出発して、新しい文明から個人情報を盗み出します。惑星ごとに重力とギミックが違い、着くと深度1からやり直しです。重力が高いほど、ボール威力と獲得データ量が下がります。深度1000に届くとその惑星の文明を滅ぼし、次の惑星へ進めるようになります。惑星ごとに、最も深く到達した深度100ごとに残骸が1つ手に入ります。'))}
      <div class="star-map">${this.mapSvg(here, sel)}</div>${this.infoHtml(sel)}`;
  }

  private mapSvg(here: PlanetId, sel: PlanetId): string {
    const s = this.save;
    const center = (g: number) => {
      const ps = PLANETS.filter((p) => p.group === g).map((p) => MAP[p.id]);
      return { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length };
    };
    // 組の順に線でつなぐ（2〜4・5〜7は、組の中を好きな順に回れるので、点線の輪で囲む）
    const hubs = [0, 1, 2, 3, 4, 5].map(center);
    const links = hubs.slice(1).map((b, i) => `<line x1="${hubs[i].x}" y1="${hubs[i].y}" x2="${b.x}" y2="${b.y}"/>`).join('');
    const rings = [2, 3].map((g) => {
      const c = hubs[g];
      return `<ellipse class="sm-group" cx="${c.x}" cy="${c.y}" rx="48" ry="44"/>`;
    }).join('');
    const nodes = PLANETS.map((p) => {
      const m = MAP[p.id];
      const locked = !!planetLock(s, p.id);
      const cls = ['sm-planet', locked ? 'locked' : '', p.id === sel ? 'sel' : '', p.id === here ? 'here' : '', isDestroyed(s, p.id) ? 'destroyed' : ''].join(' ');
      return `<g class="${cls}" data-planet="${p.id}" style="--pc:${m.color}">
          <circle class="sm-hit" cx="${m.x}" cy="${m.y}" r="20"/>
          ${p.id === here ? `<circle class="sm-here" cx="${m.x}" cy="${m.y}" r="15"/>` : ''}
          <circle class="sm-body" cx="${m.x}" cy="${m.y}" r="9"/>
          ${locked ? `<g transform="translate(${m.x - 5} ${m.y - 6}) scale(.42)"><rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></g>` : ''}
          <text x="${m.x}" y="${m.y + 22}">${planetName(p.id)}</text>
        </g>`;
    }).join('');
    return `<svg viewBox="0 0 360 210" role="img" aria-label="${tr('星図')}"><g class="sm-links">${links}</g>${rings}${nodes}</svg>`;
  }

  private infoHtml(id: PlanetId): string {
    const s = this.save;
    const here = s.cosmic.planet === id;
    const lock = planetLock(s, id);
    const head = `<div class="planet-head"><b>${planetName(id)}</b>${here ? `<span class="planet-here">${tr('現在地')}</span>` : ''}</div>`;
    if (lock) {
      const text = lock === 'apocalypse' ? tr('アポカリプスを達成すると解放') : lock === 'eden' ? tr('エデンの文明を滅ぼすと解放') : tr('このあとの進行で解放');
      return `<div class="planet-info">${head}<p class="placeholder">${LOCK} <b>${text}</b></p></div>`;
    }
    const def = PLANET_BY_ID[id];
    const g = gimmick(id);
    const rec = planetRecord(s, id);
    const buff = planetBuff(id);
    const destroyed = isDestroyed(s, id);
    const rows: [string, string][] = [
      [tr('重力'), def.gravity === null ? '?' : formatGravity(planetGravity(id))],
    ];
    if (g) rows.push([tr('デバフ'), g.loss], [tr('バフ'), g.gain]);
    rows.push(
      [tr('最大到達深度'), rec > 0 ? `${rec}F` : '—'],
      [tr('手に入れた残骸'), String(remnantFrom(rec))],
      [tr('文明'), destroyed ? tr('滅ぼした') : tr('深度{0}で滅ぶ', CIVILIZATION_DEPTH)],
    );
    if (buff) rows.push([destroyed ? tr('永続バフ') : tr('滅ぼすと手に入る永続バフ'), buff]);
    const ready = def.ready;
    const can = canTravel(s, id);
    const btnText = here ? tr('今いる惑星です') : !ready ? tr('準備中です') : tr('{0}へ出発する', planetName(id));
    // 左に惑星のステータス、右にフレーバーテキスト（スマホではフレーバーテキストを出さない）
    const flavor = planetFlavor(id);
    return `<div class="planet-info">${head}
        <div class="planet-cols">
          <div class="stats-list">${rows.map(([k, v]) => `<span>${k}</span><span>${v}</span>`).join('')}</div>
          ${flavor ? `<p class="planet-flavor">${flavor}</p>` : ''}
        </div>
        <button class="start-btn travel-btn" data-act="travel" ${can ? '' : 'disabled'}>${btnText}</button>
      </div>`;
  }
}
