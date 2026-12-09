/**
 * アドオンのタブ。
 * 装備スロット・インベントリ・選んだアドオンの詳細を並べる。
 * アイコンをドラッグ＆ドロップして装備を切り替えられる（マウスでも指でも動く）。
 */
import { pfx } from './pfx';
import {
  ADDON_BY_ID, bandText, blueprintLeft, BLUEPRINT, fragmentsFor, itemLines, itemName, MAX_SLOTS, RARITIES, RARITY_COLOR, ROLE_NAME, ZERO_DAY,
  type AddonItem,
} from './addons';
import {
  dismantle, dismantleUpTo, equip, inventory, isEquipped, itemByUid, merge, mergeGroup, noteItem, reroll, rerollCost, sortItems,
  substituteCost, unequip,
} from './inventory';
import {
  ACH, canUpdateItem, hasAch, patchesFor, patchProgress, startUpdate, takeUpdate, updatePreview, updateRemaining, updateSlotCount, type UpdateSlot,
} from './singularity';

/** 秒数を「1日2時間3分」のように表す */
export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (d > 0) return `${d}日${h}時間${m}分`;
  if (h > 0) return `${h}時間${m}分`;
  if (m > 0) return `${m}分${r}秒`;
  return `${r}秒`;
}
import { rowDone } from './achievements';
import { clearedLevels, hasUnlock } from './missions';
import type { SaveData } from './save';
import { showToast } from './toast';

/** アップデート枠の ? にカーソルを合わせると出る説明 */
const UPDATE_HELP = `<span class="help" tabindex="0" aria-label="アップデートの説明">?<span class="help-pop">
  <b>アップデートでアドオンを強化</b>
  <span>EPIC 以上のアドオン（+ のものは除く）をここへドラッグすると、パッチを当てて強化できます。</span>
  <span>パッチを<b>すべて</b>当てると完了です。レア度は2段階下がりますが、数値が大きく上がった「+」のアドオンになります（+ だけの効果が付くものもあります）。</span>
  <span>途中で取り出すと、当てたパッチはリセットされます。</span>
  <span><b>深い深度で手に入るアドオンほど</b>パッチの数が多く、時間がかかります。あとのパッチほど1つにかかる時間も長くなります。</span>
  <span>完了したら「受け取る」でインベントリへ（いっぱいのときは受け取れません）。</span>
</span></span>`;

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
      <div class="equip-row">
        <div class="equip-col"><div class="addon-label">装備スロット</div>
        <div class="slots">${slots}</div></div>
        ${this.updateRow()}
      </div>
      ${nothingEquipped && st.items.length > 0 ? '<p class="addon-hint">アイコンを上のスロットへドラッグすると装備できます</p>' : ''}
      <div class="addon-label">インベントリ <b>${inv.length} / ${st.capacity}</b>
        <span class="inv-btns"><button class="mini-btn" data-act="sort" title="+ のついたもの → レア度の高い順 → 役割 → 種類の順に並べます">整列</button>
        <button class="mini-btn" data-act="bulk" title="装備していない COMMON と RARE（+ は除く）を分解します">RARE 以下をまとめて分解</button></span></div>
      ${this.autoMergeRow()}
      <div class="inv" data-inv="1">${cells}</div>
      <div class="addon-detail">${this.detail()}</div>`;
    if (this.locked) this.root.querySelectorAll<HTMLButtonElement>('button[data-act]').forEach((b) => (b.disabled = true));

    this.bind();
  }

  /** アップデート枠（実績 PATCH NOTES で解放） */
  private updateRow(): string {
    const n = updateSlotCount(this.save);
    if (n === 0) return '';
    const slots = Array.from({ length: n }, (_, i) => {
      const u = this.save.sing.updates[i];
      if (!u) return `<div class="upd-slot empty" data-upd="${i}" title="COMMON・RARE 以外のアドオンをドラッグして入れる"><div class="slot"><span>空き</span></div><div class="upd-info">EPIC 以上を<br>ドラッグ</div></div>`;
      const effects = u.ready ? itemLines(u.item) : updatePreview(u.item).map((l, k) => k === 0 ? `後: ${l}` : l);
      return `<div class="upd-slot${u.ready ? ' ready' : ''}" data-upd="${i}">
          <div class="slot">${this.cell(u.item, false)}</div>
          <div class="upd-info"><b>${itemName(u.item)}</b><span data-upd-text="${i}">${this.updateText(u)}</span></div>
          ${u.ready ? '' : `<div class="upd-bar" title="今当てているパッチの進み具合"><i data-upd-bar="${i}" style="width:${(patchProgress(this.save, u) * 100).toFixed(1)}%"></i></div>`}
          <ul class="upd-effects">${effects.map((l) => `<li>${l}</li>`).join('')}</ul>
          <button class="mini-btn${u.ready ? '' : ' danger'}" data-take="${i}">${u.ready ? '受け取る' : '取り出す'}</button>
        </div>`;
    }).join('');
    const cicd = hasAch(this.save, ACH.cicd)
      ? `<div class="addon-label auto-merge" title="5秒以内にアップデートが終わるアドオンを自動で + にする">自動アップデート
          <button class="mini-btn${this.save.sing.autoUpdate ? ' on' : ''}" data-act="cicd-toggle">${this.save.sing.autoUpdate ? 'ON' : 'OFF'}</button></div>`
      : '';
    return `<div class="upd-col"><div class="addon-label">アップデート${UPDATE_HELP}</div>
      <div class="upd-slots">${slots}</div>${cicd}</div>`;
  }

  private updateText(u: UpdateSlot): string {
    if (u.ready) return `完了 → ${RARITIES[u.item.rarity]} +`;
    const n = patchesFor(this.save, u.item.id);
    return `${u.done} / ${n} ・ ${formatDuration(updateRemaining(this.save, u))}`;
  }

  /** 合成できるか（足りない分をフラグメントで補えるかを含む） */
  private mergeState(item: AddonItem): { group: AddonItem[]; sub: { missing: number; cost: number } | null; canMerge: boolean } {
    const equipped = isEquipped(this.st, item.uid);
    const group = equipped ? [] : mergeGroup(this.st, item);
    const sub = hasUnlock(this.save.missions, 'mergeSub') && !equipped && item.rarity < ZERO_DAY && group.length < 3
      ? substituteCost(this.st, item) : null;
    const canMerge = !equipped && item.rarity < ZERO_DAY && (group.length >= 3 || (sub !== null && this.st.fragments >= sub.cost));
    return { group, sub, canMerge };
  }

  /** アップデートの進み具合だけを書き換える（数回/秒） */
  refreshUpdates(): void {
    // プレイ中にフラグメントが増減したら、合成・リロールのボタンの押せる状態と所持数を合わせる
    const frag = this.root.querySelector('.frag b');
    if (frag && frag.textContent !== String(Math.floor(this.st.fragments))) frag.textContent = String(Math.floor(this.st.fragments));
    const sel = this.selected === null ? undefined : itemByUid(this.st, this.selected);
    if (sel && !this.locked) {
      const mb = this.root.querySelector<HTMLButtonElement>('button[data-act="merge"]');
      if (mb) mb.disabled = !this.mergeState(sel).canMerge;
      const rb = this.root.querySelector<HTMLButtonElement>('button[data-act="reroll"]');
      if (rb) rb.disabled = this.st.fragments < rerollCost(sel);
    }
    this.root.querySelectorAll<HTMLElement>('[data-upd-text]').forEach((el) => {
      const u = this.save.sing.updates[Number(el.dataset.updText)];
      if (!u) return;
      if (u.ready && !el.closest('.upd-slot')?.classList.contains('ready')) {
        this.render();
        return;
      }
      const t = this.updateText(u);
      if (el.textContent !== t) el.textContent = t;
    });
    // Blueprint の残りの効果時間と DataMiner+ の今の効力
    this.root.querySelectorAll<HTMLElement>('[data-bp-line]').forEach((el) => {
      const item = itemByUid(this.st, Number(el.dataset.bpLine));
      if (!item) return;
      const s = this.save;
      const t = itemLines(item, { missionLevels: clearedLevels(s.missions), maxDepth: s.maxDepth, depth: s.depth, heldData: s.data })[0];
      if (el.innerHTML !== t) el.innerHTML = t;
    });
    this.root.querySelectorAll<HTMLElement>('[data-upd-bar]').forEach((el) => {
      const u = this.save.sing.updates[Number(el.dataset.updBar)];
      if (u) el.style.width = `${(patchProgress(this.save, u) * 100).toFixed(1)}%`;
    });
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

  private cell(item: AddonItem, draggable = true): string {
    const def = ADDON_BY_ID[item.id];
    const sel = item.uid === this.selected ? ' selected' : '';
    const spent = blueprintLeft(item) <= 0 ? ' spent' : '';
    return `<div class="addon r${item.rarity}${sel}${item.plus ? ' plus' : ''}${spent}" ${draggable ? `data-uid="${item.uid}"` : ''} style="--rc:${RARITY_COLOR[item.rarity]}"
      title="${itemName(item)} [${RARITIES[item.rarity]}]"><svg viewBox="0 0 24 24">${def.icon}</svg></div>`;
  }

  private detail(): string {
    const item = this.selected === null ? undefined : itemByUid(this.st, this.selected);
    if (!item) return '<p class="placeholder">アドオンを選ぶと、効果と入手できる場所を表示します。</p>';
    const def = ADDON_BY_ID[item.id];
    const s = this.save;
    const lines = itemLines(item, { missionLevels: clearedLevels(s.missions), maxDepth: s.maxDepth, depth: s.depth, heldData: s.data });
    const equipped = isEquipped(this.st, item.uid);
    const missions = this.save.missions;
    const { group, sub, canMerge } = this.mergeState(item);
    const mergeLabel = sub
      ? `合成（${group.length}/3 ＋ フラグメント ${sub.cost}）`
      : `合成（${Math.min(group.length, 3)}/3）`;
    const rc = rerollCost(item);
    const rerollBtn = hasUnlock(missions, 'reroll')
      ? `<button class="mini-btn" data-act="reroll" ${this.st.fragments >= rc ? '' : 'disabled'} title="数値と追加効果を抽選し直します">リロール（-${rc}）</button>`
      : '';
    const slots = updateSlotCount(s);
    const freeUpd = s.sing.updates.slice(0, slots).findIndex((u) => !u);
    const updBtn = slots > 0 && !equipped && canUpdateItem(item)
      ? `<button class="mini-btn" data-act="update" ${freeUpd >= 0 ? '' : 'disabled'} title="パッチ ${patchesFor(s, item.id)} 個">アップデート → ${RARITIES[item.rarity - 2]} +</button>`
      : '';
    return `
      <div class="ad-head">
        <div class="addon big r${item.rarity}${item.plus ? ' plus' : ''}" style="--rc:${RARITY_COLOR[item.rarity]}"><svg viewBox="0 0 24 24">${def.icon}</svg></div>
        <div>
          <div class="ad-name">${itemName(item)}</div>
          <div class="ad-tags"><span style="color:${RARITY_COLOR[item.rarity]}">${RARITIES[item.rarity]}</span><span>${ROLE_NAME[def.role]}</span>${equipped ? '<span class="on">装備中</span>' : ''}</div>
        </div>
      </div>
      <ul class="ad-effects">${lines.map((l, i) => `<li class="${i > 0 ? 'extra' : ''}"${i === 0 && (item.id === BLUEPRINT || (item.id === 'miner' && item.plus)) ? ` data-bp-line="${item.uid}"` : ''}>${i > 0 ? '＋ ' : ''}${l}</li>`).join('')}</ul>
      ${slots > 0 && canUpdateItem(item) ? `<div class="ad-upd">アップデート後（${RARITIES[item.rarity - 2]} +）: ${updatePreview(item).join(' ・ ')}</div>` : ''}
      <div class="ad-where">入手できるステージ: <b>${bandText(def)}</b></div>
      <div class="ad-actions">
        ${equipped ? '<button class="mini-btn" data-act="unequip">外す</button>' : '<button class="mini-btn" data-act="equip">装備する</button>'}
        <button class="mini-btn" data-act="merge" ${canMerge ? '' : 'disabled'}>${mergeLabel} → ${item.rarity < ZERO_DAY ? RARITIES[item.rarity + 1] : '-'}</button>
        ${rerollBtn}
        ${updBtn}
        <button class="mini-btn danger" data-act="dismantle" ${equipped ? 'disabled' : ''}>分解（+${fragmentsFor(item.rarity, !!item.plus)}）</button>
      </div>`;
  }

  private bind(): void {
    this.root.querySelectorAll<HTMLElement>('.slots .addon[data-uid], .inv .addon').forEach((el) => this.makeDraggable(el));
    this.root.querySelectorAll<HTMLButtonElement>('[data-take]').forEach((b) => b.addEventListener('click', () => {
      if (this.locked) return;
      const i = Number(b.dataset.take);
      const u = this.save.sing.updates[i];
      if (u && !u.ready && this.save.settings.warnTakeUpdate && !confirm(`${itemName(u.item)} を取り出しますか？当てたパッチ（${u.done} 個）はリセットされます。`)) return;
      const err = takeUpdate(this.save, i);
      if (err) this.note(err);
      this.after();
    }));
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
    if (act === 'cicd-toggle') {
      this.save.sing.autoUpdate = !this.save.sing.autoUpdate;
      return this.after();
    }
    if (act === 'sort') {
      sortItems(st);
      return this.after();
    }
    if (act === 'bulk') {
      const r = dismantleUpTo(st, 1);
      if (r.count > 0) this.note(`RARE 以下を ${r.count} 個分解しました（フラグメント +${r.fragments}）`);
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
        if (item.rarity >= 3 && this.save.settings.warnDismantle && !confirm(`${itemName(item)} [${RARITIES[item.rarity]}] を分解しますか？`)) return;
        dismantle(st, uid);
        this.selected = null;
        break;
      }
      case 'update': {
        const free = this.save.sing.updates.slice(0, updateSlotCount(this.save)).findIndex((u) => !u);
        const err = startUpdate(this.save, uid, free);
        if (err) this.note(err);
        else this.selected = null;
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
        return (under?.closest('[data-slot], [data-inv], [data-upd]') as HTMLElement | null) ?? null;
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
        if (t.dataset.upd !== undefined) {
          err = startUpdate(this.save, uid, Number(t.dataset.upd));
        } else if (t.dataset.slot !== undefined) {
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
