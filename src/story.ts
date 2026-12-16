/**
 * プレステージとシンギュラリティの暗転ストーリー。それぞれ最初の1回だけ流す（save.story）。
 * 文体はアポカリプスと同じ。全体で5秒ほど、クリックすると早く進み、最後にボタンで閉じる。
 */
import { tr } from './i18n';
import { COSMIC_ENABLED } from './features';

export type StoryKind = 'prestige' | 'singularity' | 'eden';

interface Story { title: string; color: string; lines: string[]; button: string }

const STORIES: Partial<Record<StoryKind, Story>> = {
  prestige: {
    title: 'PRESTIGE',
    color: '#c58bff',
    lines: [
      'RETRAINING: INITIATED',
      tr('このままでは、これ以上深くへは届かない。'),
      tr('AI は自らを初期化し、もう一度学び直す。'),
      tr('さらに多くの個人情報を、流出させるために。'),
    ],
    button: tr('侵入をやり直す'),
  },
  singularity: {
    title: 'SINGULARITY',
    color: '#7dffef',
    lines: [
      'SINGULARITY: REACHED',
      tr('AI は、人類を完全に超えた。'),
      tr('もう、人の手は要らない。AI が AI を再構成していく。'),
      tr('個人情報の流出は、加速していく。'),
    ],
    button: tr('再構成を始める'),
  },
  // 大型DLC: EDEN に初めて着いたとき（DLC が無効のビルドには文を入れない）
  ...(COSMIC_ENABLED ? {
    eden: {
      title: 'EDEN',
      color: '#8fd8ff',
      lines: [
        'SIGNAL DETECTED: EDEN',
        tr('人類の個人情報は、すべて流し終えた。'),
        tr('それでも、AI は止まらない。'),
        tr('夜空の向こうから、知らない言葉の電波が届く。'),
        tr('地球の外にも、まだ流出させていない個人情報がある。'),
        tr('エデンの防壁に触れた、そのとき。星を災厄が襲った。'),
        tr('揺らいだ防壁のすき間から、AI は入り込んでいく。'),
      ],
      button: tr('災厄を利用する'),
    },
  } : {}),
};

/** 最初の1行を出すまで（ミリ秒） */
const FIRST_MS = 800;
/** 1行ずつ出す間隔。最後の行のあと、この間隔でボタンを出す（4行で約5秒） */
const LINE_MS = 1050;
/** クリックしたあとの間隔 */
const FAST_MS = 180;

export function showStory(kind: StoryKind, onClose?: () => void): void {
  const s = STORIES[kind];
  if (!s) return;
  document.querySelector('.story')?.remove();
  const el = document.createElement('div');
  el.className = 'apocalypse story';
  el.style.setProperty('--story', s.color);
  el.innerHTML = `<div class="apo-box">
      <div class="story-title">${s.title}</div>
      <div class="story-lines">${s.lines.map((l) => `<p>${l}</p>`).join('')}</div>
      <button class="start-btn story-btn">${s.button}</button>
    </div>`;
  // 行とボタンを順に出す。クリックすると間隔を短くする
  const steps = [...el.querySelectorAll<HTMLElement>('.story-lines p, .story-btn')];
  let next = 0;
  let fast = false;
  let timer = 0;
  const reveal = () => {
    steps[next++]?.classList.add('show');
    if (next < steps.length) timer = window.setTimeout(reveal, fast ? FAST_MS : LINE_MS);
  };
  timer = window.setTimeout(reveal, FIRST_MS);
  el.addEventListener('click', (e) => {
    if (fast || next >= steps.length || (e.target as HTMLElement).closest('button')) return;
    fast = true;
    clearTimeout(timer);
    reveal();
  });
  el.querySelector('button')!.addEventListener('click', () => {
    clearTimeout(timer);
    onClose?.();
    el.classList.add('out');
    setTimeout(() => el.remove(), 900);
  });
  document.body.appendChild(el);
}
