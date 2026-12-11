/**
 * 図鑑のタブ。上の小タブで「アドオン」と「辞典」を切り替える。
 * アドオン: 全アドオンを深度の順に並べ、一度でも手に入れたものは効果の表を見せる。
 * アップデートが解放されたら、その下の小タブで「アップグレード済」（+ のアドオン）の表に切り替えられる。
 * 辞典: 作中の用語の説明（glossary.ts）。図鑑のタブは最初から使え、アドオンが解放されるまでは辞典だけを見せる。
 */
import { tr } from './i18n';
import { ADDONS, bandText, itemName, mainEffect, PLUS_BONUS, RARITIES, RARITY_COLOR, ROLE_NAME, valuesOf, type AddonDef } from './addons';
import type { SaveData } from './save';
import { updatesUnlocked } from './singularity';
import { syncGlossary, TERM_CATS, TERMS } from './glossary';

type CodexPage = 'addon' | 'glossary';
let page: CodexPage = 'addon';

type CodexSub = 'normal' | 'plus';
let sub: CodexSub = 'normal';

/** レア度ごとの効果の表（+ は2つ目の効果も同じ行に書く） */
function valueRows(def: AddonDef, plus: boolean): string {
  const bonus = plus ? PLUS_BONUS[def.id] : undefined;
  return valuesOf(def.id, plus).map((v, r) => {
    const text = mainEffect(def.id, plus).text(v) + (bonus ? tr(' ・ {0}', bonus.text(bonus.values[r])) : '');
    return `<tr><th style="color:${RARITY_COLOR[r]}">${RARITIES[r]}${plus ? '+' : ''}</th><td>${text}</td></tr>`;
  }).join('');
}

export function renderCodex(save: SaveData, root: HTMLElement): void {
  if (!save.addons.unlocked) page = 'glossary';
  const pages = save.addons.unlocked
    ? `<div class="sub-tabs">${([['addon', tr('アドオン')], ['glossary', tr('辞典')]] as const)
      .map(([id, name]) => `<button class="sub-tab${id === page ? ' on' : ''}" data-codex-page="${id}">${name}</button>`).join('')}</div>`
    : '';
  const head = `<div class="panel-head"><h3>${tr('図鑑')}<span>CODEX</span></h3></div>${pages}`;
  if (page === 'glossary') renderGlossary(save, root, head);
  else renderAddonCodex(save, root, head);
  root.querySelectorAll<HTMLButtonElement>('[data-codex-page]').forEach((b) => b.addEventListener('click', () => {
    page = b.dataset.codexPage as CodexPage;
    renderCodex(save, root);
  }));
}

/** 辞典: 載った用語だけを分類ごとに並べる */
function renderGlossary(save: SaveData, root: HTMLElement, head: string): void {
  syncGlossary(save);
  const known = new Set(save.glossary);
  const groups = TERM_CATS.map((cat) => {
    const terms = TERMS.filter((t) => t.cat === cat.id && known.has(t.id));
    if (terms.length === 0) return '';
    return `<div class="gl-cat">${cat.name}</div>${terms.map((t) => `<div class="gl-term">
      <div class="gl-name">${t.name}</div>
      <div class="gl-row"><span class="gl-tag">GAME</span><p>${t.game}</p></div>
      ${t.lore ? `<div class="gl-row lore"><span class="gl-tag">LORE</span><p>${t.lore}</p></div>` : ''}
    </div>`).join('')}`;
  }).join('');
  const count = TERMS.filter((t) => known.has(t.id)).length;
  root.innerHTML = `${head}
    <div class="addon-label">${tr('辞典に載っている用語')} <b>${count} / ${TERMS.length}</b></div>
    <div class="glossary">${groups}</div>`;
}

function renderAddonCodex(save: SaveData, root: HTMLElement, head: string): void {
  const found = new Set(save.addons.discovered);
  const canPlus = updatesUnlocked(save);
  if (!canPlus) sub = 'normal';
  const plus = sub === 'plus';
  const cards = ADDONS.map((def) => {
    if (!found.has(def.id)) {
      return `<div class="codex-card unknown">
        <div class="addon big" style="--rc:#2a3d5c"><span class="codex-q">?</span></div>
        <div class="codex-body">
          <div class="ad-name">？？？</div>
          <div class="ad-where">${tr('入手できるステージ:')} <b>${bandText(def)}</b></div>
        </div>
      </div>`;
    }
    return `<div class="codex-card">
      <div class="addon big${plus ? ' plus' : ''}" style="--rc:${RARITY_COLOR[plus ? 2 : 0]}"><svg viewBox="0 0 24 24">${def.icon}</svg></div>
      <div class="codex-body">
        <div class="ad-name">${itemName({ id: def.id, plus })}</div>
        <div class="ad-tags"><span>${ROLE_NAME[def.role]}</span></div>
        <div class="ad-where">${plus ? tr('EPIC 以上をアップデートすると手に入る（レア度は2段階下がる）') : `${tr('入手できるステージ:')} <b>${bandText(def)}</b>`}</div>
        <table class="codex-values">${valueRows(def, plus)}</table>
      </div>
    </div>`;
  }).join('');
  const tabs = canPlus
    ? `<div class="sub-tabs">${([['normal', tr('通常')], ['plus', tr('アップグレード済')]] as const)
      .map(([id, name]) => `<button class="sub-tab${id === sub ? ' on' : ''}" data-codex="${id}">${name}</button>`).join('')}</div>`
    : '';
  root.innerHTML = `${head}
    ${tabs}
    <div class="addon-label">${tr('入手したことのあるアドオン')} <b>${found.size} / ${ADDONS.length}</b></div>
    <div class="codex">${cards}</div>`;
  root.querySelectorAll<HTMLButtonElement>('[data-codex]').forEach((b) => b.addEventListener('click', () => {
    sub = b.dataset.codex as CodexSub;
    renderCodex(save, root);
  }));
}
