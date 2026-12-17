/**
 * ドパボールシミュレーター 試作版
 * 計算（StageSim）・描画（FieldRenderer）・音（Sfx）・画面（Ui）をつなぐ。
 */
import { Application } from 'pixi.js';
import './style.css';
import { ACHIEVEMENTS, BREAK_INFINITY, BREAK_INFINITY_DATA, checkAchievements, DLC_FIRST_ROW, ROWS, rowDone } from './achievements';
import { addTerm, syncGlossary } from './glossary';
import { Decimal, log10 } from './big';
import { ADDON_BY_ID, INVENTORY_CAP, itemName, MAX_SLOTS, RARITIES, RARITY_COLOR, type AddonItem } from './addons';
import { Sfx } from './audio';
import { addItem, autoMerge, currentStats, grantZeroDay, newItem, noteItem, rollDrop, tickEquipped } from './inventory';
import { MISSION_BY_ID, missionStage, recordClear, canChallenge, type MissionId } from './missions';
import type { PMissionId } from './prestige';
import { pfx } from './pfx';
import {
  abortPMission, applyAutomaton, autoBuyNodes, autoBuyUnlocked, buyNode, checkPMissionClear, doPrestige, keyGain, shouldAutoPrestige, startPMission, syncPrestige,
  type ResetResult,
} from './prestige';
import {
  ACH, assignPrompt, autoTokens, BACKLOG_SECONDS, backlogClear, buildNormalAutomaton, buildPMissionAutomaton, canSingularity,
  doSingularity, endSMission, hasAch, loadPreset, pressToken, recordSMission, resetAutomaton, resetPrompts, ROW_APOCALYPSE,
  ROW_SINGULARITY, ROW_SMISSION, runCiCd, savePreset, startSMission, tickUpdates,
} from './singularity';
import { showApocalypse } from './apocalypse';
import { showStory } from './story';
import { ACHIEVEMENT_KINDS, setToastFilter, showToast } from './toast';
import {
  BALL_CAP, CLEAR_DELAY, FAIL_DELAY, FIELD_H, FIELD_W, SIM_HZ,
} from './config';
import { formatBytes } from './format';
import { FieldRenderer } from './render';
import { DEFAULT_THEME, getTheme, isThemeAvailable, isThemeId } from './themes';
import { applyRush, RushClock, rushUnlocked } from './rush';
import { RushView } from './ui-rush';
import { clearSave, exportSave, importSave, loadProblem, loadSave, newSave, writeSave } from './save';
import { hpRatio, StageSim } from './sim';
import { costAt, isLocked, isMaxed, quote, UPGRADE_BY_ID, UPGRADES } from './upgrades';
import { Ui } from './ui';
import { cssColor } from './zone';
import { applyStaticText, saveLang, tr } from './i18n';
import { COSMIC_ENABLED } from './features';
import { syncGravity, type PlanetId } from './cosmic';
import { canTravel, checkDestroyed, travelTo } from './travel';
import { buyStarship } from './starship';
import { planetName } from './ui-apocalypse';
import { activate, applyCalamity, choosePick, freePick, tickCalamity, type CalamityId } from './calamity';
import { CalamityView, pickOpen, showPick } from './ui-calamity';

// index.html の決まった文字・タイトル・フォントを、選んだ言語にする
applyStaticText();

const save = loadSave();
// 知らないテーマ（消したテーマや書き換えられたセーブ）と、選べないテーマ（封印中など）はスタンダードに戻す
if (!isThemeId(save.settings.theme) || !isThemeAvailable(save.settings.theme)) save.settings.theme = DEFAULT_THEME;
// 途中でページを閉じたミッションは取りやめにする
save.missions.active = null;
// 自動合成は解放したときオフにしておく（まだ解放していないセーブは、前の既定値のオンを戻す）
if (!rowDone(save, 4)) save.addons.autoMerge.on = false;
// オートマトンを作ったのに、まだクリアしたことになっていないミッション（前の版のセーブ）を反映する
const automatonOnLoad = applyAutomaton(save);
syncPrestige(save);
// 大型DLC: 今いる惑星の重力を、能力値の計算に反映する
if (COSMIC_ENABLED) syncGravity(save.cosmic);
// BACKGROUND TASK: ゲームを閉じている間もアップデートが進む（終わったものは通知の準備ができてから知らせる）
const offlineDone = hasAch(save, ACH.backgroundTask) && save.sing.lastSeen > 0
  ? tickUpdates(save, Math.max(0, (Date.now() - save.sing.lastSeen) / 1000))
  : [];
const sfx = new Sfx(getTheme(save.settings.theme));
sfx.setVolume(save.settings.volume);
// オプション「実績以外の通知」がオフなら、実績の通知だけ出す
// 大型DLC: 文明を滅ぼした通知は、実績と同じく必ず出す
setToastFilter((kind) => save.settings.otherToasts || ACHIEVEMENT_KINDS.has(kind) || (COSMIC_ENABLED && kind === 'CIVILIZATION DESTROYED'));
notifyUpdates(offlineDone);
if (automatonOnLoad.replayedLevels > 0) {
  const got = automatonOnLoad.zeroDays.map((i) => tr('{0}（ZERO-DAY）', itemName(i))).join(tr('、'));
  showToast({
    kind: 'MISSION REPLAY', title: tr('通常ミッション {0} レベル分をクリア済みに', automatonOnLoad.replayedLevels),
    body: got ? tr('報酬: {0}', got) : undefined, color: '#9fffd8',
  });
}
// 保存されていたセーブが読み込めなかった（書き換えられているなど）
if (loadProblem) {
  showToast({
    kind: 'SAVE', title: tr('セーブデータを読み込めませんでした'),
    body: tr('壊れているか、書き換えられているため、最初から始めます'), sticky: true, color: '#ff8fa3',
  });
}

const app = new Application();
await app.init({
  width: FIELD_W,
  height: FIELD_H,
  backgroundAlpha: 0,
  antialias: true,
  resolution: Math.min(window.devicePixelRatio || 1, 2),
  autoDensity: true,
});
const fieldEl = document.getElementById('field')!;
const fieldBox = document.getElementById('fieldBox')!;
fieldEl.appendChild(app.canvas);

const renderer = new FieldRenderer(() => save.settings, getTheme(save.settings.theme));
app.stage.addChild(renderer.root);
// クリアの演出で、流れ出した個人情報が届いたら所持データの数字を光らせる
renderer.onLeak = () => {
  for (const id of ['menuData', 'hudData']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.classList.remove('data-pulse');
    void el.offsetWidth; // アニメーションを最初からやり直す
    el.classList.add('data-pulse');
  }
};

/**
 * クリアの演出に使える描画の時間（次のステージまで）。最後の1枚のスローの間は描画も半分の速さなので、その分を引き、
 * 少しだけ余裕を残す（DOPA RUSH や Overclock で待ち時間が短いときは、演出もそれに合わせて速くなる）
 */
function clearFxSeconds(): number {
  return (endTimer - Math.min(endTimer, slowmo) * 0.5) * 0.92;
}

/** ボールのエリアを 9:16 のまま、入る大きさに合わせる（計算には影響しない） */
function fitField(): void {
  const w = fieldBox.clientWidth;
  const h = fieldBox.clientHeight;
  if (w <= 0 || h <= 0) return;
  const scale = Math.min(w / FIELD_W, h / FIELD_H);
  const cw = Math.floor(FIELD_W * scale);
  const ch = Math.floor(FIELD_H * scale);
  app.renderer.resize(cw, ch);
  renderer.root.scale.set(cw / FIELD_W, ch / FIELD_H);
}
new ResizeObserver(fitField).observe(fieldBox);
window.addEventListener('resize', fitField);
fitField();

/** 今のテーマを描画・音・画面の差し色に反映する（見た目と効果音だけ。計算には影響しない） */
function applyTheme(immediate: boolean): void {
  const theme = getTheme(save.settings.theme);
  renderer.setTheme(theme);
  sfx.setTheme(theme);
  const accent = theme.visual.accent(save.depth);
  renderer.setAccent(accent, immediate);
  document.documentElement.style.setProperty('--accent', cssColor(accent));
}

let sim: StageSim;
let started = false;
let endTimer = 0;

// ---------- バックドアと DOPA RUSH（rush.ts） ----------
const rush = new RushClock(() => save.rush);
/** ラッシュ中の記録（まとめに出す） */
let rushCombo = 0;
let rushStages = 0;
let rushData0 = new Decimal(0);
/** ラッシュの効果がかかっているか（通常ミッションのステージにはかからない） */
const rushActive = () => rush.rushing && !save.missions.active;
const rushView = new RushView(fieldEl, openRush);
/** 大型DLC: CALAMITY の発動の演出と、発動中のアイコン */
const calView = COSMIC_ENABLED ? new CalamityView(fieldEl) : null;

/** バックドアを押した: 30秒の DOPA RUSH を始める */
function openRush(): void {
  if (!rush.open()) return;
  rushCombo = 0;
  rushStages = 0;
  rushData0 = save.stats.totalData;
  addTerm(save, 'dopaRush');
  rushView.startRush();
  sfx.backdoor(true);
  renderer.onRushStart();
  sim.stats = stageStats();
  // ボールは裏口から、今の層のすぐ上へなだれ込む
  if (rushActive() && sim.state === 'running') sim.warpToCurrent();
  writeSave(save);
}

/** バックドアとラッシュの時間を進める（ticker から毎フレーム） */
function tickRush(dt: number): void {
  if (!rushUnlocked(save)) return;
  const was = rush.phase;
  const now = rush.tick(dt, !save.missions.active);
  if (now === 'backdoor') {
    rushView.showBackdoor();
    sfx.backdoor(false);
  } else if (now === 'idle') {
    if (was === 'rush') {
      sim.stats = stageStats();
      rushView.endRush(rushStages, rushCombo, formatBytes(Decimal.max(0, save.stats.totalData.sub(rushData0))));
      writeSave(save);
    } else {
      rushView.hideBackdoor();
    }
  }
  if (rush.rushing) rushView.setTime(rush.left);
}

/** 今のステージにかける能力値（ラッシュ中なら威力・速度・逆探知・クリア演出を変える） */
function stageStats() {
  let st = currentStats(save);
  if (COSMIC_ENABLED) st = applyCalamity(st, save, save.depth);
  if (!rushActive()) return st;
  return applyRush(st, COSMIC_ENABLED && save.achievements.includes(BREAK_INFINITY) ? BREAK_INFINITY_DATA : 1);
}
let slowmo = 0;
let acc = 0;
/** クリアしたあとに進む深度（TRICENTENNIAL で10進む） */
let nextDepth = 0;

/** インベントリの容量（実績4行目の報酬で +10） */
const INVENTORY_BONUS = 10;

function startStage(): void {
  const m = save.missions.active;
  // NARROW BAND の間は、ボールの上限が下がる
  const ballCap = Math.min(BALL_CAP, pfx.ballCap);
  // プレステージミッションの弱体化のうち、ステージにかかるもの（通常ミッションのステージには、かからない）
  const extra = { gimmick: pfx.stageGimmick, hpDepthAdd: pfx.hpDepthAdd, smHpDepth: pfx.smHpDepth, quarantine: pfx.quarantine, ballVanish: pfx.ballVanish, tracePerHit: pfx.tracePerHit };
  sim = new StageSim(save.depth, stageStats(), ballCap, Date.now(), m ? missionStage(m.id, m.diff) : null, extra);
  renderer.reset(sim);
  const accent = getTheme(save.settings.theme).visual.accent(save.depth);
  renderer.setAccent(accent);
  document.documentElement.style.setProperty('--accent', cssColor(accent));
  endTimer = 0;
  acc = 0;
  nextDepth = 0;
}

const ui = new Ui(save, {
  buy(id, mode) {
    const def = UPGRADE_BY_ID[id];
    const q = quote(def, save.levels[id], save.data, mode);
    if (q.count === 0) return false;
    save.data = Decimal.max(0, save.data.sub(q.cost));
    save.levels[id] += q.count;
    // 威力や速度は今のステージからすぐに反映する（初期ボール数は次のステージから）
    sim.stats = stageStats();
    sfx.buy();
    writeSave(save);
    return true;
  },
  changeDepth(delta) {
    if (save.missions.active) return;
    const d = Math.max(1, Math.min(save.maxDepth, save.depth + delta));
    if (d === save.depth) return;
    save.depth = d;
    sfx.alarm(0);
    startStage();
    writeSave(save);
  },
  settingsChanged() {
    sfx.setVolume(save.settings.volume);
    writeSave(save);
  },
  addonsChanged() {
    runAutoMerge();
    // 威力などはすぐに反映する（初期ボール数は次のステージから）
    sim.stats = stageStats();
    writeSave(save);
  },
  startMission(id: MissionId, diff: number) {
    if (!canChallenge(save, id, diff)) return;
    save.missions.active = { id, diff };
    sfx.alarm(0);
    startStage();
    ui.refreshAll();
  },
  abortMission() {
    if (!save.missions.active) return;
    save.missions.active = null;
    sfx.alarm(0);
    startStage();
    ui.refreshAll();
  },
  prestige() {
    runPrestige(false);
  },
  buyNode(id) {
    const err = buyNode(save, id);
    if (err) return err;
    sfx.buy();
    sim.stats = stageStats();
    ui.refreshAll();
    writeSave(save);
    return null;
  },
  startPMission(id) {
    const result = startPMission(save, id);
    if (!result) return;
    showReplay(result);
    afterReset();
  },
  abortPMission() {
    abortPMission(save);
    sim.stats = stageStats();
    startStage();
    ui.refreshAll();
    writeSave(save);
  },
  prestigeChanged() {
    // 圧縮機能や自動購入の切り替え。圧縮は威力も増殖数も次のステージから（StageSim が始めたときの段階を保つ）
    sim.stats = stageStats();
    ui.refreshAll();
    writeSave(save);
  },
  singularity() {
    runSingularity();
  },
  travel(to) {
    if (COSMIC_ENABLED) travel(to);
  },
  activateCalamity(id) {
    if (!COSMIC_ENABLED || !activate(save, id)) return;
    // 群発: 今のステージにも、初期ボール数の増えた分をすぐ足す（続けて発動したときは足さない）
    const swarmNow = id === 'swarm' && !sim.stats.startOverflowAll;
    const before = sim.stats.startBalls;
    sim.stats = stageStats();
    if (swarmNow) sim.addBalls(sim.stats.startBalls - before);
    calView?.announce(id, !save.settings.flash);
    sfx.calamity(false);
    ui.refreshAll();
    writeSave(save);
  },
  buyStarship(id) {
    if (!COSMIC_ENABLED || !buyStarship(save, id)) return;
    sfx.buy();
    ui.refreshAll();
    writeSave(save);
  },
  pressToken(i) {
    if (!pressToken(save, i)) return;
    sfx.buy();
    ui.refreshAll();
    writeSave(save);
  },
  assignPrompt(id) {
    const err = assignPrompt(save, id);
    if (err) return err;
    sfx.buy();
    sim.stats = stageStats();
    ui.refreshAll();
    writeSave(save);
    return null;
  },
  resetPrompts() {
    showReplay(resetPrompts(save));
    afterReset();
  },
  savePreset(i) {
    savePreset(save, i);
    ui.refreshAll();
    writeSave(save);
  },
  loadPreset(i) {
    const r = loadPreset(save, i);
    if (!r) return;
    showReplay(r.result);
    afterReset();
  },
  buildAutomaton(kind, id) {
    const err = kind === 'normal' ? buildNormalAutomaton(save, id as MissionId) : buildPMissionAutomaton(save, id as PMissionId);
    if (err) return err;
    sfx.buy();
    // 作った瞬間に、そのミッションをクリアしたことにする
    showReplay(applyAutomaton(save));
    sim.stats = stageStats();
    ui.refreshAll();
    writeSave(save);
    return null;
  },
  resetAutomaton() {
    showReplay(resetAutomaton(save));
    afterReset();
  },
  startSMission(id) {
    const result = startSMission(save, id);
    if (!result) return;
    showReplay(result);
    afterReset();
  },
  endSMission() {
    endSMission(save);
    sim.stats = stageStats();
    startStage();
    ui.refreshAll();
    writeSave(save);
  },
  changeTheme(id) {
    if (!isThemeId(id) || !isThemeAvailable(id) || id === save.settings.theme) return;
    save.settings.theme = id;
    applyTheme(true);
    sfx.preview();
    writeSave(save);
  },
  changeLanguage(lang) {
    // アドオンの説明などは読み込んだときに作るので、保存してから読み込み直す
    writeSave(save);
    saveLang(lang);
    location.reload();
  },
  exportSave() {
    return exportSave(save);
  },
  importSave(text) {
    const err = importSave(text);
    if (err === 'format') return tr('セーブの文字列ではありません。書き出した文字列をすべて貼り付けてください');
    if (err) return tr('セーブの文字列が壊れているか、書き換えられているため読み込めません');
    location.reload();
    return null;
  },
  resetSave() {
    clearSave();
    Object.assign(save, newSave());
    syncPrestige(save);
    sfx.setVolume(save.settings.volume);
    applyTheme(true);
    startStage();
    ui.refresh();
  },
});

startStage();
renderer.setAccent(getTheme(save.settings.theme).visual.accent(save.depth), true);

document.getElementById('startBtn')!.addEventListener('click', async () => {
  document.getElementById('start')!.hidden = true;
  started = true;
  // 大型DLC: ピック画面を閉じずに終えていたら、もう一度出す
  if (COSMIC_ENABLED) openPick();
  await sfx.unlock();
});

/** Typosquatting+ で手に入るキーの端数 */
let keyFrac = 0;

function handleStep(ev: ReturnType<StageSim['step']>): void {
  if (ev.hits > 0 && sim.stats.hitKeyPct > 0) {
    keyFrac += ev.hits * sim.stats.hitKeyPct * keyGain(save);
    if (keyFrac >= 1) {
      const k = Math.floor(keyFrac);
      keyFrac -= k;
      save.prestige.keys += k;
      save.prestige.keysTotal += k;
    }
  }
  if (ev.hits > 0) {
    const idx = Math.min(sim.cur, sim.layers.length - 1);
    const layer = ev.broken.length > 0 ? sim.layers[ev.broken[0].index] : sim.layers[idx];
    renderer.onHits(ev.hitXs, layer.y);
    renderer.markHit(ev.broken.length > 0 ? ev.broken[0].index : idx);
    sfx.addHits(ev.hits, 1 - hpRatio(layer));
  }
  if (ev.data.gt(0)) {
    save.data = save.data.add(ev.data);
    save.stats.totalData = save.stats.totalData.add(ev.data);
  }
  // 大型DLC の BREAK INFINITY: いちばん大きかったボールの威力（すべての倍率と指数をかけたあと）
  if (COSMIC_ENABLED) {
    if (ev.meteor) sfx.meteor(ev.meteor === 2);
    if (ev.pulsar) sfx.pulsar(ev.pulsar === 2);
    const lg = log10(sim.hitPower);
    if (lg > save.stats.maxPowerLog) save.stats.maxPowerLog = lg;
  }
  // HEAT DEATH: ENTROPY 中のボールの威力（すべての倍率と指数をかけたあと）
  if (save.sing.mission === 'entropy') {
    const lg = log10(sim.hitPower);
    if (lg > save.stats.entropyPowerLog) save.stats.entropyPowerLog = lg;
  }
  save.stats.crits += ev.crits;
  save.stats.doubleCrits += ev.doubleCrits;
  if (sim.balls.length > save.stats.maxBalls) save.stats.maxBalls = sim.balls.length;
  if (sim.overflow > save.stats.maxOverflow) save.stats.maxOverflow = sim.overflow;
  // CONTAINMENT BREACH: QUARANTINE 中の過剰複製（通常ミッションのステージも含む）
  if (save.sing.mission === 'quarantine' && sim.overflow > save.stats.quarantineOverflow) save.stats.quarantineOverflow = sim.overflow;
  for (const b of ev.broken) {
    save.stats.layersBroken++;
    save.prestige.runLayers++;
    const last = b.index === sim.layers.length - 1;
    renderer.onBreak(b.y, formatBytes(b.data), last);
    sfx.breach(b.index, last);
    if (rushActive()) {
      rushCombo++;
      rushView.setCombo(rushCombo);
      sfx.rushNote(rushCombo);
    }
    if (last) slowmo = 0.6; // 最後の1枚はスローで見せる
  }
  if (ev.cleared && save.missions.active) {
    onMissionClear(save.missions.active.id, save.missions.active.diff);
    endTimer = CLEAR_DELAY * sim.stats.clearFxMult;
    renderer.onClear(formatBytes(ev.bonus), clearFxSeconds());
    sfx.clear();
    sfx.alarm(0);
    writeSave(save);
  } else if (ev.cleared) {
    save.stats.clears++;
    if (rushActive()) rushStages++;
    // TRICENTENNIAL: シンギュラリティミッションをしていないとき、深度が10進む（ボスの深度は飛ばさない）
    nextDepth = save.depth + 1;
    // どの惑星でも同じ（プレステージミッション中は効き、シンギュラリティミッション中は効かない）
    if (hasAch(save, ACH.warpDrive) && !save.sing.mission) {
      const boss = Math.ceil((save.depth + 1) / 20) * 20;
      nextDepth = Math.min(save.depth + 10, boss);
    }
    if (nextDepth > save.maxDepth) save.maxDepth = nextDepth;
    save.prestige.bestDepth = Math.max(save.prestige.bestDepth, save.maxDepth);
    if (COSMIC_ENABLED && checkDestroyed(save)) {
      showToast({
        kind: 'CIVILIZATION DESTROYED', title: tr('{0}の文明を滅ぼしました', planetName(save.cosmic.planet)),
        body: tr('このまま深く潜り続けることも、星間航行から次の惑星へ出発することもできます'), sticky: true, color: '#ff8f8f',
      });
      ui.refreshAll();
    }
    // シンギュラリティミッションの記録（10深度ごとにコンピュート）
    if (recordSMission(save)) ui.refreshAll();
    // 深度100をクリアしたら、挑戦中のプレステージミッションが終わる
    const pm = checkPMissionClear(save);
    if (pm) {
      showToast({ kind: 'PRESTIGE MISSION CLEAR', title: pm.name, body: `${tr('弱体化が解けました')}<br>${tr('報酬: {0}', pm.reward)}`, sticky: true, color: '#c58bff', icon: pm.icon });
      sim.stats = stageStats();
      ui.refreshAll();
    }
    if (save.addons.unlocked) {
      save.addons.fragments += sim.stats.clearFragments;
      const item = rollDrop(save.addons, sim.depth, sim.stats.dropRate, Math.random, sim.stats.dropUpgrade);
      if (item) onDrop(item);
    }
    endTimer = CLEAR_DELAY * sim.stats.clearFxMult;
    renderer.onClear(formatBytes(ev.bonus), clearFxSeconds());
    sfx.clear();
    sfx.alarm(0);
    writeSave(save);
  }
  if (ev.failed) {
    addTerm(save, 'fail');
    const cause = sim.balls.length === 0 ? tr('ウイルスが全滅した') : tr('逆探知された');
    const reason = save.missions.active ? tr('ミッション失敗: {0}', cause)
      : save.depth > 1 ? tr('{0} ／ {1}F へ後退', cause, save.depth - 1) : cause;
    renderer.onFail(reason);
    sfx.fail();
    sfx.alarm(0);
    endTimer = FAIL_DELAY;
    writeSave(save);
  }
}

/** ミッションをクリアしたとき。初めてクリアしたレベルなら報酬を渡す */
function onMissionClear(id: MissionId, diff: number): void {
  const def = MISSION_BY_ID[id];
  const reward = recordClear(save, id, diff);
  // LOADOUT・MANUAL OVERRIDE の条件（自力で初めてクリアしたレベルだけ数える）
  if (reward && save.sing.mission) {
    save.stats.smMissionClears++;
    save.stats.smRunClears++;
  }
  let body = reward ? tr('報酬: {0}', reward.text) : tr('クリア済みのレベルのため、報酬はありません');
  if (reward?.addon) {
    if (grantZeroDay(save, reward.addon, Math.random)) runAutoMerge();
    else body = tr('{0}（ZERO-DAY）はすでに持っているため、もらえませんでした', ADDON_BY_ID[reward.addon].name);
  }
  showToast({ kind: 'MISSION CLEAR', title: tr('{0} レベル{1}', def.name, diff), body, sticky: !!reward, color: '#9fffd8', icon: def.icon });
  sim.stats = stageStats();
  ui.refreshAll();
}

/** ステージクリアでアドオンが落ちたとき */
function onDrop(item: AddonItem): void {
  save.stats.addonDrops++;
  noteItem(save, item);
  const def = ADDON_BY_ID[item.id];
  const result = addItem(save.addons, item, save.settings.dismantleOwnedZeroDay);
  showToast({
    kind: 'ADD-ON DROP',
    title: `${itemName(item)} <span style="color:${RARITY_COLOR[item.rarity]}">[${RARITIES[item.rarity]}]</span>`,
    body: result === 'dismantled' ? tr('インベントリがいっぱいのため、自動で分解してフラグメントにしました')
      : result === 'duplicate' ? tr('同じ種類の ZERO-DAY を持っているため、自動で分解してフラグメントにしました') : undefined,
    color: RARITY_COLOR[item.rarity],
    icon: def.icon,
  });
  runAutoMerge();
  ui.refreshAll();
}

/** シンギュラリティする */
function runSingularity(): void {
  const result = doSingularity(save);
  if (!result) return;
  showToast({
    kind: 'SINGULARITY', title: tr('{0}回目のシンギュラリティ', save.sing.count),
    body: tr('キー・プレステージスキル・プレステージミッションもリセットして、深度1から侵入をやり直します')
      + (result.warmKeys ? `<br>${tr('WARM START: +{0} キー', result.warmKeys)}` : ''),
    sticky: true, color: '#7dffef',
  });
  showReplay(result);
  afterReset();
  firstStory('singularity');
  // 大型DLC: その惑星での初回シンギュラリティで、CALAMITY の無料ピック
  if (COSMIC_ENABLED && save.sing.count === 1) {
    save.cosmic.pick = freePick(save, 'singularity');
    openPick();
  }
}

/** 暗転ストーリー: プレステージ・シンギュラリティの最初の1回だけ流す（大型DLC: 地球でのときだけ） */
function firstStory(kind: 'prestige' | 'singularity'): void {
  if (save.story[kind]) return;
  if (COSMIC_ENABLED && save.cosmic.planet !== 'earth') return;
  save.story[kind] = true;
  writeSave(save);
  showStory(kind);
}

/**
 * 大型DLC: 惑星を移動する。
 * STARSHIP を強化せずに EDEN へ出発しようとしたら、一度だけ警告を出して止める。出発の前に、リセットされるものと残るものを確認する
 */
function travel(to: PlanetId): void {
  if (!canTravel(save, to)) return;
  const c = save.cosmic;
  if (to === 'eden' && c.starship.length === 0 && !c.warnedStarship) {
    c.warnedStarship = true;
    writeSave(save);
    alert(tr('スターシップの強化を、まだ1つも取得していません。\nエデンへ出発する前に、スターシップを強化することを強く推奨します。'));
    return;
  }
  const lines = [
    tr('{0}へ出発しますか？', planetName(to)),
    '',
    tr('リセットされるもの: 深度、データ、強化、アドオン（インベントリとフラグメントも）、キー、プレステージスキル、ミッションのクリア状況、プロンプト、トークン、コンピュート、シンギュラリティミッションの記録、プレステージ回数、シンギュラリティ回数、カラミティ、カオス'),
    tr('残るもの: 実績、図鑑、辞典、統計の累計、オプションとテーマパック、残骸、スターシップ、惑星ごとの最大到達深度'),
  ];
  if (!confirm(lines.join('\n'))) return;
  travelTo(save, to);
  applyRowRewards();
  syncPrestige(save);
  afterReset();
  // EDEN に初めて着いたときだけ、暗転してストーリーを流す
  if (to === 'eden' && !c.story.eden) {
    c.story.eden = true;
    writeSave(save);
    // 「災厄を利用する」を押すと、CALAMITY のピック画面に移る
    showStory('eden', openPick);
  } else {
    showToast({ kind: 'ARRIVAL', title: tr('{0}に到着しました', planetName(to)), body: '', color: '#8fd8ff' });
    openPick();
  }
}

/** 大型DLC: まだ選んでいない CALAMITY のピックがあれば、ピック画面を出す（選ぶまでゲームは止まる） */
function openPick(): void {
  const ids = save.cosmic.pick as CalamityId[] | null;
  if (!ids || pickOpen()) return;
  writeSave(save);
  sfx.calamity(true);
  showPick(ids, save.depth, (id) => {
    if (!choosePick(save, id)) return;
    // 最初の CALAMITY: アポカリプスのタブ（開いていなければ）と小タブ「カラミティ」を光らせて、発動へ誘導する
    if (!save.cosmic.activated && !save.tabGlow.includes('apocalypse') && ui.currentTab !== 'apocalypse') save.tabGlow.push('apocalypse');
    ui.refreshAll();
    writeSave(save);
  });
}

/** プレステージする（auto: プレステージの自動化によるもの） */
function runPrestige(auto: boolean): void {
  const result = doPrestige(save);
  if (!result) return;
  showToast({
    kind: auto ? 'AUTO PRESTIGE' : 'PRESTIGE', title: tr('+{0} キー', result.keys),
    body: tr('{0}回目のプレステージ。深度1から侵入をやり直します', save.prestige.count), sticky: !auto, color: '#c58bff',
  });
  showReplay(result);
  afterReset();
  firstStory('prestige');
}

/** 終わったアップデートを知らせる。知らせた数を返す */
function notifyUpdates(done: AddonItem[]): number {
  for (const item of done) {
    showToast({
      kind: 'UPDATE COMPLETE', title: `${itemName(item)} <span style="color:${RARITY_COLOR[item.rarity]}">[${RARITIES[item.rarity]}]</span>`,
      body: tr('アップデートが終わりました。アドオンのタブのアップデート枠から受け取れます'), color: RARITY_COLOR[item.rarity], icon: ADDON_BY_ID[item.id].icon,
    });
  }
  return done.length;
}

/**
 * リセットの結果を知らせる: 失ったアドオンの補填のフラグメントと、
 * DEJA VU の報酬で、もう一度クリアしたことになった通常ミッション
 */
function showReplay(result: ResetResult): void {
  if (result.refund > 0) {
    showToast({
      kind: 'ADDON REFUND', title: tr('+{0} フラグメント', Math.floor(result.refund)),
      body: tr('リセットで失ったアドオン {0} 個を分解したぶんのフラグメントを受け取りました', result.lost), color: '#7dffef',
    });
  }
  if (result.replayedLevels === 0) return;
  const got = result.zeroDays.map((i) => tr('{0}（ZERO-DAY）', itemName(i))).join(tr('、'));
  showToast({
    kind: 'MISSION REPLAY', title: tr('通常ミッション {0} レベル分をクリア済みに', result.replayedLevels),
    body: got ? tr('報酬: {0}', got) : undefined, color: '#9fffd8',
  });
  runAutoMerge();
}

/** プレステージとプレステージミッションの開始のあと、深度1から始め直す */
function afterReset(): void {
  sfx.alarm(0);
  startStage();
  ui.refreshAll();
  writeSave(save);
}

/** 強化の自動購入（MANUAL OVERRIDE の報酬）。買える中で一番安いものから順に買う */
function autoBuy(): void {
  if (!autoBuyUnlocked(save) || !save.prestige.autoBuy) return;
  let bought = false;
  for (let k = 0; k < 200; k++) {
    let best: { id: (typeof UPGRADES)[number]['id']; cost: Decimal } | null = null;
    for (const def of UPGRADES) {
      if (isMaxed(def, save.levels[def.id]) || isLocked(def)) continue;
      const cost = costAt(def, save.levels[def.id]);
      if (!best || cost.lt(best.cost)) best = { id: def.id, cost };
    }
    if (!best || best.cost.gt(save.data)) break;
    save.data = Decimal.max(0, save.data.sub(best.cost));
    save.levels[best.id]++;
    bought = true;
  }
  if (bought) sim.stats = stageStats();
}

/** シンギュラリティまわりの、時間で進むものと自動化（0.2秒ごと） */
function singTick(dt: number): void {
  const sg = save.sing;
  if (sg.sincePrestige >= 0) sg.sincePrestige += dt;
  let changed = false;
  // SKILL SCRIPT
  if (autoBuyNodes(save) > 0) changed = true;
  // AUTO TOKENIZE
  if (autoTokens(save) > 0) changed = true;
  // アップデート（タブが裏にある間に進めた時間は、表に戻ったときの追いつきから差し引く）
  if (document.hidden) hiddenTicked += dt;
  if (notifyUpdates(tickUpdates(save, dt)) > 0) changed = true;
  // CONTAINMENT BREACH の報酬: アップデートの自動化
  const made = runCiCd(save);
  if (made.length > 0) {
    for (const m of made) noteItem(save, m);
    showToast({ kind: 'AUTO UPDATE', title: tr('{0} 個のアドオンを + にしました', made.length), color: '#7dffef' });
    changed = true;
  }
  // BACKLOG
  // オプションでオフにしている間は、タイマーも止める
  if (hasAch(save, ACH.backlog) && save.settings.backlogAuto) {
    sg.backlog += dt;
    if (sg.backlog >= BACKLOG_SECONDS) {
      sg.backlog -= BACKLOG_SECONDS;
      const got = backlogClear(save);
      if (got) {
        showToast({
          kind: 'BACKLOG', title: tr('{0} レベル{1} をクリアした状態にしました', MISSION_BY_ID[got.id].name, got.diff),
          body: got.item ? tr('報酬: {0}（ZERO-DAY）', itemName(got.item)) : undefined, color: '#9fffd8',
        });
        runAutoMerge();
        changed = true;
      }
    }
  }
  if (changed) {
    sim.stats = stageStats();
    ui.refreshAll();
  }
  // MASTER KEY: シンギュラリティの自動化
  if (hasAch(save, ACH.recursion) && sg.autoSing && canSingularity(save)) runSingularity();
}

/** 自動合成（実績5行目で解放）。合成できたら通知する */
function runAutoMerge(): void {
  const st = save.addons;
  if (!rowDone(save, 4) || !st.autoMerge.on) return;
  const made = autoMerge(st, st.autoMerge.upTo, Math.random);
  for (const m of made) {
    save.stats.merges++;
    noteItem(save, m, true);
    showToast({
      kind: 'AUTO COMPILE', title: `${itemName(m)} <span style="color:${RARITY_COLOR[m.rarity]}">[${RARITIES[m.rarity]}]</span>`,
      body: tr('自動で合成しました'), color: RARITY_COLOR[m.rarity], icon: ADDON_BY_ID[m.id].icon,
    });
  }
}

/** 実績の達成を調べ、新しく達成したものを通知する */
function updateAchievements(): void {
  const got = checkAchievements(save);
  if (got.length === 0) return;
  for (const a of got) {
    showToast({
      kind: 'ACHIEVEMENT UNLOCKED', title: a.name, body: `${a.desc}<br>${tr('報酬: {0}', a.rewardText)}`,
      sticky: true, color: '#ffd166',
      icon: '<path d="M7 4h10v4a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M10 17h4v4h-4z"/>',
    });
  }
  // 1行そろったときの恩恵
  for (const r of ROWS) {
    const rowIds = ACHIEVEMENTS.filter((a) => a.row === r.row).map((a) => a.id);
    if (!got.some((a) => rowIds.includes(a.id)) || !rowDone(save, r.row)) continue;
    // 大型DLC の行（17行目から）をそろえたときの報酬は、まだ決まっていない
    if (r.row >= DLC_FIRST_ROW) continue;
    if (r.row === 0 && !save.addons.unlocked) unlockAddons();
    if (r.row === 1 && !save.missionsUnlocked) {
      save.missionsUnlocked = true;
      save.tabGlow.push('mission');
      showToast({ kind: 'ROW COMPLETE', title: tr('ミッション解放'), body: tr('実績の2行目をそろえました。「ミッション」タブから挑戦できます'), sticky: true, color: '#9fffd8' });
    }
    if (r.row >= 2) {
      applyRowRewards();
      if (r.row === 4) runAutoMerge();
      if (r.row === ROW_SINGULARITY) save.tabGlow.push('singularity');
      const where = r.row === ROW_SINGULARITY ? `<br>${tr('「シンギュラリティ」タブが使えるようになりました')}`
        : r.row === ROW_SMISSION ? `<br>${tr('ミッションのタブの「シンギュラリティミッション」から挑戦できます')}` : '';
      showToast({ kind: 'ROW COMPLETE', title: r.rewardText, body: tr('実績の{0}行目をそろえました{1}', r.row + 1, where), sticky: true, color: '#9fffd8' });
      if (r.row === ROW_APOCALYPSE && !save.sing.apocalypse) {
        save.sing.apocalypse = true;
        showApocalypse();
        if (COSMIC_ENABLED) save.tabGlow.push('apocalypse');
      }
    }
  }
  // 実績の効果（SALVAGE MODE など）を反映する
  syncPrestige(save);
  sfx.buy();
  sim.stats = stageStats();
  ui.refreshAll();
  writeSave(save);
}

/** 行をそろえた報酬（スロットとインベントリ）を反映する。何度呼んでもよい */
function applyRowRewards(): void {
  const st = save.addons;
  if (rowDone(save, 2) && st.equipped.length < Math.min(MAX_SLOTS, 4)) st.equipped.push(null);
  // 4行目・6行目・10行目・15行目でそれぞれ +10
  const bonus = [3, 5, 9, 14].filter((r) => rowDone(save, r)).length * INVENTORY_BONUS;
  st.capacity = Math.max(st.capacity, INVENTORY_CAP + bonus);
  if (rowDone(save, 6) && st.equipped.length < MAX_SLOTS) st.equipped.push(null);
  if (rowDone(save, 7) && !save.prestigeUnlocked) {
    save.prestigeUnlocked = true;
    save.tabGlow.push('prestige');
  }
}
applyRowRewards();

/** アドオンの機能を解放し、チュートリアル用のアドオンを渡す */
function unlockAddons(): void {
  const st = save.addons;
  st.unlocked = true;
  st.glow = true;
  // チュートリアル: 効果が分かりやすい Boost.sh（RARE）を確定で渡す
  const item = newItem(st, 'boost', 1, Math.random, 1);
  st.items.push(item);
  noteItem(save, item);
  showToast({
    kind: 'ROW COMPLETE', title: tr('アドオン解放'),
    body: `${tr('{0} を入手しました。', `${ADDON_BY_ID.boost.name} <span style="color:${RARITY_COLOR[1]}">[RARE]</span>`)}<br>${tr('光っている「アドオン」タブから装備できます')}`,
    sticky: true, color: RARITY_COLOR[1], icon: ADDON_BY_ID.boost.icon,
  });
}

let achTimer = 0;
let uiTimer = 0;
let saveTimer = 0;
app.ticker.add((ticker) => {
  const dt = Math.min(0.1, ticker.deltaMS / 1000);
  // 大型DLC: CALAMITY のピック画面が出ている間は、ゲームを止める
  const paused = COSMIC_ENABLED && pickOpen();

  if (started && !paused) {
    // 最後の1枚を壊した直後は少しだけスローにする
    let scale = 1;
    if (slowmo > 0) {
      slowmo -= dt;
      scale = 0.3;
    }
    acc += dt * scale;
    const stepDt = 1 / SIM_HZ;
    let steps = 0;
    while (acc >= stepDt && steps < 8) {
      handleStep(sim.step(stepDt));
      acc -= stepDt;
      steps++;
    }
    if (steps >= 8) acc = 0;

    if (sim.state !== 'running') {
      endTimer -= dt;
      if (endTimer <= 0) {
        if (save.missions.active) {
          // ミッションが終わったら、元の深度の通常ステージに戻る（失敗しても深度は下がらない）
          save.missions.active = null;
          ui.refreshAll();
        } else {
          if (sim.state === 'cleared' && save.settings.autoAdvance) save.depth = Math.max(save.depth + 1, nextDepth);
          // 攻略に失敗したら1つ前の深度に戻される
          if (sim.state === 'failed') save.depth = Math.max(1, save.depth - 1);
        }
        // プレステージの自動化（ZERO TRUST の報酬）: 決めた深度に着いていたら、次のステージの代わりにプレステージ
        // （runPrestige が深度1のステージを始め直す）
        if (!save.missions.active && shouldAutoPrestige(save)) runPrestige(true);
        else startStage();
      }
    }
    tickRush(dt);
    if (COSMIC_ENABLED && tickCalamity(save, dt).length > 0) {
      // 効果が切れたら、すぐに能力値を戻す
      sim.stats = stageStats();
      ui.refreshAll();
    }
    sfx.alarm(sim.state === 'running' && sim.trace > 0.75 ? (sim.trace - 0.75) / 0.25 : 0);
    sfx.update(dt);
  }

  // 暗転ストーリー・アポカリプスの画面が出ている間（閉じて消えていく間は除く）は効果音を鳴らさない
  sfx.setSilenced(!!document.querySelector('.apocalypse:not(.out)'));
  renderer.update(sim, paused ? 0 : dt * (slowmo > 0 ? 0.5 : 1));
  calView?.update(save);
  ui.updateHud(sim);

  achTimer += dt;
  if (started && achTimer > 0.5) {
    achTimer = 0;
    updateAchievements();
    syncGlossary(save);
  }
  uiTimer += dt;
  if (uiTimer > 0.2) {
    const elapsed = uiTimer;
    uiTimer = 0;
    if (started && !paused) {
      autoBuy();
      singTick(elapsed);
      // Blueprint の効果時間（装備している間だけ減る）と DataMiner+ の上昇
      if (save.addons.unlocked) {
        for (const it of tickEquipped(save.addons, elapsed)) {
          showToast({
            kind: 'BLUEPRINT', title: tr('{0} の効果が切れました', itemName(it)), body: tr('左隣のアドオンの効果のコピーが止まりました（次のステージから）'),
            color: RARITY_COLOR[it.rarity], icon: ADDON_BY_ID[it.id].icon,
          });
          ui.refreshAll();
        }
      }
    }
    ui.refresh();
  }
  saveTimer += dt;
  if (saveTimer > 5) {
    saveTimer = 0;
    writeSave(save);
  }
});

// 開発中だけ使える確認用の窓口（公開版には含まれない）
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__dopa = {
    save,
    sim: () => sim,
    renderer,
    /** 計算だけを seconds 秒ぶん早送りする */
    fastForward(seconds: number) {
      for (let i = 0; i < seconds * SIM_HZ && sim.state === 'running'; i++) handleStep(sim.step(1 / SIM_HZ));
    },
  };
}

/** タブが裏に回った時刻と、その間に実際に進めたアップデートの時間（BACKGROUND TASK の追いつき用） */
let hiddenAt = 0;
let hiddenTicked = 0;

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    hiddenTicked = 0;
    writeSave(save);
    return;
  }
  // BACKGROUND TASK: タブを開いたまま裏に回していた間も、アップデートを進める
  // （裏のタブはブラウザが描画を止めたり間引いたりするので、進まなかった分をまとめて進める）
  if (hiddenAt > 0 && hasAch(save, ACH.backgroundTask)) {
    const away = (Date.now() - hiddenAt) / 1000 - hiddenTicked;
    if (away > 1 && notifyUpdates(tickUpdates(save, away)) > 0) ui.refreshAll();
  }
  hiddenAt = 0;
});
