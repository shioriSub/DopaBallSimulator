/**
 * 画面の文字やメニュー（HTML 部分）。
 */
import { ACHIEVEMENTS, ROWS, rowDone } from './achievements';
import { BASE_DROP_RATE, BASE_PERKS, perks } from './addons';
import { BASE_TRACE_SECONDS } from './config';
import { Decimal } from './big';
import { formatBytes, formatNum } from './format';
import { currentStats, modsOf } from './inventory';
import { pfx } from './pfx';
import { COMPRESS_MAX_LEVEL, PMISSION_BY_ID, pmCleared, prestigeMults } from './prestige';
import type { Mods } from './mods';
import type { SaveData } from './save';
import type { StageSim } from './sim';
import { AddonPanel } from './ui-addons';
import { renderCodex } from './ui-codex';
import { PrestigePanel, type PrestigeHandlers } from './ui-prestige';
import { SingularityPanel, type SingularityHandlers } from './ui-singularity';
import { ACH, hasAch, SMISSION_BY_ID, singUnlocked, updateSlotCount } from './singularity';
import { MissionPanel, type MissionHandlers } from './ui-missions';
import { clearedLevels, MISSION_BY_ID } from './missions';
import {
  displayLevel, isLocked, totalLevel, isMaxed, quote, UPGRADE_BY_ID, UPGRADES, type BuyMode, type UpgradeDef, type UpgradeId,
  applyPowerExp, heldDataHitGain,
} from './upgrades';

export interface UiHandlers extends MissionHandlers, PrestigeHandlers, SingularityHandlers {
  buy(id: UpgradeId, mode: BuyMode): boolean;
  changeDepth(delta: number): void;
  settingsChanged(): void;
  addonsChanged(): void;
  resetSave(): void;
}

type TabId = 'upgrade' | 'addon' | 'codex' | 'mission' | 'prestige' | 'singularity' | 'achievement' | 'stats' | 'option';

/** タブの一覧。lock が文字列を返すあいだは鍵付き（その文字列が解放条件） */
const TABS: { id: TabId; name: string; lock?: (s: SaveData) => string | null }[] = [
  { id: 'upgrade', name: '強化' },
  { id: 'addon', name: 'アドオン', lock: (s) => (s.addons.unlocked ? null : '実績の1行目をそろえると解放') },
  { id: 'codex', name: '図鑑', lock: (s) => (s.addons.unlocked ? null : '実績の1行目をそろえると解放') },
  {
    id: 'mission', name: 'ミッション',
    lock: (s) => (s.missionsUnlocked ? null : '実績の2行目をそろえると解放'),
  },
  { id: 'prestige', name: 'プレステージ', lock: (s) => (s.prestigeUnlocked ? null : '実績の8行目をそろえると解放') },
  { id: 'singularity', name: 'シンギュラリティ', lock: (s) => (singUnlocked(s) ? null : '実績の11行目をそろえると解放') },
  { id: 'achievement', name: '実績' },
  { id: 'stats', name: '統計' },
  { id: 'option', name: 'オプション' },
];

const LOCK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

const ICONS: Record<UpgradeId, string> = {
  power: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  split: '<circle cx="7" cy="12" r="3"/><circle cx="17" cy="6" r="3"/><circle cx="17" cy="18" r="3"/><path d="M10 11l4-3M10 13l4 3"/>',
  startBalls: '<circle cx="6" cy="16" r="2.5"/><circle cx="12" cy="16" r="2.5"/><circle cx="18" cy="16" r="2.5"/><path d="M12 4v7M9 8l3 3 3-3"/>',
  speed: '<path d="M3 12h10M5 7h12M5 17h12"/><path d="M17 4l4 3-4 3"/>',
  dataGain: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
  trace: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  hitGain: '<path d="M4 20l6-6M14 4l6 6-8 8-6-6z"/><path d="M16 2v2M22 8h-2"/>',
};

interface UpgradeRow {
  def: UpgradeDef;
  root: HTMLElement;
  lv: HTMLElement;
  eff: HTMLElement;
  mile: HTMLElement | null;
  btn: HTMLButtonElement;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export class Ui {
  private tab: TabId = 'upgrade';
  private mode: BuyMode = 1;
  private rows: UpgradeRow[] = [];
  /** CHECKSUM の間だけ出す、強化の合計レベルの表示 */
  private checksum: HTMLElement | null = null;
  private readonly panel = $('panel');
  private addonPanel: AddonPanel;
  private missionPanel: MissionPanel;
  private prestigePanel: PrestigePanel;
  private singPanel: SingularityPanel;
  private slowTimer = 0;
  private readonly el = {
    depth: $('depth'), boss: $('bossBadge'), mission: $('missionBadge'), pm: $('pmBadge'), prev: $<HTMLButtonElement>('prevDepth'), next: $<HTMLButtonElement>('nextDepth'), prev10: $<HTMLButtonElement>('prevDepth10'), next10: $<HTMLButtonElement>('nextDepth10'), loop: $<HTMLButtonElement>('loopDepth'),
    hudData: $('hudData'), layerInfo: $('layerInfo'), tracePct: $('tracePct'), traceBar: $('traceBar'),
    hudBalls: $('hudBalls'), hudLayer: $('hudLayer'), menuData: $('menuData'), menuBalls: $('menuBalls'), menuPower: $('menuPower'),
    trace: document.querySelector('.trace') as HTMLElement,
  };

  constructor(private readonly save: SaveData, private readonly h: UiHandlers) {
    this.addonPanel = new AddonPanel(save, this.panel, () => h.addonsChanged());
    this.missionPanel = new MissionPanel(save, this.panel, h);
    this.prestigePanel = new PrestigePanel(save, this.panel, h);
    this.singPanel = new SingularityPanel(save, this.panel, h);
    this.renderTabs();
    this.renderPanel();
    this.el.prev.addEventListener('click', () => h.changeDepth(-1));
    this.el.next.addEventListener('click', () => h.changeDepth(1));
    // 10個ずつ（端を越える分は、1 か最も深く到達した深度で止まる）
    this.el.prev10.addEventListener('click', () => h.changeDepth(-10));
    this.el.next10.addEventListener('click', () => h.changeDepth(10));
    // クリアしても次へ進まない（同じ深度をくり返す）切り替え。オプションの「自動で次のステージへ」と同じ設定
    this.el.loop.addEventListener('click', () => {
      this.save.settings.autoAdvance = !this.save.settings.autoAdvance;
      h.settingsChanged();
      if (this.tab === 'option') this.renderOptions();
    });
    $('menuBtn').addEventListener('click', () => this.setMenuOpen(true));
    $('closeMenu').addEventListener('click', () => this.setMenuOpen(false));
  }

  private setMenuOpen(open: boolean): void {
    document.body.classList.toggle('menu-open', open);
    // ボールのエリアの大きさが変わったことを知らせる
    window.dispatchEvent(new Event('resize'));
  }

  /** 毎フレーム更新する HUD */
  updateHud(sim: StageSim): void {
    const s = this.save;
    const data = formatBytes(s.data);
    setText(this.el.hudData, data);
    setText(this.el.menuData, data);
    setText(this.el.depth, String(sim.depth));
    this.el.boss.hidden = !sim.boss;
    const m = s.missions.active;
    this.el.mission.hidden = !m;
    if (m) {
      // 見出しの横は狭いので短く書き、詳しくは title に出す
      setText(this.el.mission, `${MISSION_BY_ID[m.id].name} Lv${m.diff}`);
      this.el.mission.title = `ミッション挑戦中: ${MISSION_BY_ID[m.id].name} レベル${m.diff}`;
    }
    // プレステージミッションとシンギュラリティミッションは同時に受けられないので、同じ場所に出す
    const pm = s.prestige.mission ? PMISSION_BY_ID[s.prestige.mission] : null;
    const sm = s.sing.mission ? SMISSION_BY_ID[s.sing.mission] : null;
    this.el.pm.hidden = !pm && !sm;
    if (pm) {
      setText(this.el.pm, pm.name);
      this.el.pm.title = `プレステージミッション挑戦中: ${pm.debuff}`;
    } else if (sm) {
      setText(this.el.pm, sm.name);
      this.el.pm.title = `シンギュラリティミッション挑戦中: ${sm.debuff}`;
    }
    this.el.pm.classList.toggle('sm', !pm && !!sm);
    this.el.prev.disabled = s.depth <= 1 || !!m;
    this.el.next.disabled = s.depth >= s.maxDepth || !!m;
    this.el.prev10.disabled = this.el.prev.disabled;
    this.el.next10.disabled = this.el.next.disabled;
    const looping = !s.settings.autoAdvance;
    if (this.el.loop.classList.contains('on') !== looping) {
      this.el.loop.classList.toggle('on', looping);
      this.el.loop.setAttribute('aria-pressed', String(looping));
      this.el.loop.title = looping ? 'くり返し中（クリアしても次へ進まない）' : 'クリアしたら次の深度へ進む';
    }
    const layer = `${Math.min(sim.cur + 1, sim.layerCount)} / ${sim.layerCount}`;
    setText(this.el.layerInfo, layer);
    setText(this.el.hudLayer, `${Math.min(sim.cur + 1, sim.layerCount)}/${sim.layerCount}`);
    const pct = Math.floor(sim.trace * 100);
    setText(this.el.tracePct, `${pct}%`);
    this.el.traceBar.style.width = `${sim.trace * 100}%`;
    this.el.trace.classList.toggle('danger', sim.trace > 0.75);
    const balls = formatNum(sim.balls.length) + (sim.overflow > 0 ? ` +${formatNum(sim.overflow)}` : '');
    setText(this.el.hudBalls, formatNum(sim.balls.length));
    setText(this.el.menuBalls, balls);
    // 衝突で全てのボールの威力が上がっていく様子を見せる
    setText(this.el.menuPower, formatNum(sim.hitPower.floor()));
  }

  /** 強化一覧などの更新（数回/秒で十分） */
  refresh(): void {
    if (this.tab === 'upgrade') this.refreshUpgrades();
    if (this.tab === 'addon') this.addonPanel.refreshUpdates();
    // 実績の進み具合や統計は1秒ごとに描き直す
    if (++this.slowTimer >= 5) {
      this.slowTimer = 0;
      if (this.tab === 'achievement' || this.tab === 'stats') this.renderPanel(true);
    }
  }

  /** 解放状況などが変わったとき、タブと中身をすべて描き直す */
  refreshAll(): void {
    this.renderTabs();
    // アドオンをドラッグしている最中は、中身を描き直さない
    if (this.tab !== 'upgrade' && !document.querySelector('.ghost')) this.renderPanel(true);
  }

  private renderTabs(): void {
    const nav = $('tabs');
    nav.innerHTML = '';
    for (const t of TABS) {
      const b = document.createElement('button');
      const locked = !!t.lock?.(this.save);
      const glow = t.id === 'addon' ? this.save.addons.glow : this.save.tabGlow.includes(t.id);
      b.className = 'tab' + (t.id === this.tab ? ' active' : '') + (locked ? ' locked' : '') + (glow ? ' glow' : '');
      b.innerHTML = (locked ? LOCK_SVG : '') + t.name;
      b.addEventListener('click', () => {
        this.tab = t.id;
        // 解放を知らせる光は、タブを押したら止める
        if (glow) {
          if (t.id === 'addon') this.save.addons.glow = false;
          else this.save.tabGlow = this.save.tabGlow.filter((id) => id !== t.id);
          this.h.settingsChanged();
        }
        this.renderTabs();
        this.renderPanel();
      });
      nav.appendChild(b);
    }
  }

  /**
   * 今のタブの中身を描き直す。keepScroll なら、描き直す前のスクロール位置に戻す
   * （同じタブの描き直し用。ブラウザのスクロール固定は .panel では切っている。
   * 以前は描き直しのたびに少しずつ下へずれ、実績の画面で放置すると下へ流れていった）
   */
  private renderPanel(keepScroll = false): void {
    const top = this.panel.scrollTop;
    this.drawPanel();
    if (keepScroll) this.panel.scrollTop = top;
  }

  private drawPanel(): void {
    const t = TABS.find((x) => x.id === this.tab)!;
    this.panel.innerHTML = '';
    this.rows = [];
    this.checksum = null;
    const lock = t.lock?.(this.save);
    if (lock) {
      this.panel.innerHTML = `<div class="panel-head"><h3>${t.name}</h3></div>
        <p class="placeholder">${LOCK_SVG.replace('<svg', '<svg width="12" height="12"')} <b>${lock}</b></p>`;
      return;
    }
    switch (this.tab) {
      case 'upgrade': return this.renderUpgrades();
      case 'addon': return this.addonPanel.render();
      case 'codex': return renderCodex(this.save, this.panel);
      case 'prestige': return this.prestigePanel.render();
      case 'singularity': return this.singPanel.render();
      case 'mission': return this.missionPanel.render();
      case 'achievement': return this.renderAchievements();
      case 'stats': return this.renderStats();
      case 'option': return this.renderOptions();
      default: return;
    }
  }

  private renderUpgrades(): void {
    const head = document.createElement('div');
    head.className = 'panel-head';
    head.innerHTML = '<h3>強化<span>UPGRADE</span></h3>';
    const toggle = document.createElement('div');
    toggle.className = 'buy-toggle';
    for (const m of [1, 10, 'max'] as BuyMode[]) {
      const b = document.createElement('button');
      b.textContent = m === 'max' ? 'MAX' : `x${m}`;
      b.className = m === this.mode ? 'on' : '';
      b.addEventListener('click', () => {
        this.mode = m;
        toggle.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
        this.refreshUpgrades();
      });
      toggle.appendChild(b);
    }
    head.appendChild(toggle);
    this.panel.appendChild(head);
    if (pfx.checksumMod > 0) {
      this.checksum = document.createElement('div');
      this.checksum.className = 'checksum';
      this.panel.appendChild(this.checksum);
    }

    for (const def of UPGRADES) {
      const root = document.createElement('div');
      root.className = 'upg';
      root.innerHTML = `
        <div class="ico"><svg viewBox="0 0 24 24">${ICONS[def.id]}</svg></div>
        <div>
          <div class="name">${def.name}<span class="lv"></span></div>
          <div class="eff"></div>
          ${def.milestones ? `<div class="mile" title="次の節目（効果${def.milestoneMult ?? 2}倍）まで"><i></i></div>` : ''}
        </div>
        <button class="buy"></button>`;
      const btn = root.querySelector('button') as HTMLButtonElement;
      btn.addEventListener('click', () => {
        if (this.h.buy(def.id, this.mode)) {
          root.classList.remove('bought');
          void root.offsetWidth; // アニメーションをやり直す
          root.classList.add('bought');
          this.refreshUpgrades();
        }
      });
      this.panel.appendChild(root);
      this.rows.push({
        def, root, btn,
        lv: root.querySelector('.lv') as HTMLElement,
        eff: root.querySelector('.eff') as HTMLElement,
        mile: root.querySelector('.mile i'),
      });
    }
    this.renderPrestigeSwitches();
    this.refreshUpgrades();
  }

  /** 強化の画面の下: 自動購入（MANUAL OVERRIDE の報酬）と圧縮機能（NARROW BAND の報酬） */
  private renderPrestigeSwitches(): void {
    const p = this.save.prestige;
    const add = (label: string, note: string, get: () => boolean, set: (v: boolean) => void) => {
      const row = document.createElement('div');
      row.className = 'option upg-switch';
      row.innerHTML = `<div>${label}<small>${note}</small></div><button class="switch" aria-label="${label}"></button>`;
      const sw = row.querySelector('button')!;
      const sync = () => sw.classList.toggle('on', get());
      sw.addEventListener('click', () => { set(!get()); sync(); this.h.prestigeChanged(); });
      sync();
      this.panel.appendChild(row);
    };
    if (pmCleared(this.save, 'manual')) {
      add('強化の自動購入', '買える中で一番安い強化から、自動で買います', () => p.autoBuy, (v) => (p.autoBuy = v));
    }
    if (pmCleared(this.save, 'narrow')) {
      add('圧縮', '初期ボール数と増殖数が10分の1になる代わりに、ボール威力 ×30・衝突ごとの威力上昇 ×300（次のステージから）', () => p.compress, (v) => (p.compress = v));
      // SECOND SINGULARITY: 圧縮の段階を選べる
      if (hasAch(this.save, ACH.secondSingularity)) {
        const row = document.createElement('div');
        row.className = 'option upg-switch';
        const btns = Array.from({ length: COMPRESS_MAX_LEVEL }, (_, i) => `<button class="mini-btn${p.compressLevel === i + 1 ? ' on' : ''}" data-clv="${i + 1}">${i + 1}</button>`).join('');
        row.innerHTML = `<div>圧縮の段階<small>1段階ごとに、初期ボール数・増殖数がさらに10分の1、ボール威力 ×30・衝突ごとの威力上昇 ×300</small></div><div class="clv">${btns}</div>`;
        row.querySelectorAll<HTMLButtonElement>('[data-clv]').forEach((b) => b.addEventListener('click', () => {
          p.compressLevel = Number(b.dataset.clv);
          row.querySelectorAll('[data-clv]').forEach((x) => x.classList.toggle('on', x === b));
          this.h.prestigeChanged();
        }));
        this.panel.appendChild(row);
      }
    }
  }

  private refreshUpgrades(): void {
    // ミッションの開始・終了で CHECKSUM の表示を出し入れする
    if (pfx.checksumMod > 0 && !this.checksum && this.tab === 'upgrade') {
      this.checksum = document.createElement('div');
      this.checksum.className = 'checksum';
      this.panel.querySelector('.panel-head')?.after(this.checksum);
    } else if (pfx.checksumMod <= 0 && this.checksum) {
      this.checksum.remove();
      this.checksum = null;
    }
    if (this.checksum) {
      const total = totalLevel(this.save.levels);
      const mod = pfx.checksumMod;
      const ok = total % mod === 0;
      const rest = (mod - (total % mod)) % mod;
      const html = `CHECKSUM 合計レベル <b>${total}</b> ${ok ? `・ ${mod} の倍数（威力そのまま）` : `・ あと ${rest} で ${mod} の倍数（今は威力が ${pfx.checksumExp} 乗）`}`;
      if (this.checksum.innerHTML !== html) this.checksum.innerHTML = html;
      this.checksum.classList.toggle('ok', ok);
    }
    for (const r of this.rows) {
      const level = this.save.levels[r.def.id];
      const maxed = isMaxed(r.def, level);
      const q = quote(r.def, level, this.save.data, this.mode);
      const nextLevel = level + Math.max(1, q.count || (this.mode === 'max' ? 1 : (this.mode as number)));
      setText(r.lv, `Lv.${displayLevel(level)}${maxed ? ' (MAX)' : ''}`);
      const cur = r.def.format(r.def.value(level));
      const eff = maxed
        ? `${r.def.label} <b>${cur}</b>`
        : `${r.def.label} <b>${cur}</b> → <b class="up">${r.def.format(r.def.value(Math.min(nextLevel, r.def.maxLevel ?? Infinity)))}</b>`;
      if (r.eff.innerHTML !== eff) r.eff.innerHTML = eff;
      if (r.mile) r.mile.style.width = `${((displayLevel(level) % 25) / 25) * 100}%`;
      // FIRMWARE LOCK の間は、レベルを上げられない
      const locked = !maxed && isLocked(r.def);
      const label = maxed ? 'MAX' : locked ? 'LOCK' : formatBytes(q.cost);
      const sub = maxed ? '上限' : locked ? 'プレステージミッション' : q.count > 0 ? (q.count > 1 ? `${q.count}回 強化` : '強化する') : 'データ不足';
      const html = `${label}<small>${sub}</small>`;
      if (r.btn.innerHTML !== html) r.btn.innerHTML = html;
      r.btn.disabled = maxed || q.count === 0;
    }
  }

  private renderAchievements(): void {
    const s = this.save;
    const rows = ROWS.map((r) => {
      const list = ACHIEVEMENTS.filter((a) => a.row === r.row);
      const done = list.filter((a) => s.achievements.includes(a.id)).length;
      const cards = list.map((a) => {
        const got = s.achievements.includes(a.id);
        const prog = !got && a.progress ? a.progress(s) : null;
        const progText = prog ? `<div class="ach-prog"><i style="width:${Math.min(100, (prog[0] / prog[1]) * 100)}%"></i></div>` : '';
        return `<div class="ach${got ? ' got' : ''}">
          <div class="ach-name">${a.name}</div>
          <div class="ach-desc">${a.desc}</div>
          ${progText}
          <div class="ach-reward">${got ? '✓ ' : ''}${a.rewardText}</div>
        </div>`;
      }).join('');
      return `<div class="ach-row${rowDone(s, r.row) ? ' complete' : ''}">
        <div class="ach-row-head"><span>ROW ${r.row + 1}</span><b>${done} / ${list.length}</b><em>そろえると: ${r.rewardText}</em></div>
        <div class="ach-grid">${cards}</div>
      </div>`;
    }).join('');
    this.panel.innerHTML = `<div class="panel-head"><h3>実績<span>ACHIEVEMENT</span></h3></div>${rows}`;
  }

  /** 強化・アドオン・実績の効果をすべて掛け合わせた、今の能力値 */
  private renderStats(): void {
    const s = this.save;
    const { addon, achievement, mission, prestige, total } = modsOf(s);
    const missionLevels = clearedLevels(s.missions);
    const st = currentStats(s);
    const px = prestigeMults(s);
    const times = (v: number) => (v !== 1 ? ` ・ プレステージ・シンギュラリティ ×${formatNum(Math.round(v * 100) / 100)}` : '');
    const daemonGain = heldDataHitGain(total, s.data);
    const payloadPct = total.missionLevelPowerPct * missionLevels;
    const up = (id: UpgradeId) => UPGRADE_BY_ID[id].value(s.levels[id]);
    const p = (v: number) => `${Math.round(v * 1000) / 10}%`;
    const sign = (v: number) => (v >= 0 ? `+${p(v)}` : `-${p(-v)}`);
    /** 内訳の文字（0 のものは省く） */
    const parts = (base: string, key: keyof Mods, extra = 0) => {
      const list = [base];
      if (addon[key]) list.push(`アドオン ${sign(addon[key])}`);
      if (achievement[key]) list.push(`実績 ${sign(achievement[key])}`);
      if (mission[key]) list.push(`ミッション ${sign(mission[key])}`);
      if (prestige[key]) list.push(`プレステージ ${sign(prestige[key])}`);
      if (extra) list.push(`深度ボーナス ${sign(extra)}`);
      return list.join(' ・ ');
    };
    const rows: [string, string, string][] = [
      ['ボール威力', formatNum(applyPowerExp(applyPowerExp(new Decimal(st.power * st.powerMult).mul(st.finalPowerMult), st.powerExp), st.damageExp)), parts(`強化 ${formatNum(up('power'))}`, 'powerPct', total.perDepthPowerPct * s.maxDepth) + (payloadPct ? ` ・ クリアしたミッション ${missionLevels} レベル分 +${p(payloadPct)}` : '') + times(px.power) + (st.powerExp !== 1 ? ` ・ 最後に ${Math.round(st.powerExp * 1000) / 1000} 乗` : '') + (st.damageExp !== 1 ? ` ・ ENTROPY: クリティカルなどをかけたあとのダメージを ${st.damageExp} 乗` : '')],
      ['衝突ごとの威力上昇', `+${formatNum(st.hitGain)}`, parts(`強化 +${formatNum(up('hitGain'))}${daemonGain.gt(0) ? ` ・ 所持データ +${formatNum(daemonGain)}` : ''}`, 'hitGainPct') + (total.hitGainFlat ? ` ・ 代償 ${formatNum(total.hitGainFlat)}` : '') + (total.hitGainCutPct ? ` ・ 代償 -${p(total.hitGainCutPct)}（最後にかける）` : '') + times(px.hitGain)],
      ['開始時のボール', `${st.startBalls} 個`, parts(`強化 ${up('startBalls')} 個`, 'startBallsPct') + times(px.startBalls * px.balls) + (px.startBallsAdd ? ` ・ QUARANTINE +${px.startBallsAdd} 個` : '') + (px.compress ? ` ・ 圧縮 ×${Math.pow(0.1, px.compress).toPrecision(1)}` : '')],
      ['増殖数', `+${st.split} 個${st.replicatorPct ? ` ＋ ボール数の ${p(st.replicatorPct)}` : ''}`, `強化 +${up('split')} 個${addon.splitAdd ? ` ・ アドオン +${Math.round(addon.splitAdd)} 個` : ''}${mission.splitAdd ? ` ・ ミッション +${mission.splitAdd} 個` : ''}${addon.replicatorPct ? ` ・ アドオン ${p(addon.replicatorPct)}` : ''}`],
      ['ボール速度', `×${st.speed.toFixed(2)}`, parts(`強化 ×${up('speed').toFixed(2)}`, 'speedPct')],
      ['逆探知されるまで', `${(BASE_TRACE_SECONDS / st.traceMult).toFixed(1)} 秒`, `強化 ${UPGRADE_BY_ID.trace.format(up('trace'))}${addon.traceRedPct ? ` ・ アドオン -${p(addon.traceRedPct)}` : ''}${total.tracePenaltyPct ? ` ・ 代償 +${p(total.tracePenaltyPct)}` : ''}`],
      ['獲得データ量', `×${st.dataMult > 0 && st.dataMult < 0.01 ? st.dataMult.toPrecision(2) : st.dataMult.toFixed(2)}`, parts(`強化 ×${up('dataGain').toFixed(2)}`, 'dataPct') + (total.noData ? ' ・ 代償でデータが手に入らない' : '') + times(px.data) + (pfx.dataMult !== 1 ? ` ・ DATA LEAK ×${pfx.dataMult}` : '')],
      ['クリアボーナス', `×${st.clearMult.toFixed(2)}`, parts('基本 ×1.00', 'clearPct')],
      ['アドオンのドロップ率', p(st.dropRate), `基本 ${p(BASE_DROP_RATE)}${total.dropPt ? ` ・ 上乗せ +${p(total.dropPt).replace('%', 'pt')}` : ''}`],
      ['データで買う強化の値段', `×${formatNum(pfx.costMult)}`, pfx.costMult !== 1 ? '先行投資 ×0.1' : '基本'],
    ];
    const plus = (v: number) => `+${p(v)}`;
    const cond: [string, number, (v: number) => string][] = [
      ['ボス戦でのボール威力', total.bossPowerPct, plus],
      ['ゲージ30%未満の間のボール威力', total.lowTracePowerPct, plus],
      ['ゲージ75%超の間のボール威力', total.highTracePowerPct, plus],
      ['最初の3枚の層へのダメージ', total.topLayersPct, plus],
      [`クリティカル率（ダメージ${st.critMult}倍）`, total.critChance, plus],
      ['耐久値が半分未満の層へのクリティカル率', total.halfHpCrit, plus],
      ['クリティカルごとのボール威力（衝突の回数分）', total.critChainHits, (v) => `+${Math.round(v * 100) / 100} 回分`],
      ['クリティカルごとのデータ（層1枚分に対して）', total.critDataPct, p],
      ['ダブルクリティカル率', total.doubleCrit, plus],
      ['耐久値が半分未満の層へのダブルクリティカル率', total.halfHpDoubleCrit, plus],
      ['ゲージが戻ったあとのボール威力', total.revivePowerPct, plus],
      ['ステージクリアの演出の長さ', total.clearFxCut, (v) => `×${Math.round((1 - Math.min(0.9, v)) * 100) / 100}`],
      ['衝突ごとのキー（プレステージでもらえる数に対して）', total.hitKeyPct, (v) => `${Number((v * 100).toPrecision(2))}%`],
      ['過剰複製の倍率', total.overflowPct, plus],
      ['上限の間の衝突ごとの威力上昇', total.capHitGainPct, plus],
      ['上限の間のボール威力', total.capPowerPct, plus],
      ['上限でクリアしたときのクリアボーナス', total.capClearPct, (v) => `×${Math.round((1 + v) * 100) / 100}`],
      ['同じ層にいる1秒ごとのボール威力', total.timePowerPct, plus],
      ['ドロップしたアドオンのレア度が上がる確率', total.dropUpgrade, p],
      ['ステージ開始時のボール威力（衝突の回数分）', total.startSharedHits, (v) => `${v} 回分`],
      ['ステージクリアごとのフラグメント', total.clearFragments, (v) => `+${Math.round(v * 100) / 100}`],
      ['ボスのクリアボーナス', total.bossClearPct, plus],
      ['ゲージ残り1%ごとのクリアボーナス', total.ransomPct, plus],
      ['ゲージ50%未満の間のデータ', total.earlyDataPct, plus],
      ['層を壊したときのゲージ回復', total.breakHeal, p],
      ['衝突ごとのデータ（層1枚分に対して）', total.hitDataPct, p],
      ['失敗したときのデータ', total.failDataPct, plus],
      ['ステージ開始から10秒間のボール威力', total.startPowerPct, plus],
      ['ゲージが満タンになったとき1回だけ戻す先', Math.min(1, total.reviveDrop), (v) => p(1 - v)],
      ['クリア済みの深度のクリアボーナス', total.shallowClearPct, (v) => `×${Math.round((1 + v) * 100) / 100}`],
      ['最後の3枚の層へのダメージ', total.bottomLayersPct, plus],
      ['衝突するたびのデータ（倍率なし）', total.noData ? 0 : total.hitDataFlat, (v) => `+${formatBytes(v)}`],
      ['余ったダメージを次の層に持ち越す', total.overkill, () => 'あり'],
      ['過剰複製のボールにも衝突ごとの威力上昇がかかる', total.overflowHitGain, () => 'あり'],
      ['合成したときの数値のぶれの下限', perks.mergeRollMin !== BASE_PERKS.mergeRollMin ? perks.mergeRollMin : 0, p],
      ['分解で手に入るフラグメント', perks.fragMult !== 1 ? perks.fragMult : 0, (v) => `×${v}`],
      ['落ちるアドオンのレア度が上がりやすい', perks.betterRarity ? 1 : 0, () => 'あり'],
      ['アドオンの追加効果', perks.extraMult - 1, plus],
      ['+ のアドオンを分解したときのフラグメント', perks.plusFragMult !== 1 ? perks.plusFragMult : 0, (v) => `×${v}`],
    ];
    const condRows = cond.filter((c) => c[1] !== 0);
    this.panel.innerHTML = `<div class="panel-head"><h3>統計<span>STATS</span></h3></div>
      <div class="addon-label">今の能力値（強化・アドオン・実績をすべて反映）</div>
      <div class="stat-table">${rows.map(([n, v, d]) => `<div class="st-row"><span>${n}</span><b>${v}</b><small>${d}</small></div>`).join('')}</div>
      ${condRows.length ? `<div class="addon-label">条件付き・特殊な効果</div>
      <div class="stat-table">${condRows.map(([n, v, f]) => `<div class="st-row"><span>${n}</span><b>${f(v)}</b></div>`).join('')}</div>` : ''}
      <div class="addon-label">今までの記録</div>
      <div class="stats-list">
        <span>最も深く到達した深度（この周回）</span><span>${s.maxDepth}F</span>
        <span>最も深く到達した深度（すべての周回）</span><span>${Math.max(s.maxDepth, s.prestige.bestDepth)}F</span>
        <span>プレステージした回数（この周回）</span><span>${s.prestige.count}回</span>
        <span>シンギュラリティした回数</span><span>${s.sing.count}回</span>
        <span>1回のプレステージでもらった最大のキー</span><span>${formatNum(s.stats.bestKeyGain)}</span>
        <span>累計で手に入れたキー</span><span>${formatNum(s.prestige.keysTotal)}</span>
        <span>累計獲得データ</span><span>${formatBytes(s.stats.totalData)}</span>
        <span>破壊したファイアウォール</span><span>${formatNum(s.stats.layersBroken)}</span>
        <span>ステージクリア回数</span><span>${formatNum(s.stats.clears)}</span>
        <span>入手したアドオン</span><span>${formatNum(s.stats.addonDrops)}</span>
        <span>合成した回数</span><span>${formatNum(s.stats.merges)}</span>
        <span>クリティカルの回数</span><span>${formatNum(s.stats.crits)}</span>
        <span>ダブルクリティカルの回数</span><span>${formatNum(s.stats.doubleCrits)}</span>
        <span>1ステージの過剰複製の最大</span><span>${formatNum(s.stats.maxOverflow)}</span>
      </div>`;
  }

  private renderOptions(): void {
    const s = this.save.settings;
    this.panel.innerHTML = '<div class="panel-head"><h3>オプション<span>OPTION</span></h3></div>';
    const toggle = (label: string, note: string, get: () => boolean, set: (v: boolean) => void) => {
      const row = document.createElement('div');
      row.className = 'option';
      row.innerHTML = `<div>${label}<small>${note}</small></div><button class="switch" aria-label="${label}"></button>`;
      const sw = row.querySelector('button')!;
      const sync = () => sw.classList.toggle('on', get());
      sw.addEventListener('click', () => { set(!get()); sync(); this.h.settingsChanged(); });
      sync();
      this.panel.appendChild(row);
    };
    toggle('自動で次のステージへ', 'オフにすると同じ深度をくり返して稼げます', () => s.autoAdvance, (v) => (s.autoAdvance = v));
    toggle('画面の揺れ', '破壊やクリアのときに画面を揺らします', () => s.shake, (v) => (s.shake = v));
    toggle('画面の光', '破壊やクリアのときに画面を光らせます', () => s.flash, (v) => (s.flash = v));
    toggle('実績以外の通知', 'アドオンの入手・合成・ミッションクリアなどの通知を出します（実績の通知はいつも出ます）', () => s.otherToasts, (v) => (s.otherToasts = v));
    if (hasAch(this.save, ACH.backlog)) {
      toggle('BACKLOG の自動クリア', '10分ごとに、一番上の未クリアの通常ミッションをクリアした状態にします（オフの間はタイマーも止まります）', () => s.backlogAuto, (v) => (s.backlogAuto = v));
    }

    const vol = document.createElement('div');
    vol.className = 'option';
    vol.innerHTML = `<div>音量<small>効果音の大きさ</small></div><input type="range" min="0" max="100" value="${Math.round(s.volume * 100)}">`;
    vol.querySelector('input')!.addEventListener('input', (e) => {
      s.volume = Number((e.target as HTMLInputElement).value) / 100;
      this.h.settingsChanged();
    });
    this.panel.appendChild(vol);

    // 確認メッセージ（それぞれの機能が解放されたら出す）
    const sv = this.save;
    const warns: [boolean, string, string, keyof typeof s][] = [
      [sv.addons.unlocked, 'LEGENDARY 以上のアドオンの分解', '分解する前に確認を出します', 'warnDismantle'],
      [updateSlotCount(sv) > 0, 'アップデート中のアドオンの取り出し', '途中で取り出す前に確認を出します（当てたパッチはリセットされます）', 'warnTakeUpdate'],
      [sv.prestigeUnlocked, 'プレステージ・プレステージミッションの開始', 'リセットされるものの確認を出します', 'warnPrestige'],
      [singUnlocked(sv), 'シンギュラリティ・シンギュラリティミッションの開始', 'リセットされるものの確認を出します', 'warnSingularity'],
      [singUnlocked(sv), 'プロンプト・オートマトンのリセット', 'リセットする前に確認を出します', 'warnReset'],
    ];
    const shown = warns.filter((w) => w[0]);
    if (shown.length) {
      const head = document.createElement('div');
      head.className = 'addon-label';
      head.textContent = '確認メッセージ';
      this.panel.appendChild(head);
      for (const [, label, note, key] of shown) {
        toggle(label, note, () => s[key] as boolean, (v) => ((s[key] as boolean) = v));
      }
    }

    const reset = document.createElement('div');
    reset.className = 'option';
    reset.innerHTML = '<div>セーブデータを消す<small>深度・データ・強化がすべて最初に戻ります</small></div><button class="danger-btn">消去</button>';
    reset.querySelector('button')!.addEventListener('click', () => {
      if (confirm('セーブデータを消して最初からやり直しますか？この操作は元に戻せません。')) this.h.resetSave();
    });
    this.panel.appendChild(reset);
  }
}

function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}
