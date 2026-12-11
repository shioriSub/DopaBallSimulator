/**
 * 画面右下の通知。
 * 実績の通知はクリックされるまで消えない。アドオンの入手などは数秒で消える。
 */
import { tr } from './i18n';

export interface ToastOptions {
  /** 小さな見出し（ACHIEVEMENT など） */
  kind: string;
  title: string;
  body?: string;
  /** true ならクリックされるまで残す */
  sticky?: boolean;
  /** 色（CSS の色） */
  color?: string;
  /** アイコン（24×24 の SVG の中身） */
  icon?: string;
}

const AUTO_HIDE_MS = 4000;

/** 実績の通知と、セーブの知らせ（オプションで「実績以外の通知」をオフにしても出す） */
export const ACHIEVEMENT_KINDS = new Set(['ACHIEVEMENT UNLOCKED', 'ROW COMPLETE', 'SAVE']);

/** 出すかどうかを決める（オプションの設定を見る） */
let allow: (kind: string) => boolean = () => true;
export function setToastFilter(f: (kind: string) => boolean): void {
  allow = f;
}

function box(): HTMLElement {
  let el = document.getElementById('toasts');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toasts';
    document.body.appendChild(el);
  }
  return el;
}

export function showToast(o: ToastOptions): void {
  if (!allow(o.kind)) return;
  const t = document.createElement('div');
  t.className = 'toast' + (o.sticky ? ' sticky' : '');
  if (o.color) t.style.setProperty('--toast', o.color);
  t.innerHTML = `
    ${o.icon ? `<div class="toast-ico"><svg viewBox="0 0 24 24">${o.icon}</svg></div>` : ''}
    <div class="toast-body">
      <div class="toast-kind">${o.kind}</div>
      <div class="toast-title">${o.title}</div>
      ${o.body ? `<div class="toast-text">${o.body}</div>` : ''}
      ${o.sticky ? `<div class="toast-close">${tr('クリックで閉じる')}</div>` : ''}
    </div>`;
  const close = () => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 250);
  };
  t.addEventListener('click', close);
  if (!o.sticky) setTimeout(close, AUTO_HIDE_MS);
  box().appendChild(t);
}
