/**
 * 効果音の試聴ページ（開発用。sfx-lab.html。公開版のビルドには含まれない）。
 * 新しい合成音（sfx-synth.ts）と、今ゲームで鳴っている音を聞き比べる。
 */
import { createMaster, createSynthOut, duckHits, HitDensity, playBackdoor, playBreak, playFail, playHit, playImpact, playRushNote, type SynthOut } from './sfx-synth';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let out: SynthOut | null = null;

/** ゲームと同じ出口（音量 → コンプレッサー → リミッター）を作る */
function ensure(): { ctx: AudioContext; master: GainNode; out: SynthOut } {
  if (!ctx) {
    ctx = new AudioContext();
    master = createMaster(ctx, vol());
    out = createSynthOut(ctx, master);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { ctx, master: master!, out: out! };
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const vol = () => Number($<HTMLInputElement>('vol').value) / 100;
$<HTMLInputElement>('vol').addEventListener('input', () => {
  $('volOut').textContent = String(Math.round(vol() * 100));
  if (master && ctx) master.gain.setTargetAtTime(vol(), ctx.currentTime, 0.02);
});

// ---------- 旧: 今の衝突音（audio.ts の hitTick と同じ） ----------
function oldHit(count: number, progress: number): void {
  const { ctx, master } = ensure();
  const t = ctx.currentTime;
  const base = 330 * Math.pow(2, progress * 1.5);
  const freq = base * (1 + (Math.random() - 0.5) * 0.04);
  const v = Math.min(0.32, 0.1 + Math.log10(count + 1) * 0.1);
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(freq * 1.6, t);
  osc.frequency.exponentialRampToValueAtTime(freq, t + 0.03);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 2400 + progress * 2400;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  osc.connect(filter).connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 0.08);
}

// ---------- 1. 衝突音 ----------
const COUNTS = [1, 10, 100, 1000];
const hitProg = () => Number($<HTMLInputElement>('hitProg').value) / 100;
const hitCount = () => COUNTS[Number($<HTMLInputElement>('hitCount').value)];
$<HTMLInputElement>('hitProg').addEventListener('input', () => ($('hitProgOut').textContent = `${Math.round(hitProg() * 100)}%`));
$<HTMLInputElement>('hitCount').addEventListener('input', () => ($('hitCountOut').textContent = String(hitCount())));

// ゲームと同じように、鳴る頻度から余韻と残響の量を決める
const density = new HitDensity();
const newHit = (count: number, progress: number) => {
  const { ctx, out } = ensure();
  playHit(out, count, progress, density.next(ctx.currentTime));
};
$('hitNew').addEventListener('click', () => newHit(hitCount(), hitProg()));
$('hitOld').addEventListener('click', () => oldHit(hitCount(), hitProg()));

/** ゲームと同じ間隔（0.045秒ごと）で、削れ具合を0→100%に上げながら3秒鳴らす */
let running = 0;
function run(play: (count: number, progress: number) => void): void {
  ensure();
  const id = ++running;
  const start = performance.now();
  const tick = () => {
    if (id !== running) return;
    const p = (performance.now() - start) / 3000;
    if (p >= 1) return;
    play(hitCount(), p);
    setTimeout(tick, 45);
  };
  tick();
}
$('hitRunNew').addEventListener('click', () => run(newHit));
$('hitRunOld').addEventListener('click', () => run(oldHit));

// ---------- 2. 失敗音 ----------

/** 旧: 今のグリッチ音（audio.ts の glitch と同じ） */
function oldGlitch(ctx: AudioContext, master: AudioNode, noise: AudioBuffer, v: number): void {
  const t = ctx.currentTime;
  for (let i = 0; i < 4; i++) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 800 + Math.random() * 5000;
    bp.Q.value = 6;
    const g = ctx.createGain();
    const start = t + i * 0.035 + Math.random() * 0.01;
    g.gain.setValueAtTime(v, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + 0.03);
    src.connect(bp).connect(g).connect(master);
    src.start(start, Math.random() * 0.3, 0.04);
  }
}

/** 旧: 今の失敗音（audio.ts の fail と同じ） */
function oldFail(): void {
  const { ctx, master, out } = ensure();
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(420, t);
  osc.frequency.exponentialRampToValueAtTime(60, t + 0.9);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1200;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.28, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 1);
  osc.connect(filter).connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 1.05);
  oldGlitch(ctx, master, out.noise, 0.4);
}

$('failNew').addEventListener('click', () => playFail(ensure().out));
$('failOld').addEventListener('click', oldFail);

// ---------- WAV（ゲームと同じように鳴らす） ----------
const wavs = new Map<string, AudioBuffer>();
async function loadWav(name: string): Promise<AudioBuffer | null> {
  const { ctx } = ensure();
  if (!wavs.has(name)) {
    try {
      const res = await fetch(`audio/${name}.wav`);
      wavs.set(name, await ctx.decodeAudioData(await res.arrayBuffer()));
    } catch {
      return null;
    }
  }
  return wavs.get(name) ?? null;
}
const noWav = () => $<HTMLInputElement>('noWav').checked;
async function wav(name: string, v: number, rate: number, delay = 0, force = false): Promise<void> {
  if (!force && noWav()) return;
  const buf = await loadWav(name);
  const { ctx, master } = ensure();
  if (!buf) return;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = v;
  src.connect(g).connect(master);
  src.start(ctx.currentTime + delay);
}
// 最初の操作のときに読み込んでおく
document.addEventListener('pointerdown', () => { for (const n of ['breach', 'clear', 'coin']) void loadWav(n); }, { once: true });

/** 旧: 今の低音（audio.ts の sub と同じ） */
function oldSub(v: number): void {
  const { ctx, master } = ensure();
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(140, t);
  osc.frequency.exponentialRampToValueAtTime(38, t + 0.35);
  const g = ctx.createGain();
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 0.5);
}

// ---------- 3. 層の破壊 ----------
const brIndex = () => Number($<HTMLInputElement>('brIndex').value);
$<HTMLInputElement>('brIndex').addEventListener('input', () => ($('brIndexOut').textContent = String(brIndex() + 1)));
const breachRate = (index: number) => 1 + Math.min(index, 18) * 0.025;

// ゲームと同じように、壊れる頻度から余韻と残響の量を決める
const breakDensity = new HitDensity();
function newBreach(index: number, big: boolean): void {
  const { ctx, out } = ensure();
  playBreak(out, index, big, breakDensity.next(ctx.currentTime));
}
/** 旧: これまでの WAV の破壊音（衝突音を少し下げるところも同じ） */
function oldBreach(index: number, _big: boolean): void {
  const { out } = ensure();
  void wav('breach', 0.8, breachRate(index), 0, true);
  duckHits(out, 0.3, 0.12);
}

/** 終盤: 0.15 秒ごとに層が壊れ、そのあいだ衝突音も鳴り続ける（1ステージ分） */
function runFast(play: (index: number, big: boolean) => void): void {
  ensure();
  const id = ++running;
  const start = performance.now();
  let i = 0;
  const hit = () => {
    if (id !== running || i >= 10) return;
    newHit(1000, ((performance.now() - start) / 150) % 1);
    setTimeout(hit, 45);
  };
  const brk = () => {
    if (id !== running || i >= 10) return;
    play(i, i === 9);
    i++;
    setTimeout(brk, 150);
  };
  hit();
  setTimeout(brk, 150);
}
$('brFastNew').addEventListener('click', () => runFast(newBreach));
$('brFastOld').addEventListener('click', () => runFast(oldBreach));
$('brNew').addEventListener('click', () => newBreach(brIndex(), false));
$('brOld').addEventListener('click', () => oldBreach(brIndex(), false));
$('brBigNew').addEventListener('click', () => newBreach(brIndex(), true));
$('brBigOld').addEventListener('click', () => oldBreach(brIndex(), true));

/** 10枚の層を0.6秒ごとに順に壊す（最後は big） */
function runBreach(play: (index: number, big: boolean) => void): void {
  ensure();
  const id = ++running;
  let i = 0;
  const tick = () => {
    if (id !== running || i >= 10) return;
    play(i, i === 9);
    i++;
    setTimeout(tick, 600);
  };
  tick();
}
$('brRunNew').addEventListener('click', () => runBreach(newBreach));
$('brRunOld').addEventListener('click', () => runBreach(oldBreach));

// ---------- 4. ステージクリア ----------
$('clNew').addEventListener('click', () => {
  void wav('clear', 0.9, 1);
  void wav('coin', 0.6, 1.25, 0.25);
  playImpact(ensure().out, 1);
});
$('clOld').addEventListener('click', () => {
  void wav('clear', 0.9, 1);
  void wav('coin', 0.6, 1.25, 0.25);
  oldSub(0.7);
});

// ---------- 5. DOPA RUSH ----------
const rushCombo = () => Number($<HTMLInputElement>('rushCombo').value);
$<HTMLInputElement>('rushCombo').addEventListener('input', () => ($('rushComboOut').textContent = String(rushCombo())));
$('bdShow').addEventListener('click', () => playBackdoor(ensure().out, false));
$('bdOpen').addEventListener('click', () => playBackdoor(ensure().out, true));

// ゲーム（audio.ts）と同じく、連鎖音は 0.07 秒ごとに最新の連鎖の数で1回だけ鳴らす
const rushDensity = new HitDensity();
let rushPending = 0;
let rushLast = 0;
function queueRush(combo: number): void {
  rushPending = Math.max(rushPending, combo);
  const { ctx, out } = ensure();
  if (ctx.currentTime - rushLast < 0.07) return;
  playRushNote(out, rushPending, rushDensity.next(ctx.currentTime));
  rushPending = 0;
  rushLast = ctx.currentTime;
}
$('rushOne').addEventListener('click', () => {
  const { ctx, out } = ensure();
  playRushNote(out, rushCombo(), rushDensity.next(ctx.currentTime));
});

/** 層を breakMs ごとに perBreak 枚ずつ壊し、そのあいだ衝突音も鳴らす */
function runRush(seconds: number, breakMs: number, perBreak: number): void {
  ensure();
  const id = ++running;
  const start = performance.now();
  let combo = 0;
  const hit = () => {
    if (id !== running || performance.now() - start > seconds * 1000) return;
    newHit(1000, Math.random());
    setTimeout(hit, 45);
  };
  const brk = () => {
    if (id !== running || performance.now() - start > seconds * 1000) return;
    for (let k = 0; k < perBreak; k++) {
      combo++;
      newBreach(combo % 18, false);
      queueRush(combo);
    }
    setTimeout(brk, breakMs);
  };
  playBackdoor(ensure().out, true);
  setTimeout(() => { hit(); brk(); }, 500);
}
$('rushRun').addEventListener('click', () => runRush(6, 200, 1));
$('rushFlood').addEventListener('click', () => runRush(4, 33, 3));
