/**
 * 画面の文字やメニュー（HTML 部分）。
 */
import { ACHIEVEMENTS, DLC_FIRST_ROW, ROWS, rowDone } from './achievements';
import { BASE_DROP_RATE, BASE_PERKS, perks } from './addons';
import { BASE_TRACE_SECONDS, COMPRESS_HIT_GAIN_COSMIC, COMPRESS_POWER } from './config';
import { Decimal } from './big';
import { formatBytes, formatNum } from './format';
import { getLang, LANGS, tr, type Lang } from './i18n';
import { cssColor } from './zone';
import { isThemeAvailable, THEMES, type ThemeId } from './themes';
import { currentStats, modsOf } from './inventory';
import { pfx } from './pfx';
import { autoBuyUnlocked, COMPRESS_MAX_LEVEL, PMISSION_BY_ID, pmCleared, prestigeMults } from './prestige';
import type { Mods } from './mods';
import type { SaveData } from './save';
import { showToast } from './toast';
import type { StageSim } from './sim';
import { AddonPanel } from './ui-addons';
import { renderCodex } from './ui-codex';
import { PrestigePanel, type PrestigeHandlers } from './ui-prestige';
import { SingularityPanel, type SingularityHandlers } from './ui-singularity';
import { ApocalypsePanel, formatGravity, planetName, type ApocalypseHandlers } from './ui-apocalypse';
import { COSMIC_ENABLED } from './features';
import { cosmic } from './cosmic';
import { ACH, hasAch, SMISSION_BY_ID, singUnlocked, updateSlotCount } from './singularity';
import { MissionPanel, type MissionHandlers } from './ui-missions';
import { clearedLevels, MISSION_BY_ID } from './missions';
import {
  displayLevel, isLocked, totalLevel, isMaxed, quote, UPGRADE_BY_ID, UPGRADES, type BuyMode, type UpgradeDef, type UpgradeId,
  applyPowerExp, heldDataHitGain, compressOffEarth,
} from './upgrades';

export interface UiHandlers extends MissionHandlers, PrestigeHandlers, SingularityHandlers, ApocalypseHandlers {
  buy(id: UpgradeId, mode: BuyMode): boolean;
  changeDepth(delta: number): void;
  settingsChanged(): void;
  addonsChanged(): void;
  resetSave(): void;
  /** セーブの書き出し（文字列を返す） */
  exportSave(): string;
  /** セーブの読み込み。成功したらページを読み込み直す。失敗したら理由の文を返す */
  importSave(text: string): string | null;
  /** 言語を切り替える（保存してページを読み込み直す） */
  changeLanguage(lang: Lang): void;
  /** テーマを切り替える（すぐに反映し、試し聞きを鳴らす） */
  changeTheme(id: ThemeId): void;
}

type TabId = 'upgrade' | 'addon' | 'codex' | 'mission' | 'prestige' | 'singularity' | 'apocalypse' | 'achievement' | 'stats' | 'option';

/** 統計などの区切り */
const SEP = tr(' ・ ');

/** 実績の row 行目（1 始まり）をそろえると解放 */
export const rowLock = (row: number) => tr('実績の{0}行目をそろえると解放', row);

/** タブの一覧。lock が文字列を返すあいだは鍵付き（その文字列が解放条件） */
const TABS: { id: TabId; name: string; lock?: (s: SaveData) => string | null }[] = [
  { id: 'upgrade', name: tr('強化') },
  { id: 'addon', name: tr('アドオン'), lock: (s) => (s.addons.unlocked ? null : rowLock(1)) },
  // 図鑑のタブは最初から使える（アドオンが解放されるまでは辞典だけ）
  { id: 'codex', name: tr('図鑑') },
  {
    id: 'mission', name: tr('ミッション'),
    lock: (s) => (s.missionsUnlocked ? null : rowLock(2)),
  },
  { id: 'prestige', name: tr('プレステージ'), lock: (s) => (s.prestigeUnlocked ? null : rowLock(8)) },
  { id: 'singularity', name: tr('シンギュラリティ'), lock: (s) => (singUnlocked(s) ? null : rowLock(11)) },
  // 大型DLC「COSMIC BREACH」: アポカリプスのあとに解放。DLC が無効のときはタブごと出さない
  ...(COSMIC_ENABLED ? [{ id: 'apocalypse' as const, name: tr('アポカリプス'), lock: (s: SaveData) => (s.sing.apocalypse ? null : rowLock(16)) }] : []),
  { id: 'achievement', name: tr('実績') },
  { id: 'stats', name: tr('統計') },
  { id: 'option', name: tr('オプション') },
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
  /** 今開いているタブ */
  get currentTab(): TabId {
    return this.tab;
  }
  private mode: BuyMode = 1;
  private rows: UpgradeRow[] = [];
  /** CHECKSUM の間だけ出す、強化の合計レベルの表示 */
  private checksum: HTMLElement | null = null;
  private readonly panel = $('panel');
  private addonPanel: AddonPanel;
  private missionPanel: MissionPanel;
  private prestigePanel: PrestigePanel;
  private singPanel: SingularityPanel;
  private apoPanel: ApocalypsePanel | null = null;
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
    if (COSMIC_ENABLED) this.apoPanel = new ApocalypsePanel(save, this.panel, h);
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
      this.el.mission.title = tr('ミッション挑戦中: {0} レベル{1}', MISSION_BY_ID[m.id].name, m.diff);
    }
    // プレステージミッションとシンギュラリティミッションは同時に受けられないので、同じ場所に出す
    const pm = s.prestige.mission ? PMISSION_BY_ID[s.prestige.mission] : null;
    const sm = s.sing.mission ? SMISSION_BY_ID[s.sing.mission] : null;
    this.el.pm.hidden = !pm && !sm;
    if (pm) {
      setText(this.el.pm, pm.name);
      this.el.pm.title = tr('プレステージミッション挑戦中: {0}', pm.debuff);
    } else if (sm) {
      setText(this.el.pm, sm.name);
      this.el.pm.title = tr('シンギュラリティミッション挑戦中: {0}', sm.debuff);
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
      this.el.loop.title = looping ? tr('くり返し中（クリアしても次へ進まない）') : tr('クリアしたら次の深度へ進む');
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
    if (this.tab === 'apocalypse') this.apoPanel?.refresh();
    // 実績の進み具合や統計は1秒ごとに描き直す
    if (++this.slowTimer >= 5) {
      this.slowTimer = 0;
      if (this.tab === 'achievement' || this.tab === 'stats') this.renderPanel(true);
    }
  }

  /** 解放状況などが変わったとき、タブと中身をすべて描き直す */
  refreshAll(): void {
    this.renderTabs();
    // アドオンをドラッグしている最中と、セーブの文字列を扱っている最中は、中身を描き直さない
    if (this.tab !== 'upgrade' && !document.querySelector('.ghost') && !this.saveIoBusy()) this.renderPanel(true);
  }

  /**
   * オプションのセーブの書き出し・読み込みの欄を使っている最中か（カーソルがある、書き出した文字列を表示中、貼り付けた文字列がある）。
   * 通知といっしょに描き直すと、欄が作り直されて選択やカーソルが外れ、コピーや貼り付けがしにくくなるため
   */
  private saveIoBusy(): boolean {
    if (this.tab !== 'option') return false;
    const areas = this.panel.querySelectorAll<HTMLTextAreaElement>('textarea.save-code');
    return [...areas].some((a) => a === document.activeElement || (!a.hidden && a.value !== ''));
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
      case 'apocalypse': return this.apoPanel?.render();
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
    head.innerHTML = `<h3>${tr('強化')}<span>UPGRADE</span></h3>`;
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
          ${def.milestones ? `<div class="mile" title="${tr('次の節目（効果{0}倍）まで', def.milestoneMult ?? 2)}"><i></i></div>` : ''}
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
    if (autoBuyUnlocked(this.save)) {
      add(tr('強化の自動購入'), tr('買える中で一番安い強化から、自動で買います'), () => p.autoBuy, (v) => (p.autoBuy = v));
    }
    if (pmCleared(this.save, 'narrow')) {
      // 大型DLC: 地球の外では、増殖数が1を下回ると0になり、衝突ごとの威力上昇は ×10
      const off = COSMIC_ENABLED && compressOffEarth();
      add(tr('圧縮'), off
        ? tr('初期ボール数と増殖数が10分の1になる代わりに、ボール威力 ×{0}・衝突ごとの威力上昇 ×{1}（次のステージから）。増殖数は1を下回ると0になる', COMPRESS_POWER, COMPRESS_HIT_GAIN_COSMIC)
        : tr('初期ボール数と増殖数が10分の1になる代わりに、ボール威力 ×30・衝突ごとの威力上昇 ×300（次のステージから）'), () => p.compress, (v) => (p.compress = v));
      // SECOND SINGULARITY: 圧縮の段階を選べる
      if (hasAch(this.save, ACH.secondSingularity)) {
        const row = document.createElement('div');
        row.className = 'option upg-switch';
        const btns = Array.from({ length: COMPRESS_MAX_LEVEL }, (_, i) => `<button class="mini-btn${p.compressLevel === i + 1 ? ' on' : ''}" data-clv="${i + 1}">${i + 1}</button>`).join('');
        const lvText = COSMIC_ENABLED && compressOffEarth()
          ? tr('1段階ごとに、初期ボール数・増殖数がさらに10分の1、ボール威力 ×{0}・衝突ごとの威力上昇 ×{1}', COMPRESS_POWER, COMPRESS_HIT_GAIN_COSMIC)
          : tr('1段階ごとに、初期ボール数・増殖数がさらに10分の1、ボール威力 ×30・衝突ごとの威力上昇 ×300');
        row.innerHTML = `<div>${tr('圧縮の段階')}<small>${lvText}</small></div><div class="clv">${btns}</div>`;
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
      const html = `CHECKSUM ${tr('合計レベル')} <b>${total}</b>${SEP}${ok ? tr('{0} の倍数（威力そのまま）', mod) : tr('あと {0} で {1} の倍数（今は威力が {2} 乗）', rest, mod, pfx.checksumExp)}`;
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
      const sub = maxed ? tr('上限') : locked ? tr('プレステージミッション') : q.count > 0 ? (q.count > 1 ? tr('{0}回 強化', q.count) : tr('強化する')) : tr('データ不足');
      const html = `${label}<small>${sub}</small>`;
      if (r.btn.innerHTML !== html) r.btn.innerHTML = html;
      r.btn.disabled = maxed || q.count === 0;
    }
  }

  private renderAchievements(): void {
    const s = this.save;
    // 17行目から（大型DLC）は、アポカリプスのあとにだけ出す
    const rows = ROWS.filter((r) => r.row < DLC_FIRST_ROW || s.sing.apocalypse).map((r) => {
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
        <div class="ach-row-head"><span>ROW ${r.row + 1}</span><b>${done} / ${list.length}</b><em>${tr('そろえると: {0}', r.rewardText)}</em></div>
        <div class="ach-grid">${cards}</div>
      </div>`;
    }).join('');
    this.panel.innerHTML = `<div class="panel-head"><h3>${tr('実績')}<span>ACHIEVEMENT</span></h3></div>${rows}`;
  }

  /** 強化・アドオン・実績の効果をすべて掛け合わせた、今の能力値 */
  private renderStats(): void {
    const s = this.save;
    const { addon, achievement, mission, prestige, total } = modsOf(s);
    const missionLevels = clearedLevels(s.missions);
    const st = currentStats(s);
    const px = prestigeMults(s);
    const times = (v: number) => (v !== 1 ? `${SEP}${tr('プレステージ・シンギュラリティ')} ×${formatNum(Math.round(v * 100) / 100)}` : '');
    const daemonGain = heldDataHitGain(total, s.data);
    const payloadPct = total.missionLevelPowerPct * missionLevels;
    const up = (id: UpgradeId) => UPGRADE_BY_ID[id].value(s.levels[id]);
    const p = (v: number) => `${Math.round(v * 1000) / 10}%`;
    const sign = (v: number) => (v >= 0 ? `+${p(v)}` : `-${p(-v)}`);
    const pcs = (n: number | string) => tr('{0} 個', n);
    const upg = tr('強化');
    const fromAddon = tr('アドオン');
    const fromMission = tr('ミッション');
    const penalty = tr('代償');
    const base = tr('基本');
    /** 内訳の文字（0 のものは省く） */
    const parts = (head: string, key: keyof Mods, extra = 0) => {
      const list = [head];
      if (addon[key]) list.push(`${fromAddon} ${sign(addon[key])}`);
      if (achievement[key]) list.push(`${tr('実績')} ${sign(achievement[key])}`);
      if (mission[key]) list.push(`${fromMission} ${sign(mission[key])}`);
      if (prestige[key]) list.push(`${tr('プレステージ')} ${sign(prestige[key])}`);
      if (extra) list.push(`${tr('深度ボーナス')} ${sign(extra)}`);
      return list.join(SEP);
    };
    const rows: [string, string, string][] = [
      [tr('ボール威力'), formatNum(applyPowerExp(applyPowerExp(new Decimal(st.power * st.powerMult).mul(st.finalPowerMult), st.powerExp), st.damageExp)), parts(`${upg} ${formatNum(up('power'))}`, 'powerPct', total.perDepthPowerPct * s.maxDepth) + (payloadPct ? `${SEP}${tr('クリアしたミッション {0} レベル分 +{1}', missionLevels, p(payloadPct))}` : '') + times(px.power) + (st.powerExp !== 1 ? `${SEP}${tr('最後に {0} 乗', Math.round(st.powerExp * 1000) / 1000)}` : '') + (COSMIC_ENABLED && cosmic.gravity !== 1 ? `${SEP}${tr('重力 {0} で指数 ÷{1}', formatGravity(cosmic.gravity), cosmic.gravity)}` : '') + (st.damageExp !== 1 ? `${SEP}${tr('ENTROPY: クリティカルなどをかけたあとのダメージを {0} 乗', st.damageExp)}` : '')],
      [tr('衝突ごとの威力上昇'), `+${formatNum(st.hitGain)}`, parts(`${upg} +${formatNum(up('hitGain'))}${daemonGain.gt(0) ? `${SEP}${tr('所持データ')} +${formatNum(daemonGain)}` : ''}`, 'hitGainPct') + (total.hitGainFlat ? `${SEP}${penalty} ${formatNum(total.hitGainFlat)}` : '') + (total.hitGainCutPct ? `${SEP}${tr('代償 -{0}（最後にかける）', p(total.hitGainCutPct))}` : '') + times(px.hitGain)],
      [tr('開始時のボール'), pcs(st.startBalls), parts(`${upg} ${pcs(up('startBalls'))}`, 'startBallsPct') + times(px.startBalls * px.balls) + (px.startBallsAdd ? `${SEP}QUARANTINE +${pcs(px.startBallsAdd)}` : '') + (px.compress ? `${SEP}${tr('圧縮')} ×${Math.pow(0.1, px.compress).toPrecision(1)}` : '')],
      [tr('増殖数'), `+${pcs(st.split)}${st.replicatorPct ? ` ＋ ${tr('ボール数の {0}', p(st.replicatorPct))}` : ''}`, `${upg} +${pcs(up('split'))}${addon.splitAdd ? `${SEP}${fromAddon} +${pcs(Math.round(addon.splitAdd))}` : ''}${mission.splitAdd ? `${SEP}${fromMission} +${pcs(mission.splitAdd)}` : ''}${addon.replicatorPct ? `${SEP}${fromAddon} ${p(addon.replicatorPct)}` : ''}`],
      [tr('ボール速度'), `×${st.speed.toFixed(2)}`, parts(`${upg} ×${up('speed').toFixed(2)}`, 'speedPct')],
      [tr('逆探知されるまで'), tr('{0} 秒', (BASE_TRACE_SECONDS / st.traceMult).toFixed(1)), `${upg} ${UPGRADE_BY_ID.trace.format(up('trace'))}${addon.traceRedPct ? `${SEP}${fromAddon} -${p(addon.traceRedPct)}` : ''}${total.tracePenaltyPct ? `${SEP}${penalty} +${p(total.tracePenaltyPct)}` : ''}`],
      [tr('獲得データ量'), `×${st.dataMult > 0 && st.dataMult < 0.01 ? st.dataMult.toPrecision(2) : st.dataMult.toFixed(2)}`, parts(`${upg} ×${up('dataGain').toFixed(2)}`, 'dataPct') + (total.noData ? `${SEP}${tr('代償でデータが手に入らない')}` : '') + (total.dataCut ? `${SEP}${tr('代償 -{0}', p(Math.min(0.99, total.dataCut)))}` : '') + times(px.data) + (pfx.dataMult !== 1 ? `${SEP}DATA LEAK ×${pfx.dataMult}` : '') + (COSMIC_ENABLED && st.dataExp !== 1 ? `${SEP}${tr('重力 {0} で、手に入るデータを {1} 乗', formatGravity(cosmic.gravity), Math.round(st.dataExp * 1000) / 1000)}` : '')],
      [tr('クリアボーナス'), `×${st.clearMult.toFixed(2)}`, parts(`${base} ×1.00`, 'clearPct')],
      [tr('アドオンのドロップ率'), p(st.dropRate), `${base} ${p(BASE_DROP_RATE)}${total.dropPt ? `${SEP}${tr('上乗せ')} +${p(total.dropPt).replace('%', 'pt')}` : ''}`],
      [tr('データで買う強化の値段'), `×${formatNum(pfx.costMult)}`, pfx.costMult !== 1 ? `${tr('先行投資')} ×0.1` : base],
    ];
    const plus = (v: number) => `+${p(v)}`;
    const yes = () => tr('あり');
    const cond: [string, number, (v: number) => string][] = [
      [tr('ボス戦でのボール威力'), total.bossPowerPct, plus],
      [tr('ボス戦と通常ミッションでのボール威力'), total.bossMissionPowerPct, plus],
      [tr('ゲージ30%未満の間のボール威力'), total.lowTracePowerPct, plus],
      [tr('ゲージ75%超の間のボール威力'), total.highTracePowerPct, plus],
      [tr('最初の3枚の層へのダメージ'), total.topLayersPct, plus],
      [tr('クリティカル率（ダメージ{0}倍）', st.critMult), total.critChance, plus],
      [tr('耐久値が半分未満の層へのクリティカル率'), total.halfHpCrit, plus],
      [tr('耐久値が半分未満の層へのクリティカルのダメージ倍率'), total.halfHpCritMultAdd, (v) => tr('+{0}倍（{1}倍）', Math.round(v * 100) / 100, Math.round(st.halfHpCritMult * 100) / 100)],
      [tr('クリティカルごとのボール威力（衝突の回数分）'), total.critChainHits, (v) => tr('+{0} 回分', Math.round(v * 100) / 100)],
      [tr('クリティカルごとのデータ（層1枚分に対して）'), total.critDataPct, p],
      [tr('ダブルクリティカル率'), total.doubleCrit, plus],
      [tr('耐久値が半分未満の層へのダブルクリティカル率'), total.halfHpDoubleCrit, plus],
      [tr('ゲージが戻ったあとのボール威力'), total.revivePowerPct, plus],
      [tr('ステージクリアの演出の長さ'), total.clearFxCut, (v) => `×${Math.round((1 - Math.min(0.9, v)) * 100) / 100}`],
      [tr('衝突ごとのキー（プレステージでもらえる数に対して）'), total.hitKeyPct, (v) => `${Number((v * 100).toPrecision(2))}%`],
      [tr('過剰複製の倍率'), total.overflowPct, plus],
      [tr('上限を超えた初期ボールを過剰複製にする割合'), total.startOverflowPct, p],
      [tr('上限の間の衝突ごとの威力上昇'), total.capHitGainPct, plus],
      [tr('上限の間のボール威力'), total.capPowerPct, plus],
      [tr('上限でクリアしたときのクリアボーナス'), total.capClearPct, (v) => `×${Math.round((1 + v) * 100) / 100}`],
      [tr('同じ層にいる1秒ごとのボール威力'), total.timePowerPct, plus],
      [tr('ドロップしたアドオンのレア度が上がる確率'), total.dropUpgrade, p],
      [tr('ステージ開始時のボール威力（衝突の回数分）'), total.startSharedHits, (v) => tr('{0} 回分', v)],
      [tr('ステージクリアごとのフラグメント'), total.clearFragments, (v) => `+${Math.round(v * 100) / 100}`],
      [tr('ボスのクリアボーナス'), total.bossClearPct, plus],
      [tr('ゲージ残り1%ごとのクリアボーナス'), total.ransomPct, plus],
      [tr('ゲージ50%未満の間のデータ'), total.earlyDataPct, plus],
      [tr('層を壊したときのゲージ回復'), total.breakHeal, p],
      [tr('衝突ごとのデータ（層1枚分に対して）'), total.hitDataPct, p],
      [tr('失敗したときのデータ'), total.failDataPct, plus],
      [tr('ステージ開始から10秒間のボール威力'), total.startPowerPct, plus],
      [tr('ゲージが満タンになったとき1回だけ戻す先'), Math.min(1, total.reviveDrop), (v) => p(1 - v)],
      [tr('クリア済みの深度のクリアボーナス'), total.shallowClearPct, (v) => `×${Math.round((1 + v) * 100) / 100}`],
      [tr('最後の3枚の層へのダメージ'), total.bottomLayersPct, plus],
      [tr('衝突するたびのデータ（倍率なし）'), total.noData ? 0 : total.hitDataFlat, (v) => `+${formatBytes(v)}`],
      [tr('余ったダメージを次の層に持ち越す'), total.overkill, yes],
      [tr('過剰複製のボールにも衝突ごとの威力上昇がかかる'), total.overflowHitGain, yes],
      [tr('合成したときの数値のぶれの下限'), perks.mergeRollMin !== BASE_PERKS.mergeRollMin ? perks.mergeRollMin : 0, p],
      [tr('分解で手に入るフラグメント'), perks.fragMult !== 1 ? perks.fragMult : 0, (v) => `×${v}`],
      [tr('落ちるアドオンのレア度が上がりやすい'), perks.betterRarity ? 1 : 0, yes],
      [tr('アドオンの追加効果'), perks.extraMult - 1, plus],
      [tr('+ のアドオンを分解したときのフラグメント'), perks.plusFragMult !== 1 ? perks.plusFragMult : 0, (v) => `×${v}`],
    ];
    const condRows = cond.filter((c) => c[1] !== 0);
    const times2 = (n: number) => tr('{0}回', n);
    this.panel.innerHTML = `<div class="panel-head"><h3>${tr('統計')}<span>STATS</span></h3></div>
      <div class="addon-label">${tr('今の能力値（強化・アドオン・実績をすべて反映）')}</div>
      <div class="stat-table">${rows.map(([n, v, d]) => `<div class="st-row"><span>${n}</span><b>${v}</b><small>${d}</small></div>`).join('')}</div>
      ${condRows.length ? `<div class="addon-label">${tr('条件付き・特殊な効果')}</div>
      <div class="stat-table">${condRows.map(([n, v, f]) => `<div class="st-row"><span>${n}</span><b>${f(v)}</b></div>`).join('')}</div>` : ''}
      <div class="addon-label">${tr('今までの記録')}</div>
      <div class="stats-list">
        ${COSMIC_ENABLED && s.sing.apocalypse ? `<span>${tr('今いる惑星')}</span><span>${planetName(s.cosmic.planet)}</span>
        <span>${tr('重力')}</span><span>${formatGravity(cosmic.gravity)}</span>` : ''}
        <span>${tr('最も深く到達した深度（この周回）')}</span><span>${s.maxDepth}F</span>
        <span>${tr('最も深く到達した深度（すべての周回）')}</span><span>${Math.max(s.maxDepth, s.prestige.bestDepth)}F</span>
        <span>${tr('プレステージした回数（この周回）')}</span><span>${times2(s.prestige.count)}</span>
        <span>${tr('シンギュラリティした回数')}</span><span>${times2(s.sing.count)}</span>
        <span>${tr('1回のプレステージでもらった最大のキー')}</span><span>${formatNum(s.stats.bestKeyGain)}</span>
        <span>${tr('累計で手に入れたキー')}</span><span>${formatNum(s.prestige.keysTotal)}</span>
        <span>${tr('累計獲得データ')}</span><span>${formatBytes(s.stats.totalData)}</span>
        <span>${tr('破壊したファイアウォール')}</span><span>${formatNum(s.stats.layersBroken)}</span>
        <span>${tr('ステージクリア回数')}</span><span>${formatNum(s.stats.clears)}</span>
        <span>${tr('入手したアドオン')}</span><span>${formatNum(s.stats.addonDrops)}</span>
        <span>${tr('合成した回数')}</span><span>${formatNum(s.stats.merges)}</span>
        <span>${tr('クリティカルの回数')}</span><span>${formatNum(s.stats.crits)}</span>
        <span>${tr('ダブルクリティカルの回数')}</span><span>${formatNum(s.stats.doubleCrits)}</span>
        <span>${tr('1ステージの過剰複製の最大')}</span><span>${formatNum(s.stats.maxOverflow)}</span>
      </div>`;
  }

  private renderOptions(): void {
    const s = this.save.settings;
    this.panel.innerHTML = `<div class="panel-head"><h3>${tr('オプション')}<span>OPTION</span></h3></div>`;
    // 言語（切り替えるとページを読み込み直す）
    const langRow = document.createElement('div');
    langRow.className = 'option';
    const cur = getLang();
    langRow.innerHTML = `<div>${tr('言語')}<small>Language / 言語 / 언어 / 语言</small></div>
      <div class="clv lang-btns">${LANGS.map((l) => `<button class="mini-btn${l.id === cur ? ' on' : ''}" data-lang="${l.id}" lang="${l.id}">${l.name}</button>`).join('')}</div>`;
    langRow.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) => b.addEventListener('click', () => {
      const next = b.dataset.lang as Lang;
      if (next !== cur) this.h.changeLanguage(next);
    }));
    this.panel.appendChild(langRow);
    // テーマパック（見た目と効果音だけが変わる）
    const themeRow = document.createElement('div');
    themeRow.className = 'option theme-row';
    const curTheme = THEMES.find((t) => t.id === s.theme) ?? THEMES[0];
    const themes = THEMES.filter((t) => isThemeAvailable(t.id));
    themeRow.innerHTML = `<div>${tr('テーマ')}<small>${tr('ボールの見た目・演出・効果音を切り替えます（強さや進み方は変わりません）')}</small>
      <small class="theme-desc">${curTheme.desc()}</small></div>
      <div class="clv theme-btns" style="--cols:${Math.ceil(themes.length / 2)}">${themes.map((t) => `<button class="mini-btn${t.id === curTheme.id ? ' on' : ''}" data-theme="${t.id}"><i style="background:${cssColor(t.swatch)}"></i>${t.name()}</button>`).join('')}</div>`;
    themeRow.querySelectorAll<HTMLButtonElement>('[data-theme]').forEach((b) => b.addEventListener('click', () => {
      this.h.changeTheme(b.dataset.theme as ThemeId);
      this.renderOptions();
    }));
    this.panel.appendChild(themeRow);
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
    toggle(tr('自動で次のステージへ'), tr('オフにすると同じ深度をくり返して稼げます'), () => s.autoAdvance, (v) => (s.autoAdvance = v));
    toggle(tr('画面の揺れ'), tr('破壊やクリアのときに画面を揺らします'), () => s.shake, (v) => (s.shake = v));
    toggle(tr('画面の光'), tr('破壊やクリアのときに画面を光らせます'), () => s.flash, (v) => (s.flash = v));
    toggle(tr('ガラスの破片'), tr('ファイアウォールを壊したときに破片を飛び散らせます'), () => s.shards, (v) => (s.shards = v));
    toggle(tr('実績以外の通知'), tr('アドオンの入手・合成・ミッションクリアなどの通知を出します（実績の通知はいつも出ます）'), () => s.otherToasts, (v) => (s.otherToasts = v));
    if (hasAch(this.save, ACH.backlog)) {
      toggle(tr('BACKLOG の自動クリア'), tr('10分ごとに、一番上の未クリアの通常ミッションをクリアした状態にします（オフの間はタイマーも止まります）'), () => s.backlogAuto, (v) => (s.backlogAuto = v));
    }

    if (this.save.addons.unlocked) {
      toggle(tr('ZERO-DAY を持っている種類の自動分解'), tr('同じ種類の ZERO-DAY を持っているアドオンを手に入れたら、すぐに分解してフラグメントにします（+ と通常のものは別の種類として扱います）'), () => s.dismantleOwnedZeroDay, (v) => (s.dismantleOwnedZeroDay = v));
      toggle(tr('まとめて分解で時間制限つきのアドオンを残す'), tr('効果時間が残っている Blueprint は、まとめて分解しても分解しません'), () => s.bulkKeepTimed, (v) => (s.bulkKeepTimed = v));
    }

    const vol = document.createElement('div');
    vol.className = 'option';
    vol.innerHTML = `<div>${tr('音量')}<small>${tr('効果音の大きさ')}</small></div><input type="range" min="0" max="100" value="${Math.round(s.volume * 100)}">`;
    vol.querySelector('input')!.addEventListener('input', (e) => {
      s.volume = Number((e.target as HTMLInputElement).value) / 100;
      this.h.settingsChanged();
    });
    this.panel.appendChild(vol);

    // 確認メッセージ（それぞれの機能が解放されたら出す）
    const sv = this.save;
    const warns: [boolean, string, string, keyof typeof s][] = [
      [sv.addons.unlocked, tr('LEGENDARY 以上のアドオンの分解'), tr('分解する前に確認を出します'), 'warnDismantle'],
      [updateSlotCount(sv) > 0, tr('アップデート中のアドオンの取り出し'), tr('途中で取り出す前に確認を出します（当てたパッチはリセットされます）'), 'warnTakeUpdate'],
      [sv.prestigeUnlocked, tr('プレステージ・プレステージミッションの開始'), tr('リセットされるものの確認を出します'), 'warnPrestige'],
      [singUnlocked(sv), tr('シンギュラリティ・シンギュラリティミッションの開始'), tr('リセットされるものの確認を出します'), 'warnSingularity'],
      [singUnlocked(sv), tr('プロンプト・オートマトンのリセット'), tr('リセットする前に確認を出します'), 'warnReset'],
    ];
    const shown = warns.filter((w) => w[0]);
    if (shown.length) {
      const head = document.createElement('div');
      head.className = 'addon-label';
      head.textContent = tr('確認メッセージ');
      this.panel.appendChild(head);
      for (const [, label, note, key] of shown) {
        toggle(label, note, () => s[key] as boolean, (v) => ((s[key] as boolean) = v));
      }
    }

    // セーブの書き出し・読み込み（別のブラウザや端末へ持っていくため）
    const ioHead = document.createElement('div');
    ioHead.className = 'addon-label';
    ioHead.textContent = tr('セーブデータ');
    this.panel.appendChild(ioHead);
    const exp = document.createElement('div');
    exp.className = 'option save-io';
    exp.innerHTML = `<div class="save-io-row"><div>${tr('書き出し')}<small>${tr('今のセーブを文字列にします。コピーして保管しておくと、別のブラウザや端末で読み込めます')}</small></div>
      <button class="mini-btn" data-io="export">${tr('書き出す')}</button></div>
      <textarea class="save-code" readonly hidden spellcheck="false" aria-label="${tr('書き出したセーブ')}"></textarea>`;
    const expBtn = exp.querySelector<HTMLButtonElement>('[data-io="export"]')!;
    const expArea = exp.querySelector<HTMLTextAreaElement>('textarea')!;
    expBtn.addEventListener('click', () => {
      expArea.value = this.h.exportSave();
      expArea.hidden = false;
      expArea.select();
      const done = () => { expBtn.textContent = tr('コピーしました'); };
      navigator.clipboard?.writeText(expArea.value).then(done, () => { expBtn.textContent = tr('書き出す'); });
    });
    this.panel.appendChild(exp);
    const imp = document.createElement('div');
    imp.className = 'option save-io';
    imp.innerHTML = `<div class="save-io-row"><div>${tr('読み込み')}<small>${tr('書き出した文字列を貼り付けて読み込みます。今のセーブは上書きされます')}</small></div>
      <button class="mini-btn" data-io="import">${tr('読み込む')}</button></div>
      <textarea class="save-code" spellcheck="false" placeholder="DOPA1.…" aria-label="${tr('読み込むセーブ')}"></textarea>`;
    const impArea = imp.querySelector<HTMLTextAreaElement>('textarea')!;
    imp.querySelector<HTMLButtonElement>('[data-io="import"]')!.addEventListener('click', () => {
      const text = impArea.value.trim();
      if (!text) {
        showToast({ kind: 'SAVE', title: tr('読み込む文字列を貼り付けてください'), color: '#ff8fa3' });
        return;
      }
      if (!confirm(tr('今のセーブを上書きして読み込みますか？この操作は元に戻せません。'))) return;
      const err = this.h.importSave(text);
      if (err) showToast({ kind: 'SAVE', title: err, color: '#ff8fa3' });
    });
    this.panel.appendChild(imp);

    const reset = document.createElement('div');
    reset.className = 'option';
    reset.innerHTML = `<div>${tr('セーブデータを消す')}<small>${tr('深度・データ・強化がすべて最初に戻ります')}</small></div><button class="danger-btn">${tr('消去')}</button>`;
    reset.querySelector('button')!.addEventListener('click', () => {
      if (confirm(tr('セーブデータを消して最初からやり直しますか？この操作は元に戻せません。'))) this.h.resetSave();
    });
    this.panel.appendChild(reset);
  }
}

function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}
