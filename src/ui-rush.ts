/**
 * バックドアと DOPA RUSH の画面（ボールのエリアの上に重ねる HTML）。
 * 時間の管理は rush.ts の RushClock、効果は main.ts で行う。
 */
import { BACKDOOR_SECONDS } from './rush';
import { tr } from './i18n';

const DOOR_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18H6z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 6h6v15H9z" fill="currentColor" opacity=".35"/><circle cx="13.5" cy="13" r="1" fill="currentColor"/></svg>';

export class RushView {
  private readonly door: HTMLButtonElement;
  private readonly edge: HTMLDivElement;
  private readonly hud: HTMLDivElement;
  private readonly combo: HTMLElement;
  private readonly timer: HTMLElement;
  private readonly summary: HTMLDivElement;
  private summaryTimer = 0;

  constructor(field: HTMLElement, onOpen: () => void) {
    this.edge = el('div', 'rush-edge');
    this.hud = el('div', 'rush-hud');
    this.hud.innerHTML = '<div class="rush-title">DOPA RUSH <b></b></div><div class="rush-combo"></div>';
    this.timer = this.hud.querySelector('b')!;
    this.combo = this.hud.querySelector('.rush-combo')!;
    this.summary = el('div', 'rush-summary');
    this.door = document.createElement('button');
    this.door.className = 'backdoor';
    this.door.setAttribute('aria-label', tr('バックドアを開いて DOPA RUSH を始める'));
    this.door.innerHTML = `${DOOR_ICON}<span>BACKDOOR</span><i style="animation-duration:${BACKDOOR_SECONDS}s"></i>`;
    this.door.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      onOpen();
    });
    for (const n of [this.edge, this.hud, this.summary, this.door]) n.hidden = true;
    field.append(this.edge, this.hud, this.summary, this.door);
  }

  /** バックドアを出す（場所は毎回ランダム。端と上下の表示には重ねない） */
  showBackdoor(): void {
    const d = this.door;
    d.style.left = `${12 + Math.random() * 62}%`;
    d.style.top = `${22 + Math.random() * 50}%`;
    // 残り時間のバーのアニメーションを最初から
    const bar = d.querySelector('i')!;
    bar.style.animation = 'none';
    void bar.offsetWidth;
    bar.style.animation = '';
    bar.style.animationDuration = `${BACKDOOR_SECONDS}s`;
    d.hidden = false;
  }

  hideBackdoor(): void {
    this.door.hidden = true;
  }

  startRush(): void {
    this.door.hidden = true;
    this.summary.hidden = true;
    this.edge.hidden = false;
    this.hud.hidden = false;
    this.combo.textContent = '';
  }

  setTime(left: number): void {
    const text = `${Math.max(0, Math.ceil(left))}s`;
    if (this.timer.textContent !== text) this.timer.textContent = text;
  }

  setCombo(n: number): void {
    this.combo.textContent = `×${n} BREACH`;
    // 数が増えるたびに少し跳ねる
    this.combo.classList.remove('bump');
    void this.combo.offsetWidth;
    this.combo.classList.add('bump');
  }

  /** ラッシュが終わったときのまとめ（4秒で消える） */
  endRush(stages: number, layers: number, data: string): void {
    this.edge.hidden = true;
    this.hud.hidden = true;
    this.summary.innerHTML = `<b>DOPA RUSH</b><span>${tr('{0} ステージ突破', stages)} ／ ${tr('{0} 層破壊', layers)}</span><span class="rush-data">+${data}</span>`;
    this.summary.hidden = false;
    clearTimeout(this.summaryTimer);
    this.summaryTimer = window.setTimeout(() => { this.summary.hidden = true; }, 4000);
  }
}

function el(tag: 'div', cls: string): HTMLDivElement {
  const n = document.createElement(tag);
  n.className = cls;
  return n;
}
