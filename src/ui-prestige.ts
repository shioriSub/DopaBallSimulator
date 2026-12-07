/**
 * プレステージのタブ。もらえるキー・実行ボタン・4×4 のマスの強化。
 */
import { formatNum } from './format';
import {
  canPrestige, keyGain, NODES, nodeCost, nodeLevel, nodeMaxed, nodeOpen, PMISSION_BY_ID, PRESTIGE_DEPTH,
  isRepeatRow, type NodeId, type PMissionId,
} from './prestige';
import type { SaveData } from './save';

export interface PrestigeHandlers {
  prestige(): void;
  /** 買えなかったときは理由を返す */
  buyNode(id: NodeId): string | null;
  startPMission(id: PMissionId): void;
  abortPMission(): void;
  /** 圧縮機能・自動購入の切り替え */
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
    const why = p.mission ? 'プレステージミッションに挑戦中はできません'
      : s.missions.active ? 'ミッションに挑戦中はできません'
        : s.maxDepth < PRESTIGE_DEPTH ? `深度${PRESTIGE_DEPTH}に到達するとできます（今は深度${s.maxDepth}まで）` : '';

    const cells = NODES.map((n) => {
      const lv = nodeLevel(s, n.id);
      const open = nodeOpen(s, n.id);
      const maxed = nodeMaxed(s, n.id);
      const cost = nodeCost(s, n.id);
      const repeat = isRepeatRow(n);
      const state = maxed ? 'owned' : lv > 0 ? 'owned more' : open ? 'open' : 'locked';
      const lvText = repeat && lv > 0 ? `Lv.${lv}` : lv > 0 ? '取得済み' : '';
      const costText = maxed ? '' : `${formatNum(cost)} キー`;
      return `<button class="pnode ${state}${p.keys >= cost && open && !maxed ? ' afford' : ''}" data-node="${n.id}" ${open && !maxed ? '' : 'disabled'}
        style="grid-row:${n.row + 1};grid-column:${n.col + 1}">
        <div class="pn-name">${n.name}</div>
        <div class="pn-desc">${open || lv > 0 ? n.desc(lv) : '？？？'}</div>
        <div class="pn-foot"><span>${lvText}</span><b>${open || lv > 0 ? costText : ''}</b></div>
      </button>`;
    }).join('');

    const pm = p.mission ? PMISSION_BY_ID[p.mission] : null;
    this.root.innerHTML = `<div class="panel-head"><h3>プレステージ<span>PRESTIGE</span></h3>
        <div class="frag">キー <b>${formatNum(p.keys)}</b></div></div>
      ${pm ? `<div class="ms-banner">プレステージミッション挑戦中: <b>${pm.name}</b>（${pm.debuff}）</div>` : ''}
      <div class="prestige-box">
        <div>
          <div class="pr-gain">今プレステージすると <b>+${formatNum(gain)}</b> キー</div>
          <div class="pr-note">${can ? `深度が深いほど多くもらえます（今は深度${s.maxDepth}まで到達）` : why}</div>
          <div class="pr-note">プレステージした回数: ${p.count}回</div>
        </div>
        <button class="mini-btn prestige-btn" data-act="prestige" ${can ? '' : 'disabled'}>プレステージ</button>
      </div>
      ${this.message ? `<p class="pr-msg">${this.message}</p>` : ''}
      <div class="pgrid">${cells}</div>`;

    this.root.querySelector('[data-act="prestige"]')?.addEventListener('click', () => {
      const lines = [
        `プレステージして +${formatNum(gain)} キーを手に入れますか？`,
        '',
        'リセットされるもの: データ、強化、深度、アドオン、フラグメント、ミッションのクリア状況と報酬',
        '残るもの: キーと、キーで買った強化、実績、図鑑、統計の累計',
        '（キーで買った強化やプレステージミッションの報酬で、残せるものが増えます）',
      ];
      if (confirm(lines.join('\n'))) {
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
}
