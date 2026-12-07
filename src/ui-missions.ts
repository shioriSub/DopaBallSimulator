/**
 * ミッションのタブ。
 * 小タブで「通常 / プレステージ / チャレンジング」を切り替える（後の2つは今後追加）。
 */
import { canChallenge, DIFFICULTIES, missionOpen, MISSIONS, type MissionId } from './missions';
import { canStartPMission, pmCleared, PMISSIONS, pmUnlocked, type PMissionId } from './prestige';
import type { SaveData } from './save';

type SubTab = 'normal' | 'prestige' | 'challenge';

const SUB_TABS: { id: SubTab; name: string; lock?: string }[] = [
  { id: 'normal', name: '通常ミッション' },
  { id: 'prestige', name: 'プレステージミッション' },
  { id: 'challenge', name: 'チャレンジングミッション', lock: 'アセンション後に解放（今後追加）' },
];

const LOCK = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

export interface MissionHandlers {
  startMission(id: MissionId, diff: number): void;
  abortMission(): void;
  startPMission(id: PMissionId): void;
  abortPMission(): void;
}

export class MissionPanel {
  private sub: SubTab = 'normal';

  constructor(
    private readonly save: SaveData,
    private readonly root: HTMLElement,
    private readonly h: MissionHandlers,
  ) {}

  render(): void {
    const st = this.save.missions;
    const active = st.active;
    // プレステージミッションは実績9行目で解放
    const lockOf = (t: (typeof SUB_TABS)[number]) => t.lock ?? (t.id === 'prestige' && !pmUnlocked(this.save) ? '実績の9行目をそろえると解放' : undefined);
    const subs = SUB_TABS.map((t) => `<button class="sub-tab${t.id === this.sub ? ' on' : ''}${lockOf(t) ? ' locked' : ''}" data-sub="${t.id}">${lockOf(t) ? LOCK : ''}${t.name}</button>`).join('');
    const subDef = SUB_TABS.find((t) => t.id === this.sub)!;

    let body: string;
    const lock = lockOf(subDef);
    if (lock) {
      body = `<p class="placeholder">${LOCK} <b>${lock}</b></p>`;
    } else if (this.sub === 'prestige') {
      body = this.prestigeBody();
    } else {
      body = MISSIONS.map((m) => {
        const cleared = st.cleared[m.id];
        if (!missionOpen(this.save, m.id)) {
          // 未解放のミッションは名前と解放条件だけ見せる
          return `<div class="mission locked">
            <div class="ms-head">
              <div class="ms-ico"><svg viewBox="0 0 24 24">${m.icon}</svg></div>
              <div><div class="ms-name">${m.name}<span>${m.sub}</span></div>
                <div class="ms-desc">${LOCK} ${m.unlockText ?? ''}</div></div>
            </div>
          </div>`;
        }
        const rows = Array.from({ length: DIFFICULTIES }, (_, i) => {
          const diff = i + 1;
          const done = cleared >= diff;
          const open = canChallenge(this.save, m.id, diff);
          const isActive = active?.id === m.id && active.diff === diff;
          const reward = m.rewards[i];
          const state = done ? '<span class="ms-done">✓ クリア済み</span>' : open ? '' : `<span class="ms-lock">${LOCK} レベル${diff - 1}をクリアで解放</span>`;
          const btn = isActive
            ? '<button class="mini-btn danger" data-act="abort">中断</button>'
            : `<button class="mini-btn" data-act="start" data-id="${m.id}" data-diff="${diff}" ${open && !active ? '' : 'disabled'}>${done ? '再挑戦' : '挑戦'}</button>`;
          return `<div class="ms-diff${done ? ' done' : ''}${open ? '' : ' locked'}${isActive ? ' active' : ''}">
            <div class="ms-lv">レベル${diff}</div>
            <div class="ms-info">
              <div class="ms-gimmick">${m.gimmickText(m.gimmicks[i])} <small>（深度${m.hpDepths[i]}相当）</small></div>
              <div class="ms-reward${diff === 3 ? ' big' : ''}">${done ? '' : '報酬: '}${reward.text}</div>
              ${state}
            </div>
            ${btn}
          </div>`;
        }).join('');
        return `<div class="mission">
          <div class="ms-head">
            <div class="ms-ico"><svg viewBox="0 0 24 24">${m.icon}</svg></div>
            <div><div class="ms-name">${m.name}<span>${m.sub}</span></div>
              <div class="ms-desc">${m.desc}</div></div>
            <div class="ms-progress">${cleared} / ${DIFFICULTIES}</div>
          </div>
          <div class="ms-diffs">${rows}</div>
        </div>`;
      }).join('');
    }

    const banner = active
      ? `<div class="ms-banner">挑戦中: <b>${MISSIONS.find((m) => m.id === active.id)!.name} レベル${active.diff}</b>
          <button class="mini-btn danger" data-act="abort">中断して戻る</button></div>`
      : '';
    this.root.innerHTML = `<div class="panel-head"><h3>ミッション<span>MISSION</span></h3></div>
      ${banner}<div class="sub-tabs">${subs}</div>${body}`;

    this.root.querySelectorAll<HTMLButtonElement>('[data-sub]').forEach((b) => b.addEventListener('click', () => {
      this.sub = b.dataset.sub as SubTab;
      this.render();
    }));
    this.root.querySelectorAll<HTMLButtonElement>('[data-act="start"]').forEach((b) => b.addEventListener('click', () => {
      this.h.startMission(b.dataset.id as MissionId, Number(b.dataset.diff));
    }));
    this.root.querySelectorAll<HTMLButtonElement>('[data-act="abort"]').forEach((b) => b.addEventListener('click', () => this.h.abortMission()));
    this.root.querySelectorAll<HTMLButtonElement>('[data-act="pm-start"]').forEach((b) => b.addEventListener('click', () => {
      const def = PMISSIONS.find((m) => m.id === b.dataset.id)!;
      const msg = [
        `プレステージミッション「${def.name}」を始めますか？`,
        '',
        'プレステージと同じものがリセットされます（キーはもらえません）。',
        'リセットされるもの: データ、強化、深度、アドオン、フラグメント、ミッションのクリア状況と報酬',
        '',
        `弱体化: ${def.debuff}`,
        '深度100をクリアすると弱体化が解け、報酬がもらえます。',
        '（この確認はオプションでオフにできます）',
      ].join('\n');
      if (!this.save.settings.pmWarn || confirm(msg)) this.h.startPMission(def.id);
    }));
    this.root.querySelectorAll<HTMLButtonElement>('[data-act="pm-abort"]').forEach((b) => b.addEventListener('click', () => {
      if (confirm('プレステージミッションを中断しますか？\n弱体化が解けるだけで、リセットされた状態は元に戻りません（報酬はもらえません）。')) this.h.abortPMission();
    }));
  }

  /** プレステージミッションの一覧 */
  private prestigeBody(): string {
    const s = this.save;
    const active = s.prestige.mission;
    const intro = '<p class="pr-note">弱体化を受けたまま、深度100のクリアを目指します。始めるとプレステージと同じものがリセットされます。挑戦中も通常のミッションには挑めます。</p>';
    return intro + PMISSIONS.map((m) => {
      const done = pmCleared(s, m.id);
      const isActive = active === m.id;
      const btn = isActive
        ? '<button class="mini-btn danger" data-act="pm-abort">中断</button>'
        : `<button class="mini-btn" data-act="pm-start" data-id="${m.id}" ${canStartPMission(s) ? '' : 'disabled'}>${done ? '再挑戦' : '挑戦'}</button>`;
      return `<div class="mission pmission${isActive ? ' active' : ''}${done ? ' done' : ''}">
        <div class="ms-head">
          <div class="ms-ico"><svg viewBox="0 0 24 24">${m.icon}</svg></div>
          <div><div class="ms-name">${m.name}<span>${m.sub}・${m.level}</span></div>
            <div class="ms-desc">弱体化: ${m.debuff}</div>
            <div class="ms-reward">${done ? '<span class="ms-done">✓ クリア済み</span> ' : '報酬: '}${m.reward}</div>
            ${isActive ? '<div class="ms-lock">挑戦中（深度100をクリアすると達成）</div>' : ''}</div>
          <div class="pm-btn">${btn}</div>
        </div>
      </div>`;
    }).join('');
  }
}
