/**
 * シンギュラリティのタブ。小タブで「シンギュラリティ / プロンプト / オートマトン」を切り替える。
 */
import { tr } from './i18n';
import { showApocalypse } from './apocalypse';
import { formatBytes, formatNum } from './format';
import { MISSIONS } from './missions';
import { PMISSIONS } from './prestige';
import type { SaveData } from './save';
import {
  ACH, AUTOMATON_PM_COST, canPressToken, canSingularity, computeTotal, freeCompute, freeTokens, hasAch, PROMPT_BY_ID, PROMPT_ROWS, promptCost,
  PROMPTS, promptsUnlocked, SING_KEYS, singBlocker, TOKEN_BUTTONS, tokenNeedBig, type PromptId,
} from './singularity';

export interface SingularityHandlers {
  singularity(): void;
  pressToken(i: number): void;
  /** 割り当てられなかったときは理由を返す */
  assignPrompt(id: PromptId): string | null;
  resetPrompts(): void;
  savePreset(i: number): void;
  loadPreset(i: number): void;
  buildAutomaton(kind: 'normal' | 'prestige', id: string): string | null;
  resetAutomaton(): void;
  /** 自動化の切り替え */
  prestigeChanged(): void;
}

type Sub = 'core' | 'prompt' | 'automaton';

const LOCK = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

/** シンギュラリティと同じリセットの説明 */
export const SING_RESET_TEXT = [
  tr('リセットされるもの: データ、強化、深度、アドオン、フラグメント、通常ミッション、キー、プレステージスキル、プレステージ回数、プレステージミッションのクリア状況'),
  tr('残るもの: 実績、トークンとプロンプト、コンピュートとオートマトン、シンギュラリティミッションの記録、図鑑、統計の累計、アップデート枠'),
];

export class SingularityPanel {
  private sub: Sub = 'core';
  private message = '';

  constructor(
    private readonly save: SaveData,
    private readonly root: HTMLElement,
    private readonly h: SingularityHandlers,
  ) {}

  render(): void {
    const s = this.save;
    const subs: { id: Sub; name: string; lock?: string }[] = [
      { id: 'core', name: tr('シンギュラリティ') },
      { id: 'prompt', name: tr('プロンプト'), lock: promptsUnlocked(s) ? undefined : tr('実績 EVENT HORIZON（シンギュラリティを1回する）で解放') },
      { id: 'automaton', name: tr('オートマトン'), lock: promptsUnlocked(s) ? undefined : tr('実績 EVENT HORIZON（シンギュラリティを1回する）で解放') },
    ];
    const cur = subs.find((x) => x.id === this.sub)!;
    const tabs = subs.map((t) => `<button class="sub-tab${t.id === this.sub ? ' on' : ''}${t.lock ? ' locked' : ''}" data-sub="${t.id}">${t.lock ? LOCK : ''}${t.name}</button>`).join('');
    const body = cur.lock ? `<p class="placeholder">${LOCK} <b>${cur.lock}</b></p>`
      : this.sub === 'prompt' ? this.promptBody() : this.sub === 'automaton' ? this.automatonBody() : this.coreBody();
    this.root.innerHTML = `<div class="panel-head"><h3>${tr('シンギュラリティ')}<span>SINGULARITY</span></h3>
        <div class="frag">${tr('トークン')} <b>${freeTokens(s)} / ${s.sing.tokens}</b></div></div>
      <div class="sub-tabs">${tabs}</div>
      ${this.message ? `<p class="pr-msg">${this.message}</p>` : ''}
      ${body}`;
    this.bind();
  }

  private coreBody(): string {
    const s = this.save;
    const sg = s.sing;
    const can = canSingularity(s);
    const pct = Math.min(100, (sg.runKeys / SING_KEYS) * 100);
    let html = `<div class="prestige-box sing-box">
        <div style="flex:1">
          <div class="pr-gain">${tr('この周回のキー')} <b>${formatNum(sg.runKeys)}</b> / ${formatNum(SING_KEYS)}</div>
          <div class="ach-prog"><i style="width:${pct}%"></i></div>
          <div class="pr-note">${can ? tr('シンギュラリティできます') : singBlocker(s)}</div>
          <div class="pr-note">${tr('シンギュラリティした回数: {0}回', sg.count)}</div>
        </div>
        <button class="mini-btn prestige-btn" data-act="sing" ${can ? '' : 'disabled'}>${tr('シンギュラリティ')}</button>
      </div>`;
    if (hasAch(s, ACH.recursion)) html += this.switchRow(tr('シンギュラリティの自動化'), tr('条件を満たしたらすぐにシンギュラリティします'), 'auto-sing', sg.autoSing);
    if (sg.count >= 1) {
      const rows = TOKEN_BUTTONS.map((b, i) => {
        const need = tokenNeedBig(s, i);
        const have = b.have(s);
        const fmt = i === 0 ? formatBytes : formatNum;
        const label = i === 0 ? tr('データを {0} 持っている', fmt(need)) : i === 1 ? tr('キーを {0} 個持っている', fmt(need)) : tr('シンギュラリティを {0} 回する', need.toNumber());
        return `<div class="token-card">
            <div><b>${b.name}</b><small>${label}</small><small>${tr('今 {0}・このボタンで {1} 個', fmt(have), sg.tokenPress[i])}</small></div>
            <button class="mini-btn" data-token="${i}" ${canPressToken(s, i) ? '' : 'disabled'}>${tr('手に入れる')}</button>
          </div>`;
      }).join('');
      html += `<div class="addon-label">${tr('トークン')} <b>${sg.tokens}</b>${tr('（押してもデータやキーは減りません）')}</div><div class="token-grid">${rows}</div>`;
      if (hasAch(s, ACH.autoTokenize)) html += this.switchRow(tr('トークンの購入の自動化'), tr('条件を満たしたボタンを自動で押します'), 'auto-token', sg.autoToken);
    }
    html += `<p class="pr-note">${SING_RESET_TEXT.join('<br>')}</p>`;
    if (sg.apocalypse) html += `<p><button class="mini-btn" data-act="apocalypse">${tr('アポカリプスをもう一度見る')}</button></p>`;
    return html;
  }

  private switchRow(label: string, note: string, act: string, on: boolean): string {
    return `<div class="option"><div>${label}<small>${note}</small></div><button class="switch${on ? ' on' : ''}" data-act="${act}" aria-label="${label}"></button></div>`;
  }

  private promptBody(): string {
    const s = this.save;
    const sg = s.sing;
    const rows = PROMPT_ROWS.map((name, row) => {
      const cost = promptCost(s, row);
      const cards = PROMPTS.filter((p) => p.row === row).map((p) => {
        const on = sg.prompts.includes(p.id);
        const afford = !on && freeTokens(s) >= cost;
        return `<button class="pnode prompt ${on ? 'owned' : afford ? 'open afford' : 'open'}" data-prompt="${p.id}" ${on ? 'disabled' : ''}>
            <div class="pn-name">${p.name}<small> ${p.sub}</small></div>
            <div class="pn-desc">${p.desc}${p.now ? tr('（{0}）', p.now(s)) : ''}</div>
            <div class="pn-foot"><span>${on ? tr('割り当て中') : ''}</span><b>${on ? '' : tr('{0} トークン', cost)}</b></div>
          </button>`;
      }).join('');
      return `<div class="addon-label">${tr('{0}行目 {1}', row + 1, name)} <small>${tr('（今のコスト {0}）', cost)}</small></div><div class="prompt-grid">${cards}</div>`;
    }).join('');
    let presets = '';
    if (hasAch(s, ACH.loadout)) {
      presets = `<div class="addon-label">${tr('プリセット（切り替えると、割り当てのリセットと同じくシンギュラリティと同じものがリセットされます）')}</div>`
        + sg.presets.map((p, i) => `<div class="token-row">
            <div><b>${tr('プリセット{0}', i + 1)}</b><small>${p ? p.map((id) => PROMPT_BY_ID[id].name).join(' / ') || tr('（空）') : tr('（未保存）')}</small></div>
            <span><button class="mini-btn" data-preset-save="${i}">${tr('今の割り当てを保存')}</button>
            <button class="mini-btn" data-preset-load="${i}" ${p ? '' : 'disabled'}>${tr('切り替え')}</button></span>
          </div>`).join('');
    }
    return `<p class="pr-note">${tr('トークンをプロンプトに割り当てると効果が得られます。1つ割り当てるごとに、ほかの行のコストが +2 になります。空いているトークンを割り当てるだけならリセットは起きません。')}</p>
      ${rows}
      <p><button class="mini-btn danger" data-act="reset-prompts" ${sg.prompts.length ? '' : 'disabled'}>${tr('割り当てをリセット')}</button></p>
      ${presets}`;
  }

  private automatonBody(): string {
    const s = this.save;
    const a = s.sing.automaton;
    const free = freeCompute(s);
    const normal = MISSIONS.map((m) => {
      const lv = a.normal[m.id];
      const pips = Array.from({ length: 5 }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
      return `<div class="token-row${lv >= 5 ? ' done' : ''}">
          <div><b>${m.name}</b><small>${m.sub}</small></div>
          <span class="pips">${pips}</span>
          <button class="mini-btn" data-auto-normal="${m.id}" ${lv < 5 && free >= 1 ? '' : 'disabled'}>${lv >= 5 ? tr('✔ 完成') : tr('レベル{0}を作る（1）', lv + 1)}</button>
        </div>`;
    }).join('');
    const pm = PMISSIONS.map((m) => {
      const built = a.prestige.includes(m.id);
      return `<div class="token-row${built ? ' done' : ''}">
          <div><b>${m.name}</b><small>${m.sub}</small></div>
          <button class="mini-btn" data-auto-pm="${m.id}" ${!built && free >= AUTOMATON_PM_COST ? '' : 'disabled'}>${built ? tr('✔ 完成') : tr('作る（{0}）', AUTOMATON_PM_COST)}</button>
        </div>`;
    }).join('');
    return `<div class="prestige-box"><div>
        <div class="pr-gain">${tr('コンピュート')} <b>${free}</b> / ${computeTotal(s)}</div>
        <div class="pr-note">${tr('シンギュラリティミッションの記録が10深度更新されるごとに1個もらえます（1つのミッションで16個まで）')}</div>
      </div></div>
      <p class="pr-note">${tr('作ったミッションは、プレステージ・シンギュラリティ・ミッションの開始の直後に、クリアしたことになります（ZERO-DAY の報酬もそのときもらえます）。オートマトンはシンギュラリティでも消えません。')}</p>
      <div class="addon-label">${tr('通常ミッション（1レベルにつき1）')}</div>${normal}
      <div class="addon-label">${tr('プレステージミッション（1つにつき{0}）', AUTOMATON_PM_COST)}</div>${pm}
      <p><button class="mini-btn danger" data-act="reset-automaton" ${free < computeTotal(s) ? '' : 'disabled'}>${tr('オートマトンをリセット')}</button></p>`;
  }

  private bind(): void {
    const s = this.save;
    const $$ = (sel: string) => this.root.querySelectorAll<HTMLButtonElement>(sel);
    $$('[data-sub]').forEach((b) => b.addEventListener('click', () => {
      this.sub = b.dataset.sub as Sub;
      this.message = '';
      this.render();
    }));
    const confirmReset = (what: string) => !s.settings.warnReset || confirm([`${what}`, '', tr('シンギュラリティと同じものがリセットされます（トークンなどはもらえません）。'), ...SING_RESET_TEXT].join('\n'));
    this.root.querySelector('[data-act="sing"]')?.addEventListener('click', () => {
      if (!s.settings.warnSingularity || confirm([tr('シンギュラリティしますか？'), '', ...SING_RESET_TEXT].join('\n'))) this.h.singularity();
    });
    this.root.querySelector('[data-act="apocalypse"]')?.addEventListener('click', () => showApocalypse());
    const toggle = (act: string, flip: () => void) => this.root.querySelector(`[data-act="${act}"]`)?.addEventListener('click', () => {
      flip();
      this.h.prestigeChanged();
      this.render();
    });
    toggle('auto-sing', () => (s.sing.autoSing = !s.sing.autoSing));
    toggle('auto-token', () => (s.sing.autoToken = !s.sing.autoToken));
    $$('[data-token]').forEach((b) => b.addEventListener('click', () => this.h.pressToken(Number(b.dataset.token))));
    $$('[data-prompt]').forEach((b) => b.addEventListener('click', () => {
      this.message = this.h.assignPrompt(b.dataset.prompt as PromptId) ?? '';
      this.render();
    }));
    this.root.querySelector('[data-act="reset-prompts"]')?.addEventListener('click', () => {
      if (confirmReset(tr('プロンプトの割り当てをリセットしますか？'))) this.h.resetPrompts();
    });
    $$('[data-preset-save]').forEach((b) => b.addEventListener('click', () => this.h.savePreset(Number(b.dataset.presetSave))));
    $$('[data-preset-load]').forEach((b) => b.addEventListener('click', () => {
      if (confirmReset(tr('プリセット{0}に切り替えますか？', Number(b.dataset.presetLoad) + 1))) this.h.loadPreset(Number(b.dataset.presetLoad));
    }));
    $$('[data-auto-normal]').forEach((b) => b.addEventListener('click', () => {
      this.message = this.h.buildAutomaton('normal', b.dataset.autoNormal!) ?? '';
      this.render();
    }));
    $$('[data-auto-pm]').forEach((b) => b.addEventListener('click', () => {
      this.message = this.h.buildAutomaton('prestige', b.dataset.autoPm!) ?? '';
      this.render();
    }));
    this.root.querySelector('[data-act="reset-automaton"]')?.addEventListener('click', () => {
      if (confirmReset(tr('オートマトンをリセットしますか？（使ったコンピュートが戻ります）'))) this.h.resetAutomaton();
    });
  }
}
