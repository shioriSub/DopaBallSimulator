/**
 * 図鑑のタブ。全アドオンを深度の順に並べ、一度でも手に入れたものは効果の表を見せる。
 */
import { ADDONS, bandText, itemName, perks, RARITIES, RARITY_COLOR, ROLE_NAME, valuesOf } from './addons';
import type { SaveData } from './save';

export function renderCodex(save: SaveData, root: HTMLElement): void {
  const found = new Set(save.addons.discovered);
  // LOCKDOWN レベル5のあとは、強化されたもの（+）の名前と値で載せる
  const plus = perks.plusItems;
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
    const rows = valuesOf(def.id, plus).map((v, r) => `<tr><th style="color:${RARITY_COLOR[r]}">${RARITIES[r]}</th><td>${def.text(v)}</td></tr>`).join('');
    return `<div class="codex-card">
      <div class="addon big" style="--rc:${RARITY_COLOR[0]}"><svg viewBox="0 0 24 24">${def.icon}</svg></div>
      <div class="codex-body">
        <div class="ad-name">${itemName({ id: def.id, plus })}</div>
        <div class="ad-tags"><span>${ROLE_NAME[def.role]}</span></div>
        <div class="ad-where">入手できるステージ: <b>${bandText(def)}</b></div>
        <table class="codex-values">${rows}</table>
      </div>
    </div>`;
  }).join('');
  root.innerHTML = `<div class="panel-head"><h3>図鑑<span>CODEX</span></h3></div>
    <div class="addon-label">入手したことのあるアドオン <b>${found.size} / ${ADDONS.length}</b></div>
    <div class="codex">${cards}</div>`;
}
