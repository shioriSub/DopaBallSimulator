/**
 * ASMR（木目）テーマの効果音。乾いた木を叩く「コッ」、木が割れる「バキッ」、木琴（マリンバ）のやわらかい音。
 * 見せ場の音（層の破壊・クリア・購入）は lumina-sfx の木の WAV を使い（asmr.ts の samples）、ここの合成音を重ねる。
 *
 * 作り方は仕様書「効果音の作り方」のルールに合わせる（音響コンセプトだけが「データの結晶」から「木」に変わる）
 * - 複数のオシレーターとノイズを重ね、音量と音程のエンベロープを細かく作る（単純なビープ音にしない）
 * - 低い衝撃は3段の音程（thumpPitch: 一瞬高い芯 → 素早く沈む胴 → ゆっくり落ち着く余韻）
 * - 音量・余韻・ノイズ量・フィルターの周波数・音の間隔に、数%のランダムなばらつき
 * - 層の破壊・クリア・失敗・バックドアでは衝突音を一時的に下げる（ダッキング）
 * - 音量の目安は 衝突音（連打）＜ 購入・破壊・失敗 ＜ クリア
 * - 明るい音は D メジャーペンタトニック、暗い音は D マイナー
 *
 * 長く聞いても疲れにくいように
 * - どの音もローパスで高い音を丸める（2〜3kHz より上はほとんど出さない）
 * - 立ち上がりをほんの少しだけ遅くして（2〜5ms）、耳に刺さるアタックを避ける
 * - 残響はごく少なく（乾いた木の質感にする。スタンダードの「小さな金属の部屋」が金属的に聞こえないように）
 * - 衝突の音程の幅は1オクターブまで（高くなりすぎない）
 * - 連打・連続破壊では、スタンダードと同じように頻度（density）で余韻と音量を下げる
 */
import { duckHits, grain, noteHz, partial, PENTA, release, rushStep, vary, type SynthOut } from '../sfx-synth';
import { crackle, thump, voice } from './sound-kit';

/** 衝突音から残響への送り（スタンダードの 0.6 よりずっと少なく） */
const HIT_VERB = 0.04;

/**
 * 木を軽く叩く「コトッ」。少し上から落ちる短い音程（「ポコッ」の丸み）、
 * 中が空洞のような2つ目の響き（約2.3倍）、胴の低い鳴り、ばちが当たる小さな粒。
 * length で余韻の長さを変える。戻り値は鳴り終わる時刻
 */
function knock(o: SynthOut, out: AudioNode, t: number, hz: number, level: number, length = 1): number {
  const decay = vary(0.07 * length, 0.08);
  const end = partial(o, out, t, { type: 'sine', hz, level: vary(level, 0.05), decay, attack: 0.003, pitchFrom: vary(1.08, 0.02), glide: 0.018 });
  partial(o, out, t, { type: 'sine', hz: hz * 2.32, level: vary(level * 0.28, 0.1), decay: decay * 0.43, attack: 0.002 });
  partial(o, out, t, { type: 'triangle', hz: hz * 0.5, level: vary(level * 0.3, 0.1), decay: decay * 0.7, attack: 0.004 });
  grain(o, out, t, { hz: vary(Math.min(2600, hz * 2.8), 0.08), q: 2.5, level: vary(level * 0.4, 0.15), length: vary(0.007, 0.15) });
  return end;
}

/** 低い木の「コトン」（低い衝撃。3段の音程）。戻り値は鳴り終わる時刻 */
function woodThump(o: SynthOut, out: AudioNode, t: number, hz: number, endHz: number, len: number, level: number): number {
  return thump(o, out, t, { hz, endHz, len, level, edgeLp: 900, airHz: 700 });
}

/** 木琴の1音（基音と、マリンバらしい約4倍の部分音。高い倍音は入れない）。戻り値は鳴り終わる時刻 */
function woodNote(o: SynthOut, out: AudioNode, t: number, hz: number, level: number, decay: number): number {
  const d = vary(decay, 0.06);
  const end = partial(o, out, t, { type: 'sine', hz, level: vary(level, 0.05), decay: d, attack: 0.003, pitchFrom: 1.01, glide: 0.01, detuneCents: (Math.random() - 0.5) * 6 });
  partial(o, out, t, { type: 'sine', hz: hz * 3.93, level: vary(level * 0.16, 0.1), decay: d * 0.2, attack: 0.002 });
  // ばちが当たる、やわらかい「トッ」
  grain(o, out, t, { hz: vary(Math.min(2400, hz * 3), 0.08), q: 1.2, level: vary(level * 0.3, 0.15), length: vary(0.008, 0.15) });
  return end;
}

/**
 * 乾いた木の「カッ」「コッ」（衝突音）。響きを短く切り、叩いた瞬間の粒（ノイズ）の割合を増やす。
 * - 本体: サイン波をごく短く（余韻 約30ms）。音程の滑り込みは小さく、丸みより硬さを出す
 * - 木の板の2つ目の響き（約2.3倍）は、さらに短く
 * - 胴の低い鳴りは入れない（ボワッとした湿った響きにしないため）
 * length で余韻の長さを変える。戻り値は鳴り終わる時刻
 */
function dryTap(o: SynthOut, out: AudioNode, t: number, hz: number, level: number, length = 1): number {
  const decay = vary(0.035 * length, 0.08);
  const end = partial(o, out, t, { type: 'sine', hz, level: vary(level, 0.05), decay, attack: 0.002, pitchFrom: vary(1.03, 0.01), glide: 0.008 });
  partial(o, out, t, { type: 'sine', hz: hz * 2.32, level: vary(level * 0.25, 0.1), decay: decay * 0.4, attack: 0.0015 });
  grain(o, out, t, { hz: vary(Math.min(2200, hz * 3.2), 0.08), q: 1.8, level: vary(level * 0.6, 0.15), length: vary(0.006, 0.15) });
  return end;
}

/** 木の繊維がちぎれる「パキパキ」（層の破壊の WAV に重ねる、ごく小さな合成の割れ目）。戻り値は鳴り終わる時刻 */
function woodCrackle(o: SynthOut, out: AudioNode, t: number, count: number, level: number): number {
  return crackle(o, out, t, { count, level, lo: 1400, hi: 2300, q: 3, gap: [0.004, 0.013] });
}

/**
 * 衝突音（もっとも頻繁）。乾いた短い「コッ」。残響はほとんど送らない。
 * 今の層の削れ具合で F#4〜F#5 の間を上る（低め。1オクターブの幅）。
 * 数が多いほど少しだけ大きく、頻度が高いほど短く小さく
 */
export function asmrHit(o: SynthOut, count: number, progress: number, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const p = Math.max(0, Math.min(1, progress));
  const d = Math.max(0, Math.min(1, density));
  o.hitVerb.gain.setTargetAtTime(HIT_VERB * (1 - 0.8 * d), t, 0.25);
  const hz = vary(noteHz(PENTA[2 + Math.min(5, Math.round(p * 5))]), 0.015);
  const amount = Math.min(1, 0.55 + Math.log10(count + 1) * 0.15);
  const v = voice(o, o.hit, 1800 + p * 400, 0.26 * amount * (1 - 0.6 * d));
  const end = dryTap(o, v.input, t, hz, 0.8, 1 - 0.4 * d);
  release(o, v.out, end);
}

/**
 * 層の破壊の合成音。木が割れる「バキッ」の本体は lumina-sfx の WAV（audio/asmr-break.wav。audio.ts で重ねる）で、
 * ここではその下支えをする:
 * - 低い「ドッ」（3段の音程）で板の重さ
 * - 繊維がちぎれる小さな「パキパキ」
 * - 乾いた木の音で、下の層ほど音階を上る（最後の1枚は D・A・D をすばやく）
 * - そのあと木くずが「ぱらぱら」と落ちる
 * 連続して壊れるほど（density）、余韻と音量を控えめにする
 */
export function asmrBreak(o: SynthOut, index: number, big: boolean, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const d = big ? 0 : Math.max(0, Math.min(1, density));
  const tail = 1 - 0.45 * d;
  duckHits(o, big ? 0.45 : 0.3, big ? 0.3 : 0.12, t);
  const v = voice(o, o.fx, big ? 2800 : 2500, (big ? 0.28 : 0.24) * (1 - 0.4 * d), (big ? 0.12 : 0.06) * (1 - 0.7 * d));

  let end = woodThump(o, v.input, t, big ? 160 : 190, big ? 55 : 70, (big ? 0.26 : 0.16) * tail, big ? 0.8 : 0.65);
  end = Math.max(end, woodCrackle(o, v.input, t, big ? 7 : 4, 0.5));
  const step = PENTA[Math.min(7, Math.floor(Math.min(index, 18) / 2.5))];
  const notes = big ? [step, step + 7, step + 12] : [step];
  notes.forEach((semi, i) => {
    end = Math.max(end, dryTap(o, v.input, t + vary(0.01 + i * 0.045, 0.08), noteHz(semi + 7), big ? 0.5 : 0.45, (big ? 2.2 : 1.6) * tail));
  });
  // 木くず: 高めの小さな「コッ」が、間をあけて小さくなっていく
  const n = big ? 7 : 4;
  let ct = t + 0.06;
  for (let i = 0; i < n; i++) {
    ct += (0.04 + Math.random() * 0.035) * tail;
    end = Math.max(end, dryTap(o, v.input, ct, vary(800 + Math.random() * 600, 0.1), (big ? 0.24 : 0.2) * (1 - i / (n + 1)), 0.8));
  }
  release(o, v.out, end);
}

/**
 * ステージクリア（weight 0〜1）。lumina-sfx の木の WAV（audio/asmr-clear.wav）に重ねる。
 * 低い「コトン」（3段の音程）から、木琴が D・F#・A・D・F# ところころ上る
 */
export function asmrImpact(o: SynthOut, weight: number, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const w = Math.max(0, Math.min(1, weight));
  duckHits(o, 0.3 + 0.2 * w, 0.4 + 0.2 * w, t);
  const v = voice(o, o.fx, 2800, 0.46 * (0.6 + 0.4 * w), 0.22);
  let end = woodThump(o, v.input, t, 140 - 10 * w, 45, 0.35 + 0.15 * w, 0.75);
  let nt = t + 0.06;
  [0, 4, 7, 12, 16].forEach((semi, i) => {
    end = Math.max(end, woodNote(o, v.input, nt, noteHz(semi), 0.34 - i * 0.025, 0.6 + i * 0.08));
    nt += vary(0.085, 0.08);
  });
  release(o, v.out, end);
}

/** 失敗。こもった低い「コトン」（3段の音程）のあと、木琴が A・F・D（D マイナー）とゆっくり下りる */
export function asmrFail(o: SynthOut, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  duckHits(o, 0.5, 0.8, t);
  const v = voice(o, o.fx, 1600, 0.45, 0.18);
  let end = woodThump(o, v.input, t, 115, 40, 0.55, 0.8);
  let nt = t + 0.14;
  [-5, -9, -12].forEach((semi) => {
    end = Math.max(end, woodNote(o, v.input, nt, noteHz(semi), 0.4, 0.75));
    nt += vary(0.24, 0.08);
  });
  release(o, v.out, end);
}

/** DOPA RUSH の連鎖音。スタンダードと同じ音階の流れを1オクターブ下の木琴で（高くなりすぎない） */
export function asmrRushNote(o: SynthOut, combo: number, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const d = Math.max(0, Math.min(1, density));
  const v = voice(o, o.fx, 2200 + Math.min(combo, 20) * 30, 0.3 * (1 - 0.4 * d), 0.12 * (1 - 0.7 * d));
  const end = woodNote(o, v.input, t, noteHz(rushStep(combo) - 12), 0.5, 0.28 * (1 - 0.5 * d));
  release(o, v.out, end);
}

/**
 * バックドア。現れたら「コンコン」とノック（衝突音を少しだけ下げる）、
 * 開いたらノックのあと木琴がさらさらと上る（衝突音を下げる。クリアに次ぐ大きさ）
 */
export function asmrBackdoor(o: SynthOut, open: boolean, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const v = voice(o, o.fx, 2200, open ? 0.45 : 0.3, 0.15);
  let end: number;
  if (!open) {
    duckHits(o, 0.25, 0.3, t);
    end = knock(o, v.input, t, vary(320, 0.03), 0.8, 1.4);
    end = Math.max(end, knock(o, v.input, t + vary(0.16, 0.08), vary(300, 0.03), 0.7, 1.4));
  } else {
    duckHits(o, 0.55, 0.6, t);
    end = woodThump(o, v.input, t, 180, 65, 0.22, 0.55);
    end = Math.max(end, knock(o, v.input, t, vary(260, 0.03), 0.7, 1.6));
    let nt = t + 0.08;
    [0, 2, 4, 7, 9, 12, 14].forEach((semi) => {
      end = Math.max(end, woodNote(o, v.input, nt, noteHz(semi + 12), 0.24, 0.35));
      nt += vary(0.05, 0.08);
    });
  }
  release(o, v.out, end);
}
