/**
 * 図鑑のタブ。全アドオンを深度の順に並べ、一度でも手に入れたものは効果の表を見せる。
 * アップデートが解放されたら、上の小タブで「アップグレード済」（+ のアドオン）の表に切り替えられる。
 */
import { ADDONS, bandText, itemName, mainEffect, PLUS_BONUS, RARITIES, RARITY_COLOR, ROLE_NAME, valuesOf, type AddonDef } from './addons';
import type { SaveData } from './save';
import { updatesUnlocked } from './singularity';

type CodexSub = 'normal' | 'plus';
let sub: CodexSub = 'normal';

/** レア度ごとの効果の表（+ は2つ目の効果も同じ行に書く） */
function valueRows(def: AddonDef, plus: boolean): string {
  const bonus = plus ? PLUS_BONUS[def.id] : undefined;
  return valuesOf(def.id, plus).map((v, r) => {
    const text = mainEffect(def.id, plus).text(v) + (bonus ? ` ・ ${bonus.text(bonus.values[r])}` : '');
    return `<tr><th style="color:${RARITY_COLOR[r]}">${RARITIES[r]}${plus ? '+' : ''}</th><td>${text}</td></tr>`;
  }).join('');
}

export function renderCodex(save: SaveData, root: HTMLElement): void {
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
          <div class="ad-where">入手できるステージ: <b>${bandText(def)}</b></div>
        </div>
      </div>`;
    }
    return `<div class="codex-card">
      <div class="addon big${plus ? ' plus' : ''}" style="--rc:${RARITY_COLOR[plus ? 2 : 0]}"><svg viewBox="0 0 24 24">${def.icon}</svg></div>
      <div class="codex-body">
        <div class="ad-name">${itemName({ id: def.id, plus })}</div>
        <div class="ad-tags"><span>${ROLE_NAME[def.role]}</span></div>
        <div class="ad-where">${plus ? 'EPIC 以上をアップデートすると手に入る（レア度は2段階下がる）' : `入手できるステージ: <b>${bandText(def)}</b>`}</div>
        <table class="codex-values">${valueRows(def, plus)}</table>
      </div>
    </div>`;
  }).join('');
  const tabs = canPlus
    ? `<div class="sub-tabs">${([['normal', '通常'], ['plus', 'アップグレード済']] as const)
      .map(([id, name]) => `<button class="sub-tab${id === sub ? ' on' : ''}" data-codex="${id}">${name}</button>`).join('')}</div>`
    : '';
  root.innerHTML = `<div class="panel-head"><h3>図鑑<span>CODEX</span></h3></div>
    ${tabs}
    <div class="addon-label">入手したことのあるアドオン <b>${found.size} / ${ADDONS.length}</b></div>
    <div class="codex">${cards}</div>`;
  root.querySelectorAll<HTMLButtonElement>('[data-codex]').forEach((b) => b.addEventListener('click', () => {
    sub = b.dataset.codex as CodexSub;
    renderCodex(save, root);
  }));
}
