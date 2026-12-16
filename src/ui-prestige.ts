/**
 * プレステージのタブ。もらえるキー・実行ボタン・4×4 のマスの強化。
 */
import { tr } from './i18n';
import { formatNum } from './format';
import {
  attentionMult, autoPrestigeUnlocked, canPrestige, clampAutoDepth, keyGain, KEY_SOFTCAP_DEPTH, NODES, nodeCost, nodeLevel, nodeMaxed, nodeOpen, PMISSION_BY_ID, PRESTIGE_DEPTH,
  isRepeatRow, type NodeId, type PMissionId,
} from './prestige';
import { ACH, hasAch, SMISSION_BY_ID } from './singularity';
import type { SaveData } from './save';

export interface PrestigeHandlers {
  prestige(): void;
  /** 買えなかったときは理由を返す */
  buyNode(id: NodeId): string | null;
  startPMission(id: PMissionId): void;
  abortPMission(): void;
  /** 圧縮機能・自動購入・プレステージの自動化の切り替え */
  prestigeChanged(): void;
}

export class PrestigePanel {
  private message = '';

  constructor(
    private readonly save: SaveData,
    private readonly root: HTMLElement,
    private readonly h: PrestigeHandlers,
  ) {}

  render(): void {
    const s = this.save;
    const p = s.prestige;
    const gain = keyGain(s);
    const can = canPrestige(s);
    const why = p.mission ? tr('プレステージミッションに挑戦中はできません')
      : s.missions.active ? tr('ミッションに挑戦中はできません')
        : s.maxDepth < PRESTIGE_DEPTH ? tr('深度{0}に到達するとできます（今は深度{1}まで）', PRESTIGE_DEPTH, s.maxDepth) : '';

    const cells = NODES.map((n) => {
      const lv = nodeLevel(s, n.id);
      const open = nodeOpen(s, n.id);
      const maxed = nodeMaxed(s, n.id);
      const cost = nodeCost(s, n.id);
      const repeat = isRepeatRow(n);
      const state = maxed ? 'owned' : lv > 0 ? 'owned more' : open ? 'open' : 'locked';
      const lvText = repeat && lv > 0 ? `Lv.${lv}` : lv > 0 ? tr('取得済み') : '';
      const costText = maxed ? '' : tr('{0} キー', formatNum(cost));
      return `<button class="pnode ${state}${p.keys >= cost && open && !maxed ? ' afford' : ''}" data-node="${n.id}" ${open && !maxed ? '' : 'disabled'}
        style="grid-row:${n.row + 1};grid-column:${n.col + 1}">
        <div class="pn-name">${n.name}</div>
        <div class="pn-desc">${open || lv > 0 ? n.desc(lv, attentionMult(s)) + (n.now ? tr('（{0}）', n.now(s)) : '') : '？？？'}</div>
        <div class="pn-foot"><span>${lvText}</span><b>${open || lv > 0 ? costText : ''}</b></div>
      </button>`;
    }).join('');

    const pm = p.mission ? PMISSION_BY_ID[p.mission] : null;
    const sm = s.sing.mission ? SMISSION_BY_ID[s.sing.mission] : null;
    const skill = hasAch(s, ACH.skillScript)
      ? `<div class="option"><div>${tr('プレステージスキルの自動購入')}<small>${tr('コストの安いものから自動で買います（同じコストなら左の列、同じ列なら上の行から）')}</small></div>
          <button class="switch${s.sing.skillAuto ? ' on' : ''}" data-act="skill-toggle" aria-label="${tr('プレステージスキルの自動購入')}"></button></div>`
      : '';
    this.root.innerHTML = `<div class="panel-head"><h3>${tr('プレステージ')}<span>PRESTIGE</span></h3>
        <div class="frag">${tr('キー')} <b>${formatNum(p.keys)}</b></div></div>
      ${pm ? `<div class="ms-banner">${tr('プレステージミッション挑戦中:')} <b>${pm.name}</b>${tr('（{0}）', pm.debuff)}</div>` : ''}
      ${sm ? `<div class="ms-banner">${tr('シンギュラリティミッション挑戦中:')} <b>${sm.name}</b>${tr('（{0}）。挑戦中もプレステージできます', sm.debuff)}</div>` : ''}
      <div class="prestige-box">
        <div>
          <div class="pr-gain">${tr('今プレステージすると {0} キー', `<b>+${formatNum(gain)}</b>`)}${s.maxDepth > KEY_SOFTCAP_DEPTH ? ` <small title="${tr('深度{0}を超えた分は、キーの増え方が大幅にゆるやかになります', KEY_SOFTCAP_DEPTH)}">${tr('（ソフトキャップ中）')}</small>` : ''}</div>
          <div class="pr-note">${can ? tr('深度が深いほど多くもらえます（今は深度{0}まで到達）', s.maxDepth) : why}</div>
          <div class="pr-note">${tr('プレステージした回数: {0}回', p.count)}</div>
        </div>
        <button class="mini-btn prestige-btn" data-act="prestige" ${can ? '' : 'disabled'}>${tr('プレステージ')}</button>
      </div>
      ${this.autoBox()}
      ${this.message ? `<p class="pr-msg">${this.message}</p>` : ''}
      <div class="pskill-head"><b>${tr('プレステージスキル')}</b>${tr('キーを使ってスキルを購入しよう（買ったスキルはプレステージしても残ります）')}</div>
      ${skill}
      <div class="pgrid">${cells}</div>`;

    this.root.querySelector('[data-act="skill-toggle"]')?.addEventListener('click', () => {
      s.sing.skillAuto = !s.sing.skillAuto;
      this.h.prestigeChanged();
      this.render();
    });

    this.root.querySelector('[data-act="auto-toggle"]')?.addEventListener('click', () => {
      p.autoPrestige = !p.autoPrestige;
      this.h.prestigeChanged();
      this.render();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-auto]').forEach((b) => b.addEventListener('click', () => {
      p.autoPrestigeDepth = clampAutoDepth(clampAutoDepth(p.autoPrestigeDepth) + Number(b.dataset.auto));
      this.h.prestigeChanged();
      this.render();
    }));

    this.root.querySelector('[data-act="prestige"]')?.addEventListener('click', () => {
      const lines = [
        tr('プレステージして +{0} キーを手に入れますか？', formatNum(gain)),
        '',
        tr('リセットされるもの: データ、強化、深度、アドオン、フラグメント、ミッションのクリア状況と報酬'),
        tr('残るもの: キーと、キーで買った強化、実績、図鑑、統計の累計'),
        tr('（キーで買った強化やプレステージミッションの報酬で、残せるものが増えます）'),
      ];
      if (!this.save.settings.warnPrestige || confirm(lines.join('\n'))) {
        this.message = '';
        this.h.prestige();
      }
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-node]').forEach((b) => b.addEventListener('click', () => {
      const err = this.h.buyNode(b.dataset.node as NodeId);
      this.message = err ?? '';
      this.render();
    }));
  }

  /** プレステージの自動化（ZERO TRUST の報酬）。オンオフと、自動でプレステージする深度 */
  private autoBox(): string {
    const s = this.save;
    if (!autoPrestigeUnlocked(s)) return '';
    const p = s.prestige;
    const depth = clampAutoDepth(p.autoPrestigeDepth);
    const step = (d: number, label: string, title: string) =>
      `<button class="mini-btn" data-auto="${d}" title="${title}" ${d < 0 && depth === PRESTIGE_DEPTH ? 'disabled' : ''}>${label}</button>`;
    return `<div class="prestige-box auto-prestige">
        <div>
          <div class="pr-gain">${tr('プレステージの自動化')}</div>
          <div class="pr-note">${tr('深度{0}に着くと、自動でプレステージします（ミッションに挑戦中は待ちます）', depth)}</div>
        </div>
        <div class="ap-depth">
          ${step(-10, '-10', tr('10下げる'))}${step(-1, '-', tr('1下げる'))}
          <b>${tr('深度{0}', depth)}</b>
          ${step(1, '+', tr('1上げる'))}${step(10, '+10', tr('10上げる'))}
        </div>
        <button class="switch${p.autoPrestige ? ' on' : ''}" data-act="auto-toggle" aria-label="${tr('プレステージの自動化')}"></button>
      </div>`;
  }
}
