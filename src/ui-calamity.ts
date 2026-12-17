/**
 * 大型DLC: CALAMITY の画面。
 * - ピック画面（ゲームを止めて、3枚のカードを中央から広げる。「あとで選ぶ」はない）
 * - 発動したときの演出（ゲーム画面の中央に、アイコンと名前。下からフェードインして上へ消える。続けて発動したら順番に出す）
 * - 発動中のアイコン（ゲーム画面の右上。残りの効果時間を出す）
 * 使うところは、必ず `if (COSMIC_ENABLED)` の中に置く。
 */
import { CALAMITY_BY_ID, calamityDesc, calamityName, type CalamityId } from './calamity';
import { tr } from './i18n';
import type { SaveData } from './save';

const ICONS: Partial<Record<CalamityId, string>> = {
  solar: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  fission: '<circle cx="12" cy="12" r="2"/><circle cx="5.5" cy="7" r="2.5"/><circle cx="18.5" cy="17" r="2.5"/><circle cx="18.5" cy="7" r="2.5"/><circle cx="5.5" cy="17" r="2.5"/><path d="M7.5 8.5 10.3 10.8M13.7 13.2l2.8 2.3M16.5 8.5l-2.8 2.3M10.3 13.2l-2.8 2.3"/>',
  swarm: '<circle cx="12" cy="5" r="2"/><circle cx="6" cy="10" r="2"/><circle cx="18" cy="10" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="4.5" cy="17.5" r="2"/><circle cx="10" cy="19" r="2"/><circle cx="15.5" cy="18" r="2"/><circle cx="20" cy="16" r="1.5"/>',
  thermal: '<path d="M12 2.5c.6 3.6 5.5 5.7 5.5 11.5a5.5 5.5 0 0 1-11 0c0-2.8 1.6-4.7 2.9-5.8.1 2.6 1.2 3.8 2.3 3.8.4-3.8-.7-6 .3-9.5z"/><path d="M12 21a2.3 2.3 0 0 1-2.3-2.3c0-1.6 1.4-2.3 2.3-4 .9 1.7 2.3 2.4 2.3 4A2.3 2.3 0 0 1 12 21z"/>',
  meteor: '<circle cx="15.5" cy="15.5" r="4.5"/><path d="M3 3l8.5 8.5M8 2.5l5 5M2.5 8l5 5"/>',
  pulsar: '<circle cx="12" cy="12" r="2.6"/><path d="M12 2v6M12 16v6M6 12H3M21 12h-3"/><ellipse cx="12" cy="12" rx="9" ry="3.2"/>',
  protostar: '<path d="M12 12a1.8 1.8 0 1 1 1.8 1.8 3.8 3.8 0 1 1-3.8-3.8 5.8 5.8 0 1 1 5.8 5.8A7.8 7.8 0 0 1 8 8"/>',
};
const GENERIC = '<path d="M12 3l9 9-9 9-9-9z"/>';

/** CALAMITY のアイコン（線で描く） */
export function calamityIcon(id: CalamityId, size = 24): string {
  return `<svg class="cal-icon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[id] ?? GENERIC}</svg>`;
}

/** 効果時間の表示（即時発動なら「即時」） */
export function calamityTime(sec: number): string {
  return sec > 0 ? tr('{0}秒', sec) : tr('即時');
}

/** 残り時間（m:ss） */
function clock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * ピック画面を出す。選ぶまで閉じない（ゲームは止まる。止めるのは main.ts で、この画面が出ているかで見る）
 */
export function showPick(ids: CalamityId[], depth: number, onChoose: (id: CalamityId) => void): void {
  document.querySelector('.cal-pick')?.remove();
  const el = document.createElement('div');
  el.className = 'cal-pick';
  const mid = (ids.length - 1) / 2;
  el.innerHTML = `<div class="cal-pick-box">
      <div class="cal-pick-title">CALAMITY</div>
      <p class="cal-pick-sub">${tr('災厄を1つ選んでください')}</p>
      <div class="cal-cards">${ids.map((id, i) => {
        const d = CALAMITY_BY_ID[id];
        return `<button class="cal-card" data-pick="${id}" style="--c:${d.color};--off:${mid - i};--i:${i}">
            ${calamityIcon(id, 40)}
            <b>${calamityName(id)}</b>
            <span class="cal-card-desc">${calamityDesc(id, depth)}</span>
            <span class="cal-card-meta">${tr('効果時間')} ${calamityTime(d.time)} / ${tr('カオス')} ${d.cost}</span>
          </button>`;
      }).join('')}</div>
    </div>`;
  el.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((b) => b.addEventListener('click', () => {
    el.remove();
    onChoose(b.dataset.pick as CalamityId);
  }));
  document.body.appendChild(el);
}

export function pickOpen(): boolean {
  return !!document.querySelector('.cal-pick');
}

/** ゲーム画面の上の、発動の演出と発動中のアイコン */
export class CalamityView {
  private readonly icons: HTMLDivElement;
  private readonly banner: HTMLDivElement;
  private queue: { id: CalamityId; small: boolean }[] = [];
  private playing = false;
  private shown = '';

  constructor(field: HTMLElement) {
    this.icons = document.createElement('div');
    this.icons.className = 'cal-active';
    this.banner = document.createElement('div');
    this.banner.className = 'cal-banner';
    this.banner.hidden = true;
    this.banner.addEventListener('animationend', () => {
      this.banner.hidden = true;
      this.playing = false;
      this.next();
    });
    field.append(this.icons, this.banner);
  }

  /** 発動の演出を出す（出している途中なら、終わってから順番に出す）。small: 演出を減らしている人には短く・小さく */
  announce(id: CalamityId, small: boolean): void {
    this.queue.push({ id, small });
    this.next();
  }

  private next(): void {
    if (this.playing) return;
    const it = this.queue.shift();
    if (!it) return;
    this.playing = true;
    const d = CALAMITY_BY_ID[it.id];
    this.banner.className = `cal-banner${it.small ? ' small' : ''}`;
    this.banner.style.setProperty('--c', d.color);
    this.banner.innerHTML = `${calamityIcon(it.id, it.small ? 30 : 56)}<b>${calamityName(it.id)}</b>`;
    this.banner.hidden = false;
  }

  /** 右上のアイコンと残り時間（毎フレーム呼ぶ。並びが変わったときだけ作り直す） */
  update(save: SaveData): void {
    const active = save.cosmic.active;
    const ids = (Object.keys(active) as CalamityId[]).filter((id) => CALAMITY_BY_ID[id]);
    const key = ids.join(',');
    if (key !== this.shown) {
      this.shown = key;
      this.icons.innerHTML = ids.map((id) => `<div class="cal-chip" style="--c:${CALAMITY_BY_ID[id].color}" title="${calamityName(id)}">${calamityIcon(id, 18)}<span data-left="${id}"></span></div>`).join('');
    }
    for (const id of ids) {
      const span = this.icons.querySelector<HTMLElement>(`[data-left="${id}"]`);
      const text = clock(active[id]);
      if (span && span.textContent !== text) span.textContent = text;
    }
  }
}
