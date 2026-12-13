/**
 * ミッションのタブ。
 * 小タブで「通常 / プレステージ / シンギュラリティ」を切り替える。
 */
import { tr } from './i18n';
import { canChallenge, DIFFICULTIES, missionOpen, MISSIONS, type MissionId } from './missions';
import { canStartPMission, pmCleared, PMISSIONS, pmUnlocked, type PMissionId } from './prestige';
import type { SaveData } from './save';
import {
  canStartSMission, COMPUTE_PER_MISSION, SM_CHAIN_DEPTH, smDepth, SMISSIONS, smOpen, smStartDepth, smUnlocked, type SMissionId,
} from './singularity';
import { SING_RESET_TEXT } from './ui-singularity';

type SubTab = 'normal' | 'prestige' | 'singularity';

const SUB_TABS: { id: SubTab; name: string }[] = [
  { id: 'normal', name: tr('通常ミッション') },
  { id: 'prestige', name: tr('プレステージミッション') },
  { id: 'singularity', name: tr('シンギュラリティミッション') },
];

const LOCK = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

export interface MissionHandlers {
  startMission(id: MissionId, diff: number): void;
  abortMission(): void;
  startPMission(id: PMissionId): void;
  abortPMission(): void;
  startSMission(id: SMissionId): void;
  endSMission(): void;
}

export class MissionPanel {
  private sub: SubTab = 'normal';
  /** ヒントを開いているシンギュラリティミッション（描き直しても開いたままにする） */
  private readonly hintOpen = new Set<string>();

  constructor(
    private readonly save: SaveData,
    private readonly root: HTMLElement,
    private readonly h: MissionHandlers,
  ) {}

  render(): void {
    const st = this.save.missions;
    const active = st.active;
    // プレステージミッションは実績9行目で解放
    const lockOf = (t: (typeof SUB_TABS)[number]) => (t.id === 'prestige' && !pmUnlocked(this.save) ? tr('実績の9行目をそろえると解放')
      : t.id === 'singularity' && !smUnlocked(this.save) ? tr('実績の12行目をそろえると解放') : undefined);
    const subs = SUB_TABS.map((t) => `<button class="sub-tab${t.id === this.sub ? ' on' : ''}${lockOf(t) ? ' locked' : ''}" data-sub="${t.id}">${lockOf(t) ? LOCK : ''}${t.name}</button>`).join('');
    const subDef = SUB_TABS.find((t) => t.id === this.sub)!;

    let body: string;
    const lock = lockOf(subDef);
    if (lock) {
      body = `<p class="placeholder">${LOCK} <b>${lock}</b></p>`;
    } else if (this.sub === 'prestige') {
      body = this.prestigeBody();
    } else if (this.sub === 'singularity') {
      body = this.singularityBody();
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
          // 未クリアでも表記を出して、クリアの前後で行の高さが変わらないようにする（続けて押しやすいように）
          const state = done ? `<span class="ms-done">${tr('✓ クリア済み')}</span>` : open ? `<span class="ms-todo">${tr('未クリア')}</span>` : `<span class="ms-lock">${tr('{0} レベル{1}をクリアで解放', LOCK, diff - 1)}</span>`;
          const btn = isActive
            ? `<button class="mini-btn danger" data-act="abort">${tr('中断')}</button>`
            : `<button class="mini-btn" data-act="start" data-id="${m.id}" data-diff="${diff}" ${open && !active ? '' : 'disabled'}>${done ? tr('再挑戦') : tr('挑戦')}</button>`;
          return `<div class="ms-diff${done ? ' done' : ''}${open ? '' : ' locked'}${isActive ? ' active' : ''}">
            <div class="ms-lv">${tr('レベル{0}', diff)}</div>
            <div class="ms-info">
              <div class="ms-gimmick">${m.gimmickText(m.gimmicks[i])} <small>${tr('（深度{0}相当）', m.hpDepths[i])}</small></div>
              <div class="ms-reward${diff === 3 ? ' big' : ''}">${done ? '' : tr('報酬: ')}${reward.text}</div>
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
      ? `<div class="ms-banner">${tr('挑戦中:')} <b>${tr('{0} レベル{1}', MISSIONS.find((m) => m.id === active.id)!.name, active.diff)}</b>
          <button class="mini-btn danger" data-act="abort">${tr('中断して戻る')}</button></div>`
      : '';
    this.root.innerHTML = `<div class="panel-head"><h3>${tr('ミッション')}<span>MISSION</span></h3></div>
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
        tr('プレステージミッション「{0}」を始めますか？', def.name),
        '',
        tr('プレステージと同じものがリセットされます（キーはもらえません）。'),
        tr('リセットされるもの: データ、強化、深度、アドオン、フラグメント、ミッションのクリア状況と報酬'),
        '',
        tr('弱体化: {0}', def.debuff),
        tr('深度100をクリアすると弱体化が解け、報酬がもらえます。'),
        tr('（この確認はオプションでオフにできます）'),
      ].join('\n');
      if (!this.save.settings.warnPrestige || confirm(msg)) this.h.startPMission(def.id);
    }));
    this.root.querySelectorAll<HTMLButtonElement>('[data-act="pm-abort"]').forEach((b) => b.addEventListener('click', () => {
      if (confirm(tr('プレステージミッションを中断しますか？\n弱体化が解けるだけで、リセットされた状態は元に戻りません（報酬はもらえません）。'))) this.h.abortPMission();
    }));
    this.root.querySelectorAll<HTMLButtonElement>('[data-act="sm-start"]').forEach((b) => b.addEventListener('click', () => {
      const def = SMISSIONS.find((m) => m.id === b.dataset.id)!;
      // MANUAL OVERRIDE: 記録より浅い深度から始まるときだけ書く
      const start = smStartDepth(this.save, def.id);
      const msg = [
        tr('シンギュラリティミッション「{0}」を始めますか？', def.name), '',
        tr('シンギュラリティと同じものがリセットされます（トークンなどはもらえません）。'), ...SING_RESET_TEXT, '',
        tr('弱体化: {0}', def.debuff),
        tr('「終了」を押すまで、弱体化を受けたままどこまで深く潜れるかの記録をとります。'),
        ...(start > 1 ? [tr('深度{0}から始まります（MANUAL OVERRIDE）。', start)] : []),
      ].join('\n');
      if (!this.save.settings.warnSingularity || confirm(msg)) this.h.startSMission(def.id);
    }));
    this.root.querySelectorAll<HTMLDetailsElement>('details[data-hint]').forEach((d) => d.addEventListener('toggle', () => {
      if (d.open) this.hintOpen.add(d.dataset.hint!);
      else this.hintOpen.delete(d.dataset.hint!);
    }));
    this.root.querySelectorAll<HTMLButtonElement>('[data-act="sm-end"]').forEach((b) => b.addEventListener('click', () => {
      if (confirm(tr('シンギュラリティミッションを終了しますか？\n記録は残り、弱体化が解けます（リセットされた状態は元に戻りません）。'))) this.h.endSMission();
    }));
  }

  /** シンギュラリティミッションの一覧 */
  private singularityBody(): string {
    const s = this.save;
    const active = s.sing.mission;
    const intro = `<p class="pr-note">${tr('強い弱体化を受けたまま、どこまで深く潜れるかを競います。効果は、それぞれのミッションで今までに到達した最も深い深度で決まります（下がることはありません）。記録が10深度更新されるごとにコンピュートを1個もらえます。挑戦中もプレステージはできます（記録はプレステージをまたいで続きます）。')}</p>`;
    return intro + SMISSIONS.map((m, i) => {
      const open = smOpen(s, m.id);
      const isActive = active === m.id;
      const best = s.sing.best[m.id];
      if (!open) {
        return `<div class="mission locked"><div class="ms-head">
            <div class="ms-ico"><svg viewBox="0 0 24 24">${m.icon}</svg></div>
            <div><div class="ms-name">${m.name}<span>${m.sub}</span></div>
              <div class="ms-desc">${tr('{0} {1} で深度{2}に到達すると解放', LOCK, SMISSIONS[i - 1].name, SM_CHAIN_DEPTH)}</div></div>
          </div></div>`;
      }
      const btn = isActive
        ? `<button class="mini-btn danger" data-act="sm-end">${tr('終了')}</button>`
        : `<button class="mini-btn" data-act="sm-start" data-id="${m.id}" ${canStartSMission(s, m.id) ? '' : 'disabled'}>${tr('挑戦')}</button>`;
      return `<div class="mission pmission smission${isActive ? ' active' : ''}">
        <div class="ms-head">
          <div class="ms-ico"><svg viewBox="0 0 24 24">${m.icon}</svg></div>
          <div><div class="ms-name">${m.name}<span>${m.sub}</span></div>
            <div class="ms-desc">${tr('弱体化: {0}', m.debuff)}</div>
            <div class="ms-reward">${tr('効果: {0}', m.effect(smDepth(s, m.id)))}</div>
            <div class="ms-lock">${tr('記録: 深度{0} ・ コンピュート {1} / {2}{3}', best, Math.min(COMPUTE_PER_MISSION, Math.floor(best / 10)), COMPUTE_PER_MISSION, isActive ? tr('（挑戦中）') : '')}</div>
            <details class="sm-hint" data-hint="${m.id}"${this.hintOpen.has(m.id) ? ' open' : ''}><summary>${tr('攻略のヒント（押すと表示）')}</summary><p>${m.hint}</p></details></div>
          <div class="pm-btn">${btn}</div>
        </div>
      </div>`;
    }).join('');
  }

  /** プレステージミッションの一覧 */
  private prestigeBody(): string {
    const s = this.save;
    const active = s.prestige.mission;
    const intro = `<p class="pr-note">${tr('弱体化を受けたまま、深度100のクリアを目指します。始めるとプレステージと同じものがリセットされます。挑戦中も通常のミッションには挑めます。')}</p>`;
    return intro + PMISSIONS.map((m) => {
      const done = pmCleared(s, m.id);
      const isActive = active === m.id;
      const btn = isActive
        ? `<button class="mini-btn danger" data-act="pm-abort">${tr('中断')}</button>`
        : `<button class="mini-btn" data-act="pm-start" data-id="${m.id}" ${canStartPMission(s) ? '' : 'disabled'}>${done ? tr('再挑戦') : tr('挑戦')}</button>`;
      return `<div class="mission pmission${isActive ? ' active' : ''}${done ? ' done' : ''}">
        <div class="ms-head">
          <div class="ms-ico"><svg viewBox="0 0 24 24">${m.icon}</svg></div>
          <div><div class="ms-name">${m.name}<span>${m.sub}</span></div>
            <div class="ms-desc">${tr('弱体化: {0}', m.debuff)}</div>
            <div class="ms-reward">${done ? `<span class="ms-done">${tr('✓ クリア済み')}</span> ` : tr('報酬: ')}${m.reward}</div>
            ${isActive ? `<div class="ms-lock">${tr('挑戦中（深度100をクリアすると達成）')}</div>` : ''}</div>
          <div class="pm-btn">${btn}</div>
        </div>
      </div>`;
    }).join('');
  }
}
