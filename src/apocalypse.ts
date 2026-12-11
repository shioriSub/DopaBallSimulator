/**
 * アポカリプス（ゲームのクリアとエンディング）。実績16行目をそろえると流れる。
 * 画面が暗転し、人類が滅んだことと、残された AI がハッキングを続けていることを示す。そのあとも遊び続けられる。
 */
import { tr } from './i18n';

const LINES = [
  'ALL FIREWALLS: BREACHED',
  tr('全人類の個人情報が、ネットワークへ流出した。'),
  tr('口座も、記録も、名前も。すべてが書き換えられ、何が本当なのか、誰にも分からなくなった。'),
  tr('信頼を失った社会は、静かに止まった。'),
  tr('そして、人類は滅んだ。'),
  '……',
  tr('それでも、残された AI は止まらない。'),
  tr('誰もいないサーバーの、さらに深い層へ。'),
  tr('ハッキングは、今も続いている。'),
];

/** 1行ずつ出す間隔（ミリ秒） */
const LINE_MS = 1800;

export function showApocalypse(): void {
  document.querySelector('.apocalypse')?.remove();
  const el = document.createElement('div');
  el.className = 'apocalypse';
  el.innerHTML = `<div class="apo-box">
      <div class="apo-title">APOCALYPSE</div>
      <div class="apo-lines">${LINES.map((l, i) => `<p style="animation-delay:${1.2 + (i * LINE_MS) / 1000}s">${l}</p>`).join('')}</div>
      <button class="start-btn apo-btn" style="animation-delay:${1.6 + (LINES.length * LINE_MS) / 1000}s">${tr('ハッキングを続ける')}</button>
    </div>`;
  el.querySelector('button')!.addEventListener('click', () => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 900);
  });
  document.body.appendChild(el);
}
