/**
 * アドオンのタブ。
 * 装備スロット・インベントリ・選んだアドオンの詳細を並べる。
 * アイコンをドラッグ＆ドロップして装備を切り替えられる（マウスでも指でも動く）。
 */
import { pfx } from './pfx';
import {
  ADDON_BY_ID, bandText, fragmentsFor, itemLines, itemName, MAX_SLOTS, RARITIES, RARITY_COLOR, ROLE_NAME, ZERO_DAY,
  type AddonItem,
} from './addons';
import {
  dismantle, dismantleUpTo, equip, inventory, isEquipped, itemByUid, merge, mergeGroup, noteItem, REROLL_COST, reroll, sortItems,
  substituteCost, unequip,
} from './inventory';
import { rowDone } from './achievements';
import { hasUnlock } from './missions';
import type { SaveData } from './save';
import { showToast } from './toast';

/** ドラッグを始めたとみなす移動量（px）。これより小さければクリック扱い */
const DRAG_THRESHOLD = 6;

export class AddonPanel {
  private selected: number | null = null;

  constructor(
    private readonly save: SaveData,
    private readonly root: HTMLElement,
    /** 装備や持ち物が変わったとき */
    private readonly changed: (kind?: 'merge') => void,
  ) {}

  private get st() {
    return this.save.addons;
  }

  /** ミッション中はアドオンを変更できない */
  private get locked(): boolean {
    return this.save.missions.active !== null;
  }

  render(): void {
    const st = this.st;
    if (this.selected !== null && !itemByUid(st, this.selected)) this.selected = null;
    const inv = inventory(st);
    const slots = Array.from({ length: MAX_SLOTS }, (_, i) => {
      if (i >= st.equipped.length) {
        return `<div class="slot locked"><span>実績で解放</span></div>`;
      }
      const uid = st.equipped[i];
      const item = uid === null ? undefined : itemByUid(st, uid);
      // プレステージミッション THIN CLIENT の間は、3つ目以降のスロットが効かない
      if (i >= pfx.slotLimit) {
        return `<div class="slot thin" data-slot="${i}" title="THIN CLIENT に挑戦中のため、このスロットは効きません">${item ? this.cell(item) : ''}<span class="thin-mark">無効</span></div>`;
      }
      return `<div class="slot" data-slot="${i}">${item ? this.cell(item) : '<span>空き</span>'}</div>`;
    }).join('');
    const cells = inv.map((i) => this.cell(i)).join('')
      + Array.from({ length: Math.max(0, st.capacity - inv.length) }, () => '<div class="inv-empty"></div>').join('');
    const nothingEquipped = st.equipped.every((u) => u === null);

    this.root.innerHTML = `
      <div class="panel-head"><h3>アドオン<span>ADD-ON</span></h3>
        <div class="frag" title="アドオンを分解すると手に入る素材">フラグメント <b>${Math.floor(st.fragments)}</b></div></div>
      ${this.locked ? '<div class="ms-banner">ミッションに挑戦中のため、アドオンは変更できません</div>' : ''}
      <div class="addon-label">装備スロット</div>
      <div class="slots">${slots}</div>
      ${nothingEquipped && st.items.length > 0 ? '<p class="addon-hint">アイコンを上のスロットへドラッグすると装備できます</p>' : ''}
      <div class="addon-label">インベントリ <b>${inv.length} / ${st.capacity}</b>
        <span class="inv-btns"><button class="mini-btn" data-act="sort" title="レア度の高い順 → 役割 → 種類の順に並べます">整列</button>
        <button class="mini-btn" data-act="bulk">COMMON をまとめて分解</button></span></div>
      ${this.autoMergeRow()}
      <div class="inv" data-inv="1">${cells}</div>
      <div class="addon-detail">${this.detail()}</div>`;
    if (this.locked) this.root.querySelectorAll<HTMLButtonElement>('button[data-act]').forEach((b) => (b.disabled = true));

    this.bind();
  }

  /** 自動合成の設定（実績5行目で解放） */
  private autoMergeRow(): string {
    if (!rowDone(this.save, 4)) return '';
    const am = this.st.autoMerge;
    const opts = [0, 1, 2, 3].map((r) => `<option value="${r}" ${am.upTo === r ? 'selected' : ''}>${RARITIES[r]} まで使う（${RARITIES[r + 1]} まで作る）</option>`).join('');
    return `<div class="addon-label auto-merge">自動合成
      <button class="mini-btn${am.on ? ' on' : ''}" data-act="am-toggle">${am.on ? 'ON' : 'OFF'}</button>
      <select data-am ${am.on ? '' : 'disabled'}>${opts}</select></div>`;
  }

  private cell(item: AddonItem): string {
    const def = ADDON_BY_ID[item.id];
    const sel = item.uid === this.selected ? ' selected' : '';
    return `<div class="addon r${item.rarity}${sel}${item.plus ? ' plus' : ''}" data-uid="${item.uid}" style="--rc:${RARITY_COLOR[item.rarity]}"
      title="${itemName(item)} [${RARITIES[item.rarity]}]"><svg viewBox="0 0 24 24">${def.icon}</svg></div>`;
  }

  private detail(): string {
    const item = this.selected === null ? undefined : itemByUid(this.st, this.selected);
    if (!item) return '<p class="placeholder">アドオンを選ぶと、効果と入手できる場所を表示します。</p>';
    const def = ADDON_BY_ID[item.id];
    const lines = itemLines(item);
    const equipped = isEquipped(this.st, item.uid);
    const group = equipped ? [] : mergeGroup(this.st, item);
    const missions = this.save.missions;
    const sub = hasUnlock(missions, 'mergeSub') && !equipped && item.rarity < ZERO_DAY && group.length < 3
      ? substituteCost(this.st, item) : null;
    const canMerge = !equipped && item.rarity < ZERO_DAY && (group.length >= 3 || (sub !== null && this.st.fragments >= sub.cost));
    const mergeLabel = sub
      ? `合成（${group.length}/3 ＋ フラグメント ${sub.cost}）`
      : `合成（${Math.min(group.length, 3)}/3）`;
    const rerollBtn = hasUnlock(missions, 'reroll')
      ? `<button class="mini-btn" data-act="reroll" ${this.st.fragments >= REROLL_COST[item.rarity] ? '' : 'disabled'} title="数値と追加効果を抽選し直します">リロール（-${REROLL_COST[item.rarity]}）</button>`
      : '';
    return `
      <div class="ad-head">
        <div class="addon big r${item.rarity}${item.plus ? ' plus' : ''}" style="--rc:${RARITY_COLOR[item.rarity]}"><svg viewBox="0 0 24 24">${def.icon}</svg></div>
        <div>
          <div class="ad-name">${itemName(item)}</div>
          <div class="ad-tags"><span style="color:${RARITY_COLOR[item.rarity]}">${RARITIES[item.rarity]}</span><span>${ROLE_NAME[def.role]}</span>${equipped ? '<span class="on">装備中</span>' : ''}</div>
        </div>
      </div>
      <ul class="ad-effects">${lines.map((l, i) => `<li class="${i > 0 ? 'extra' : ''}">${i > 0 ? '＋ ' : ''}${l}</li>`).join('')}</ul>
      <div class="ad-where">入手できるステージ: <b>${bandText(def)}</b></div>
      <div class="ad-actions">
        ${equipped ? '<button class="mini-btn" data-act="unequip">外す</button>' : '<button class="mini-btn" data-act="equip">装備する</button>'}
        <button class="mini-btn" data-act="merge" ${canMerge ? '' : 'disabled'}>${mergeLabel} → ${item.rarity < ZERO_DAY ? RARITIES[item.rarity + 1] : '-'}</button>
        ${rerollBtn}
        <button class="mini-btn danger" data-act="dismantle" ${equipped ? 'disabled' : ''}>分解（+${fragmentsFor(item.rarity)}）</button>
      </div>`;
  }

  private bind(): void {
    this.root.querySelectorAll<HTMLElement>('.slots .addon, .inv .addon').forEach((el) => this.makeDraggable(el));
    this.root.querySelectorAll<HTMLButtonElement>('button[data-act]').forEach((b) => {
      b.addEventListener('click', () => this.action(b.dataset.act!));
    });
    this.root.querySelector<HTMLSelectElement>('select[data-am]')?.addEventListener('change', (e) => {
      this.st.autoMerge.upTo = Number((e.target as HTMLSelectElement).value);
      this.after();
    });
  }

  private action(act: string): void {
    const st = this.st;
    const uid = this.selected;
    if (this.locked) return;
    if (act === 'am-toggle') {
      st.autoMerge.on = !st.autoMerge.on;
      return this.after();
    }
    if (act === 'sort') {
      sortItems(st);
      return this.after();
    }
    if (act === 'bulk') {
      const r = dismantleUpTo(st, 0);
      if (r.count > 0) this.note(`COMMON を ${r.count} 個分解しました（フラグメント +${r.fragments}）`);
      return this.after();
    }
    if (uid === null) return;
    const item = itemByUid(st, uid);
    if (!item) return;
    switch (act) {
      case 'equip': {
        const free = st.equipped.indexOf(null);
        const err = free < 0 ? '空いているスロットがありません。ドラッグして入れ替えてください' : equip(st, uid, free);
        if (err) this.note(err);
        break;
      }
      case 'unequip': {
        const err = unequip(st, st.equipped.indexOf(uid));
        if (err) this.note(err);
        break;
      }
      case 'dismantle': {
        if (item.rarity >= 3 && !confirm(`${itemName(item)} [${RARITIES[item.rarity]}] を分解しますか？`)) return;
        dismantle(st, uid);
        this.selected = null;
        break;
      }
      case 'reroll': {
        const err = reroll(st, uid, Math.random);
        if (typeof err === 'string') this.note(err);
        break;
      }
      case 'merge': {
        const made = merge(st, uid, Math.random, hasUnlock(this.save.missions, 'mergeSub'));
        if (typeof made === 'string') {
          this.note(made);
          break;
        }
        this.save.stats.merges++;
        noteItem(this.save, made, true);
        this.selected = made.uid;
        showToast({
          kind: 'COMPILE', title: `${itemName(made)} <span style="color:${RARITY_COLOR[made.rarity]}">[${RARITIES[made.rarity]}]</span>`,
          body: '合成に成功しました', color: RARITY_COLOR[made.rarity], icon: ADDON_BY_ID[made.id].icon,
        });
        return this.after('merge');
      }
    }
    this.after();
  }

  private after(kind?: 'merge'): void {
    this.changed(kind);
    this.render();
  }

  private note(text: string): void {
    showToast({ kind: 'ADD-ON', title: text, color: '#ff8fa3' });
  }

  /** クリックで選択、ドラッグで装備の切り替え */
  private makeDraggable(el: HTMLElement): void {
    const uid = Number(el.dataset.uid);
    el.addEventListener('pointerdown', (down) => {
      if (down.button !== 0) return;
      down.preventDefault();
      const sx = down.clientX;
      const sy = down.clientY;
      let ghost: HTMLElement | null = null;
      let hover: HTMLElement | null = null;

      const target = (x: number, y: number): HTMLElement | null => {
        const under = document.elementFromPoint(x, y) as HTMLElement | null;
        return (under?.closest('[data-slot], [data-inv]') as HTMLElement | null) ?? null;
      };
      const move = (e: PointerEvent) => {
        if (!ghost) {
          if (Math.hypot(e.clientX - sx, e.clientY - sy) < DRAG_THRESHOLD) return;
          ghost = el.cloneNode(true) as HTMLElement;
          ghost.classList.add('ghost');
          document.body.appendChild(ghost);
          el.classList.add('dragging');
        }
        ghost.style.transform = `translate(${e.clientX - 22}px, ${e.clientY - 22}px)`;
        const t = target(e.clientX, e.clientY);
        if (t !== hover) {
          hover?.classList.remove('drop-hover');
          hover = t;
          hover?.classList.add('drop-hover');
        }
      };
      const up = (e: PointerEvent) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        hover?.classList.remove('drop-hover');
        el.classList.remove('dragging');
        if (!ghost) {
          // 動かさずに離したら選択
          this.selected = this.selected === uid ? null : uid;
          this.render();
          return;
        }
        ghost.remove();
        const t = target(e.clientX, e.clientY);
        if (!t) return;
        if (this.locked) {
          this.note('ミッションに挑戦中のため、アドオンは変更できません');
          return;
        }
        const st = this.st;
        let err: string | null = null;
        if (t.dataset.slot !== undefined) {
          err = equip(st, uid, Number(t.dataset.slot));
        } else if (t.dataset.inv !== undefined) {
          const from = st.equipped.indexOf(uid);
          if (from >= 0) err = unequip(st, from);
        }
        if (err) this.note(err);
        this.selected = uid;
        this.after();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
  }
}
