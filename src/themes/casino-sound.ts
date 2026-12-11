/**
 * カジノテーマの効果音（プリセット）。コインの「チャリン」「ジャラッ」、スロットや景品獲得の明るいチャイム。
 * 見せ場の音は lumina-sfx（casino.ts の samples）: 層の破壊とクリアは coin-pile-drop、購入は coin-counter-payout-settle。
 *
 * 音響コンセプト「コインと払い出し」。コインの「チン」は、金属の円板らしい倍音からずれた部分音（約2.3倍・3.9倍）を
 * 短く重ね、少しずらした2本目でうなりを出す。報酬感は D メジャーの明るい駆け上がりで出す。
 * ギャンブル感はあるが耳障りにしない: 高い金属音はローパスで 6〜7kHz より上を丸め、どれも短く、連続では小さく・短く
 *
 * 作り方は仕様書「効果音の作り方」のルールに合わせる
 * - 単純なビープ音にしない（矩形波の電子音にしない）: 倍音からずれた部分音・ずらした2本目・ノイズの粒を重ねる
 * - 低い衝撃は3段の音程（sound-kit の thump）
 * - 音量・余韻・ノイズ量・フィルターの周波数・音の間隔に、数%のランダムなばらつき
 * - 層の破壊・クリア・失敗・バックドアでは衝突音を一時的に下げる（ダッキング）
 * - 音量の目安は 衝突音（連打）＜ 購入・破壊・失敗 ＜ クリア
 * - 明るい音は D メジャーペンタトニック、暗い音は D マイナー
 */
import { duckHits, grain, noteHz, partial, PENTA, release, rushStep, vary, type SynthOut } from '../sfx-synth';
import { crackle, thump, voice } from './sound-kit';

/** 衝突音から残響への送り（スタンダードの 0.6 より少なく） */
const HIT_VERB = 0.25;

/**
 * コインの「チン」。基音と、金属の円板らしい倍音からずれた部分音（約2.3倍・3.9倍）、
 * 少しずらした2本目（うなり）、当たった瞬間の小さな金属の粒。戻り値は鳴り終わる時刻
 */
function ping(o: SynthOut, out: AudioNode, t: number, hz: number, level: number, decay: number): number {
  const d = vary(decay, 0.08);
  const lv = vary(level, 0.06);
  const end = partial(o, out, t, { type: 'sine', hz, level: lv, decay: d, attack: 0.001, detuneCents: (Math.random() - 0.5) * 8 });
  partial(o, out, t, { type: 'sine', hz, level: lv * 0.4, decay: d * 0.9, attack: 0.001, detuneCents: 9 });
  partial(o, out, t, { type: 'sine', hz: hz * vary(2.32, 0.01), level: lv * 0.35, decay: d * 0.55, attack: 0.001 });
  partial(o, out, t, { type: 'sine', hz: hz * vary(3.89, 0.01), level: lv * 0.15, decay: d * 0.3, attack: 0.001 });
  grain(o, out, t, { hz: vary(Math.min(5500, hz * 2.6), 0.1), q: 3, level: vary(lv * 0.25, 0.2), length: 0.004 });
  return end;
}

/** たくさんのコインがこぼれる「ジャラ」。音程の少しずつ違うコインの「チン」を、length 秒の間に不規則に並べる */
function shower(o: SynthOut, out: AudioNode, t: number, count: number, baseHz: number, level: number, length: number): number {
  let end = t;
  for (let i = 0; i < count; i++) {
    const ct = t + Math.random() * length * (0.3 + 0.7 * (i / count));
    end = Math.max(end, ping(o, out, ct, baseHz * vary(1 + Math.random() * 0.6, 0.05), level * (1 - 0.5 * (i / count)), 0.06 + Math.random() * 0.05));
  }
  return end;
}

/** 景品獲得の明るいチャイムの1音（サイン波と、オクターブ上と、5度上を少し）。戻り値は鳴り終わる時刻 */
function chime(o: SynthOut, out: AudioNode, t: number, hz: number, level: number, decay: number): number {
  const end = partial(o, out, t, { type: 'sine', hz, level: vary(level, 0.05), decay: vary(decay, 0.06), attack: 0.002, detuneCents: -4 });
  partial(o, out, t, { type: 'triangle', hz, level: vary(level * 0.35, 0.1), decay: decay * 0.6, attack: 0.002, detuneCents: 5 });
  partial(o, out, t, { type: 'sine', hz: hz * 2, level: vary(level * 0.25, 0.1), decay: decay * 0.4, attack: 0.002 });
  partial(o, out, t, { type: 'sine', hz: hz * 3, level: vary(level * 0.08, 0.1), decay: decay * 0.25, attack: 0.002 });
  return end;
}

/**
 * 衝突音（もっとも頻繁）。小さく短いコインの「チン」。
 * 今の層の削れ具合で D5〜D6 を上る（高くしすぎると連打で耳障りになるため）。数が多いほど少しだけ大きく、頻度が高いほど短く・小さく
 */
export function casinoHit(o: SynthOut, count: number, progress: number, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const p = Math.max(0, Math.min(1, progress));
  const d = Math.max(0, Math.min(1, density));
  o.hitVerb.gain.setTargetAtTime(HIT_VERB * (1 - 0.8 * d), t, 0.25);
  const hz = vary(noteHz(PENTA[Math.min(5, Math.round(p * 5))] + 12), 0.012);
  const amount = Math.min(1, 0.55 + Math.log10(count + 1) * 0.15);
  const v = voice(o, o.hit, 4500, 0.14 * amount * (1 - 0.6 * d));
  const end = ping(o, v.input, t, hz, 0.8, 0.07 * (1 - 0.5 * d));
  release(o, v.out, end);
}

/**
 * 層の破壊。コインが弾ける「ジャラッ」（lumina-sfx のコインの山の WAV に重ねる）。
 * - 小さな低い「ドッ」（3段の音程）
 * - こぼれるコインの「チン」の連なり
 * - 景品獲得のチャイム（下の層ほど音階を上る）。最後の1枚は D・A・D と駆け上がる
 * 連続して壊れるほど（density）、コインの数と音量を控えめにする
 */
export function casinoBreak(o: SynthOut, index: number, big: boolean, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const d = big ? 0 : Math.max(0, Math.min(1, density));
  const tail = 1 - 0.45 * d;
  duckHits(o, big ? 0.5 : 0.3, big ? 0.3 : 0.12, t);
  const v = voice(o, o.fx, 6000, (big ? 0.32 : 0.28) * (1 - 0.45 * d), (big ? 0.3 : 0.15) * (1 - 0.7 * d));
  let end = thump(o, v.input, t, { hz: big ? 170 : 200, endHz: big ? 60 : 75, len: (big ? 0.2 : 0.12) * tail, level: big ? 0.45 : 0.35, edgeLp: 1500, airHz: 1800 });
  end = Math.max(end, shower(o, v.input, t, big ? 8 : d > 0.5 ? 2 : 4, noteHz(24), 0.22, (big ? 0.22 : 0.1) * tail));
  const step = PENTA[Math.min(7, Math.floor(Math.min(index, 18) / 2.5))];
  const notes = big ? [step, step + 7, step + 12] : [step];
  notes.forEach((semi, i) => {
    end = Math.max(end, chime(o, v.input, t + vary(0.02 + i * 0.05, 0.1), noteHz(semi + 12), 0.4, (big ? 0.35 : 0.18) * tail));
  });
  release(o, v.out, end);
}

/**
 * ステージクリア（weight 0〜1）。lumina-sfx のコインの山の WAV（audio/casino-clear.wav）に重ねる。
 * 低い「ドッ」（3段の音程）と、スロットの払い出しのような速い駆け上がり（D・F#・A・D・F#・A・D）、
 * 頂点で和音（D・A・D・F#）が開き、コインがしばらくこぼれ続ける
 */
export function casinoImpact(o: SynthOut, weight: number, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const w = Math.max(0, Math.min(1, weight));
  duckHits(o, 0.3 + 0.2 * w, 0.4 + 0.2 * w, t);
  const v = voice(o, o.fx, 6500, 0.34 * (0.6 + 0.4 * w), 0.3);
  let end = thump(o, v.input, t, { hz: 135 - 10 * w, endHz: 42, len: 0.35 + 0.15 * w, level: 0.75, edgeLp: 1000, airHz: 1200 });
  let nt = t + 0.03;
  [0, 4, 7, 12, 16, 19, 24].forEach((semi) => {
    end = Math.max(end, chime(o, v.input, nt, noteHz(semi + 12), 0.22, 0.12));
    nt += vary(0.04, 0.08);
  });
  [0, 7, 12, 16].forEach((semi, i) => {
    end = Math.max(end, chime(o, v.input, nt + i * 0.01, noteHz(semi + 12), 0.18, 0.7 + 0.3 * w));
  });
  end = Math.max(end, shower(o, v.input, nt, 10, noteHz(24), 0.16, 0.5));
  release(o, v.out, end);
}

/**
 * 失敗。はずれの「ジャン…」。D マイナー（A・F・D）でチャイムが下り、低い「ドッ」（3段の音程）と、
 * 床に落ちる低めのコインが少しだけ
 */
export function casinoFail(o: SynthOut, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  duckHits(o, 0.6, 0.9, t);
  const v = voice(o, o.fx, 3500, 0.34, 0.25);
  let end = thump(o, v.input, t, { hz: 115, endHz: 38, len: 0.55, level: 0.75, edgeLp: 800, airHz: 900 });
  let nt = t + 0.02;
  [-3, -7, -12].forEach((semi) => {
    end = Math.max(end, chime(o, v.input, nt, noteHz(semi), 0.45, 0.45));
    nt += vary(0.15, 0.08);
  });
  end = Math.max(end, shower(o, v.input, t + 0.12, 3, noteHz(7), 0.15, 0.35));
  release(o, v.out, end);
}

/** DOPA RUSH の連鎖音。スタンダードと同じ音階の流れのチャイムと、小さなコインの「チン」 */
export function casinoRushNote(o: SynthOut, combo: number, density = 0, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const d = Math.max(0, Math.min(1, density));
  const v = voice(o, o.fx, 6000, 0.24 * (1 - 0.45 * d), 0.2 * (1 - 0.7 * d));
  let end = chime(o, v.input, t, noteHz(rushStep(combo)), 0.55, 0.16 * (1 - 0.5 * d));
  end = Math.max(end, ping(o, v.input, t + 0.012, noteHz(rushStep(combo) + 12), 0.15, 0.05));
  release(o, v.out, end);
}

/**
 * バックドア。現れたら「チャリン」と小さく2回（衝突音を少しだけ下げる）。
 * 開いたら、スロットのリールが回るような「カラカラ」が速くなっていき、頂点で低い「ドッ」と和音（D・A・D・F#）、コインがこぼれる
 */
export function casinoBackdoor(o: SynthOut, open: boolean, at?: number): void {
  const { ctx } = o;
  const t = at ?? ctx.currentTime + 0.005;
  const v = voice(o, o.fx, open ? 6500 : 5500, open ? 0.36 : 0.22, open ? 0.3 : 0.2);
  let end: number;
  if (!open) {
    duckHits(o, 0.25, 0.3, t);
    end = ping(o, v.input, t, noteHz(19), 0.6, 0.1);
    end = Math.max(end, ping(o, v.input, t + vary(0.1, 0.08), noteHz(24), 0.55, 0.12));
  } else {
    duckHits(o, 0.55, 0.6, t);
    // リールの「カラカラ」（細かい粒）と、間隔が 0.06秒 から少しずつ詰まりながら上っていくコインの「チン」
    end = crackle(o, v.input, t, { count: 12, level: 0.3, lo: 1800, hi: 2600, q: 5, gap: [0.022, 0.034], length: 0.006 });
    let nt = t;
    [0, 4, 7, 12, 16, 19].forEach((semi, i) => {
      end = Math.max(end, ping(o, v.input, nt, noteHz(semi + 12), 0.2, 0.05));
      nt += vary(0.06 - i * 0.006, 0.08);
    });
    const peak = t + 0.34;
    end = Math.max(end, thump(o, v.input, peak, { hz: 150, endHz: 50, len: 0.3, level: 0.6, edgeLp: 1000, airHz: 1200 }));
    [0, 7, 12, 16].forEach((semi, i) => {
      end = Math.max(end, chime(o, v.input, peak + i * 0.012, noteHz(semi + 12), 0.2, 0.6));
    });
    end = Math.max(end, shower(o, v.input, peak, 6, noteHz(24), 0.14, 0.3));
  }
  release(o, v.out, end);
}
