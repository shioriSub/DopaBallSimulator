/**
 * ドパボールシミュレーター 試作版
 * 計算（StageSim）・描画（FieldRenderer）・音（Sfx）・画面（Ui）をつなぐ。
 */
import { Application } from 'pixi.js';
import './style.css';
import { ACHIEVEMENTS, checkAchievements, ROWS, rowDone } from './achievements';
import { ADDON_BY_ID, INVENTORY_CAP, itemName, MAX_SLOTS, RARITIES, RARITY_COLOR, ZERO_DAY, type AddonItem } from './addons';
import { Sfx } from './audio';
import { addItem, autoMerge, currentStats, newItem, noteItem, rollDrop } from './inventory';
import { MISSION_BY_ID, missionStage, recordClear, canChallenge, type MissionId } from './missions';
import { pfx } from './pfx';
import {
  abortPMission, buyNode, checkPMissionClear, doPrestige, pmCleared, startPMission, syncPrestige,
} from './prestige';
import { showToast } from './toast';
import {
  BALL_CAP, CLEAR_DELAY, FAIL_DELAY, FIELD_H, FIELD_W, SIM_HZ,
} from './config';
import { formatBytes } from './format';
import { FieldRenderer } from './render';
import { clearSave, loadSave, newSave, writeSave } from './save';
import { StageSim } from './sim';
import { costAt, isMaxed, quote, UPGRADE_BY_ID, UPGRADES } from './upgrades';
import { Ui } from './ui';
import { cssColor, zoneColor } from './zone';

const save = loadSave();
// 途中でページを閉じたミッションは取りやめにする
save.missions.active = null;
syncPrestige(save);
const sfx = new Sfx();
sfx.setVolume(save.settings.volume);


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

const renderer = new FieldRenderer(() => save.settings);
app.stage.addChild(renderer.root);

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

let sim: StageSim;
let started = false;
let endTimer = 0;
let slowmo = 0;
let acc = 0;

/** インベントリの容量（実績4行目の報酬で +10） */
const INVENTORY_BONUS = 10;

function startStage(): void {
  const m = save.missions.active;
  // NARROW BAND の間は、ボールの上限が下がる
  const ballCap = Math.min(BALL_CAP, pfx.ballCap);
  sim = new StageSim(save.depth, currentStats(save), ballCap, Date.now(), m ? missionStage(m.id, m.diff) : null);
  renderer.reset(sim);
  const accent = zoneColor(save.depth);
  renderer.setAccent(accent);
  document.documentElement.style.setProperty('--accent', cssColor(accent));
  endTimer = 0;
  acc = 0;
}

const ui = new Ui(save, {
  buy(id, mode) {
    const def = UPGRADE_BY_ID[id];
    const q = quote(def, save.levels[id], save.data, mode);
    if (q.count === 0) return false;
    save.data -= q.cost;
    save.levels[id] += q.count;
    // 威力や速度は今のステージからすぐに反映する（初期ボール数は次のステージから）
    sim.stats = currentStats(save);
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
    sim.stats = currentStats(save);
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
    const gain = doPrestige(save);
    if (gain === 0) return;
    showToast({ kind: 'PRESTIGE', title: `+${gain} キー`, body: `${save.prestige.count}回目のプレステージ。深度1から侵入をやり直します`, sticky: true, color: '#c58bff' });
    afterReset();
  },
  buyNode(id) {
    const err = buyNode(save, id);
    if (err) return err;
    sfx.buy();
    sim.stats = currentStats(save);
    ui.refreshAll();
    writeSave(save);
    return null;
  },
  startPMission(id) {
    if (!startPMission(save, id)) return;
    afterReset();
  },
  abortPMission() {
    abortPMission(save);
    sim.stats = currentStats(save);
    startStage();
    ui.refreshAll();
    writeSave(save);
  },
  prestigeChanged() {
    // 圧縮機能や自動購入の切り替え。威力はすぐ、ボールの数は次のステージから
    sim.stats = currentStats(save);
    ui.refreshAll();
    writeSave(save);
  },
  resetSave() {
    clearSave();
    Object.assign(save, newSave());
    syncPrestige(save);
    sfx.setVolume(save.settings.volume);
    startStage();
    ui.refresh();
  },
});

startStage();
renderer.setAccent(zoneColor(save.depth), true);

document.getElementById('startBtn')!.addEventListener('click', async () => {
  document.getElementById('start')!.hidden = true;
  started = true;
  await sfx.unlock();
});

function handleStep(ev: ReturnType<StageSim['step']>): void {
  if (ev.hits > 0) {
    const idx = Math.min(sim.cur, sim.layers.length - 1);
    const layer = ev.broken.length > 0 ? sim.layers[ev.broken[0].index] : sim.layers[idx];
    renderer.onHits(ev.hitXs, layer.y);
    renderer.markHit(ev.broken.length > 0 ? ev.broken[0].index : idx);
    sfx.addHits(ev.hits, 1 - layer.hp / layer.max);
  }
  if (ev.data > 0) {
    save.data += ev.data;
    save.stats.totalData += ev.data;
  }
  save.stats.crits += ev.crits;
  save.stats.doubleCrits += ev.doubleCrits;
  if (sim.balls.length > save.stats.maxBalls) save.stats.maxBalls = sim.balls.length;
  if (sim.overflow > save.stats.maxOverflow) save.stats.maxOverflow = sim.overflow;
  for (const b of ev.broken) {
    save.stats.layersBroken++;
    save.prestige.runLayers++;
    const last = b.index === sim.layers.length - 1;
    renderer.onBreak(b.y, formatBytes(b.data), last);
    sfx.breach(b.index, last);
    if (last) slowmo = 0.6; // 最後の1枚はスローで見せる
  }
  if (ev.cleared && save.missions.active) {
    onMissionClear(save.missions.active.id, save.missions.active.diff);
    renderer.onClear(formatBytes(ev.bonus));
    sfx.clear();
    sfx.alarm(0);
    endTimer = CLEAR_DELAY;
    writeSave(save);
  } else if (ev.cleared) {
    save.stats.clears++;
    if (save.depth >= save.maxDepth) save.maxDepth = save.depth + 1;
    save.prestige.bestDepth = Math.max(save.prestige.bestDepth, save.maxDepth);
    // 深度100をクリアしたら、挑戦中のプレステージミッションが終わる
    const pm = checkPMissionClear(save);
    if (pm) {
      showToast({ kind: 'PRESTIGE MISSION CLEAR', title: pm.name, body: `弱体化が解けました<br>報酬: ${pm.reward}`, sticky: true, color: '#c58bff', icon: pm.icon });
      sim.stats = currentStats(save);
      ui.refreshAll();
    }
    if (save.addons.unlocked) {
      save.addons.fragments += sim.stats.clearFragments;
      const item = rollDrop(save.addons, sim.depth, sim.stats.dropRate, Math.random, sim.stats.dropUpgrade);
      if (item) onDrop(item);
    }
    renderer.onClear(formatBytes(ev.bonus));
    sfx.clear();
    sfx.alarm(0);
    endTimer = CLEAR_DELAY;
    writeSave(save);
  }
  if (ev.failed) {
    const cause = sim.balls.length === 0 ? 'ウイルスが全滅した' : '逆探知された';
    const reason = save.missions.active ? `ミッション失敗: ${cause}`
      : save.depth > 1 ? `${cause} ／ ${save.depth - 1}F へ後退` : cause;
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
  let body = reward ? `報酬: ${reward.text}` : 'クリア済みのレベルのため、報酬はありません';
  if (reward?.addon) {
    const st = save.addons;
    const owned = st.items.some((i) => i.id === reward.addon && i.rarity === ZERO_DAY);
    if (owned) {
      body = `${ADDON_BY_ID[reward.addon].name}（ZERO-DAY）はすでに持っているため、もらえませんでした`;
    } else {
      const item = newItem(st, reward.addon, ZERO_DAY, Math.random);
      // 報酬はインベントリが満杯でも必ず受け取れるようにする
      st.items.push(item);
      noteItem(save, item);
      runAutoMerge();
    }
  }
  showToast({ kind: 'MISSION CLEAR', title: `${def.name} レベル${diff}`, body, sticky: !!reward, color: '#9fffd8', icon: def.icon });
  sim.stats = currentStats(save);
  ui.refreshAll();
}

/** ステージクリアでアドオンが落ちたとき */
function onDrop(item: AddonItem): void {
  save.stats.addonDrops++;
  noteItem(save, item);
  const def = ADDON_BY_ID[item.id];
  const result = addItem(save.addons, item);
  showToast({
    kind: 'ADD-ON DROP',
    title: `${itemName(item)} <span style="color:${RARITY_COLOR[item.rarity]}">[${RARITIES[item.rarity]}]</span>`,
    body: result === 'dismantled' ? 'インベントリがいっぱいのため、自動で分解してフラグメントにしました' : undefined,
    color: RARITY_COLOR[item.rarity],
    icon: def.icon,
  });
  runAutoMerge();
  ui.refreshAll();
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
  if (!pmCleared(save, 'manual') || !save.prestige.autoBuy) return;
  let bought = false;
  for (let k = 0; k < 200; k++) {
    let best: { id: (typeof UPGRADES)[number]['id']; cost: number } | null = null;
    for (const def of UPGRADES) {
      if (isMaxed(def, save.levels[def.id])) continue;
      const cost = costAt(def, save.levels[def.id]);
      if (!best || cost < best.cost) best = { id: def.id, cost };
    }
    if (!best || best.cost > save.data) break;
    save.data -= best.cost;
    save.levels[best.id]++;
    bought = true;
  }
  if (bought) sim.stats = currentStats(save);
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
      body: '自動で合成しました', color: RARITY_COLOR[m.rarity], icon: ADDON_BY_ID[m.id].icon,
    });
  }
}

/** 実績の達成を調べ、新しく達成したものを通知する */
function updateAchievements(): void {
  const got = checkAchievements(save);
  if (got.length === 0) return;
  for (const a of got) {
    showToast({
      kind: 'ACHIEVEMENT UNLOCKED', title: a.name, body: `${a.desc}<br>報酬: ${a.rewardText}`,
      sticky: true, color: '#ffd166',
      icon: '<path d="M7 4h10v4a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M10 17h4v4h-4z"/>',
    });
  }
  // 1行そろったときの恩恵
  for (const r of ROWS) {
    const rowIds = ACHIEVEMENTS.filter((a) => a.row === r.row).map((a) => a.id);
    if (!got.some((a) => rowIds.includes(a.id)) || !rowDone(save, r.row)) continue;
    if (r.row === 0 && !save.addons.unlocked) unlockAddons();
    if (r.row === 1 && !save.missionsUnlocked) {
      save.missionsUnlocked = true;
      showToast({ kind: 'ROW COMPLETE', title: 'ミッション解放', body: '実績の2行目をそろえました。「ミッション」タブから挑戦できます', sticky: true, color: '#9fffd8' });
    }
    if (r.row >= 2) {
      applyRowRewards();
      if (r.row === 4) runAutoMerge();
      showToast({ kind: 'ROW COMPLETE', title: r.rewardText, body: `実績の${r.row + 1}行目をそろえました`, sticky: true, color: '#9fffd8' });
    }
  }
  sfx.buy();
  sim.stats = currentStats(save);
  ui.refreshAll();
  writeSave(save);
}

/** 3行目・4行目の報酬（スロットとインベントリ）を反映する。何度呼んでもよい */
function applyRowRewards(): void {
  const st = save.addons;
  if (rowDone(save, 2) && st.equipped.length < Math.min(MAX_SLOTS, 4)) st.equipped.push(null);
  // 4行目と6行目でそれぞれ +10
  const bonus = [3, 5].filter((r) => rowDone(save, r)).length * INVENTORY_BONUS;
  st.capacity = Math.max(st.capacity, INVENTORY_CAP + bonus);
  if (rowDone(save, 6) && st.equipped.length < MAX_SLOTS) st.equipped.push(null);
  if (rowDone(save, 7)) save.prestigeUnlocked = true;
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
    kind: 'ROW COMPLETE', title: 'アドオン解放',
    body: `${ADDON_BY_ID.boost.name} <span style="color:${RARITY_COLOR[1]}">[RARE]</span> を入手しました。<br>光っている「アドオン」タブから装備できます`,
    sticky: true, color: RARITY_COLOR[1], icon: ADDON_BY_ID.boost.icon,
  });
}

let achTimer = 0;
let uiTimer = 0;
let saveTimer = 0;
app.ticker.add((ticker) => {
  const dt = Math.min(0.1, ticker.deltaMS / 1000);

  if (started) {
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
          if (sim.state === 'cleared' && save.settings.autoAdvance) save.depth++;
          // 攻略に失敗したら1つ前の深度に戻される
          if (sim.state === 'failed') save.depth = Math.max(1, save.depth - 1);
        }
        startStage();
      }
    }
    sfx.alarm(sim.state === 'running' && sim.trace > 0.75 ? (sim.trace - 0.75) / 0.25 : 0);
    sfx.update(dt);
  }

  renderer.update(sim, dt * (slowmo > 0 ? 0.5 : 1));
  ui.updateHud(sim);

  achTimer += dt;
  if (started && achTimer > 0.5) {
    achTimer = 0;
    updateAchievements();
  }
  uiTimer += dt;
  if (uiTimer > 0.2) {
    uiTimer = 0;
    if (started) autoBuy();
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
    /** 計算だけを seconds 秒ぶん早送りする */
    fastForward(seconds: number) {
      for (let i = 0; i < seconds * SIM_HZ && sim.state === 'running'; i++) handleStep(sim.step(1 / SIM_HZ));
    },
  };
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) writeSave(save);
});
