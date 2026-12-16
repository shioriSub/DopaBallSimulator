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

export interface ApocalypseHandlers {
  /** 惑星を移動する（警告と確認は main.ts で出す） */
  travel(to: PlanetId): void;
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

/** 惑星の損と得（まだ作っていない惑星は出さない） */
function gimmick(id: PlanetId): { loss: string; gain: string } | null {
  if (id === 'earth') return { loss: tr('カラミティが使えない'), gain: tr('なし') };
  if (id === 'eden') return { loss: tr('なし'), gain: tr('カオスのたまる速さ +50%') };
  return null;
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
    const tabs = subs.map((t) => `<button class="sub-tab${t.id === this.sub ? ' on' : ''}${t.lock ? ' locked' : ''}" data-sub="${t.id}">${t.lock ? LOCK : ''}${t.name}</button>`).join('');
    const body = cur.lock ? `<p class="placeholder">${LOCK} <b>${cur.lock}</b></p>`
      : this.sub === 'travel' ? this.travelBody() : `<p class="placeholder">${tr('準備中です')}</p>`;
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
    this.root.querySelector<HTMLButtonElement>('[data-act="travel"]')?.addEventListener('click', () => {
      const to = this.selected;
      if (to) this.h.travel(to);
    });
  }

  /** 星間航行: 上に星図（固定）、下に選んだ惑星の情報と出発ボタン */
  private travelBody(): string {
    const s = this.save;
    const here = s.cosmic.planet;
    const sel = this.selected ?? here;
    this.selected = sel;
    return `<div class="star-map">${this.mapSvg(here, sel)}</div>${this.infoHtml(sel)}`;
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
    if (g) rows.push([tr('損'), g.loss], [tr('得'), g.gain]);
    rows.push(
      [tr('最大到達深度'), rec > 0 ? `${rec}F` : '—'],
      [tr('手に入れた残骸'), String(remnantFrom(rec))],
      [tr('文明'), destroyed ? tr('滅ぼした') : tr('深度{0}で滅ぶ', CIVILIZATION_DEPTH)],
    );
    if (buff) rows.push([destroyed ? tr('永続バフ') : tr('滅ぼすと手に入る永続バフ'), buff]);
    const ready = def.ready;
    const can = canTravel(s, id);
    const btnText = here ? tr('今いる惑星です') : !ready ? tr('準備中です') : tr('{0}へ出発する', planetName(id));
    return `<div class="planet-info">${head}
        <div class="stats-list">${rows.map(([k, v]) => `<span>${k}</span><span>${v}</span>`).join('')}</div>
        <button class="start-btn travel-btn" data-act="travel" ${can ? '' : 'disabled'}>${btnText}</button>
      </div>`;
  }
}
