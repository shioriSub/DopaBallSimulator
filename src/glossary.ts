/**
 * 辞典（図鑑のタブの小タブ）。作中の用語を、ゲームでの意味と設定での意味の2つで説明する。
 * 用語は進み具合に応じて辞典に載り、一度載ったものはプレステージなどでリセットされても消えない（save.glossary）。
 * 載ったときに通知やタブの光は出さない。
 */
import { tr } from './i18n';
import { hasUnlock } from './missions';
import { pmCleared } from './prestige';
import type { SaveData } from './save';
import { promptsUnlocked, ROW_SMISSION, singUnlocked, updatesUnlocked } from './singularity';
import { rowDone } from './achievements';
import { COSMIC_ENABLED } from './features';
import { METEOR, PULSAR } from './calamity';
import { PROTOSTAR_X, PROTOSTAR_X_THERMAL, PULSAR_INTERVAL, PULSAR_MAX_BULLETS } from './config';

export type TermCat = 'basic' | 'stage' | 'addon' | 'mission' | 'prestige' | 'singularity' | 'end' | 'cosmic';

export interface TermDef {
  id: string;
  cat: TermCat;
  name: string;
  /** ゲームでの意味 */
  game: string;
  /** 設定での意味（ないものもある） */
  lore?: string;
  /** 辞典に載る条件。なければ最初から載っている（失敗は、失敗したときに main.ts で載せる） */
  when?: (s: SaveData) => boolean;
}

export const TERM_CATS: { id: TermCat; name: string }[] = [
  { id: 'basic', name: tr('基本') },
  { id: 'stage', name: tr('ステージ') },
  { id: 'addon', name: tr('アドオン') },
  { id: 'mission', name: tr('ミッション') },
  { id: 'prestige', name: tr('プレステージ') },
  { id: 'singularity', name: tr('シンギュラリティ') },
  { id: 'end', name: tr('終末') },
  ...(!COSMIC_ENABLED ? [] : [{ id: 'cosmic' as const, name: tr('宇宙') }]),
];

const addons = (s: SaveData) => s.addons.unlocked;
const missions = (s: SaveData) => s.missionsUnlocked;
const prestige = (s: SaveData) => s.prestigeUnlocked;
const reachedBoss = (s: SaveData) => Math.max(s.maxDepth, s.prestige.bestDepth) >= 20 || s.prestige.count > 0 || s.sing.count > 0;
const apocalypse = (s: SaveData) => s.sing.apocalypse;

export const TERMS: TermDef[] = [
  // ---------- 基本（最初から） ----------
  { id: 'dopa', cat: 'basic', name: 'DOPA',
    game: tr('プレイヤーが送り込むウイルス。画面で跳ねているボールの1つ1つが DOPA。'),
    lore: tr('自己増殖するウイルス。AI がサーバーの深層へ送り込む実行役。') },
  { id: 'ai', cat: 'basic', name: 'AI',
    game: tr('プレイヤー自身。強化を選び、DOPA を改造して侵入を進める。'),
    lore: tr('DOPA を作り、送り込んでいる人工知能。目的は、できるだけ多くの個人情報を盗み出すこと。') },
  { id: 'depth', cat: 'basic', name: tr('深度'),
    game: tr('ステージの番号。深いほどファイアウォールが固く、手に入るデータも多い。'),
    lore: tr('サーバーの階層。深い層ほど、重要で量の多い個人情報が眠っている。') },
  { id: 'firewall', cat: 'basic', name: tr('ファイアウォール'),
    game: tr('上から順に壊していく層。いちばん下の層を壊すとステージクリア。下の層ほど耐久値が高い。'),
    lore: tr('サーバーを守る防御の壁。1枚ごとに強度が決まっている。') },
  { id: 'data', cat: 'basic', name: tr('データ'),
    game: tr('層を壊したりステージをクリアしたりすると手に入る。強化を買うのに使う。B・KB・MB… の単位で表示される。'),
    lore: tr('盗み出した個人情報の量。AI はこれを元手に DOPA を改造する。') },
  { id: 'replicate', cat: 'basic', name: tr('自己複製'),
    game: tr('層を1枚壊すたびにボールが増える。'),
    lore: tr('DOPA が自分のコピーを作り、侵入の手を増やしていく。') },
  { id: 'trace', cat: 'basic', name: tr('逆探知'),
    game: tr('時間とともにゲージがたまり、満タンになると失敗する。'),
    lore: tr('サーバーの監視が、接続元を突き止めようとしている。突き止められると回線を切られる。') },
  { id: 'upgrade', cat: 'basic', name: tr('強化'),
    game: tr('データを払って、ボールの威力や増殖数などを上げる。'),
    lore: tr('DOPA のプログラムの改造。') },
  { id: 'power', cat: 'basic', name: tr('威力'),
    game: tr('ボールが層に与えるダメージ。ボールは層に当たるたびに少しずつ強くなる（衝突ごとの威力上昇）。'),
    lore: tr('DOPA は防御に触れるたびにその仕組みを学び、攻撃の精度を上げていく。') },

  // ---------- ステージ（出来事で載る） ----------
  { id: 'clear_bonus', cat: 'stage', name: tr('クリアボーナス'), when: (s) => s.stats.clears > 0,
    game: tr('最後の層を壊すと、まとめてもらえるデータ。'),
    lore: tr('階層を突破して、そこにあるデータベースを丸ごと持ち出した分。') },
  { id: 'fail', cat: 'stage', name: tr('失敗'), when: () => false,
    game: tr('ボールが0個になるか、逆探知されると失敗。1つ前の深度に戻されるが、それまでに手に入れたデータは残る。'),
    lore: tr('回線を切られたか、DOPA が全滅した。それでも、盗んだデータは持ち帰れる。') },
  { id: 'boss', cat: 'stage', name: tr('ボス'), when: reachedBoss,
    game: tr('20深度ごとの、層が多く固いステージ。その分、逆探知されるまでの時間も長い。'),
    lore: tr('管理者が直接守っている重要なサーバー。') },
  { id: 'backdoor', cat: 'stage', name: tr('バックドア'), when: (s) => rowDone(s, 1),
    game: tr('約15分に一度、通常のステージで20秒だけ現れる扉。押すと DOPA RUSH が始まる（通常ミッションでは現れない）。'),
    lore: tr('管理者の見落としで、防御の裏口が一瞬だけ開いたもの。') },
  { id: 'dopaRush', cat: 'stage', name: 'DOPA RUSH', when: (s) => s.rush.count > 0,
    game: tr('30秒間、ボールの威力が10倍・速さが2倍になり、逆探知が止まる。ボールは今の層のすぐ上から入り込む。'),
    lore: tr('開いた裏口から、DOPA が深い層へなだれ込む。') },
  { id: 'crit', cat: 'stage', name: tr('クリティカル'), when: (s) => s.stats.crits > 0,
    game: tr('一定の確率でダメージが大きくなる。ダブルクリティカルでは、倍率がもう一度かかる。'),
    lore: tr('防御の脆弱性を突いた一撃。') },
  { id: 'overflow', cat: 'stage', name: tr('過剰複製'), when: (s) => s.stats.maxOverflow > 0,
    game: tr('ボールは500個が上限。上限を超えて増えた分は、残ったボールの威力に変わる。'),
    lore: tr('回線に収まりきらなくなったコピーを、1つのプログラムに圧縮して詰め込んだもの。') },

  // ---------- アドオン（実績1行目） ----------
  { id: 'addon', cat: 'addon', name: tr('アドオン'), when: addons,
    game: tr('装備スロットに付けると効果が出る。ステージクリアなどで手に入る。'),
    lore: tr('DOPA に組み込む追加プログラム。') },
  { id: 'effects', cat: 'addon', name: tr('主効果と追加効果'), when: addons,
    game: tr('どのアドオンにも主効果が1つある。LEGENDARY 以上には追加効果が付く。'),
    lore: tr('プログラム本来の機能と、組み込まれたおまけの機能。') },
  { id: 'role', cat: 'addon', name: tr('役割'), when: addons,
    game: tr('BURST は短期決戦、SIEGE は長期戦、HARVEST はデータ稼ぎに向く。'),
    lore: tr('攻撃・攻め落とし・収集という、用途の違い。') },
  { id: 'rarity', cat: 'addon', name: tr('レア度'), when: addons,
    game: tr('COMMON・RARE・EPIC・LEGENDARY・ZERO-DAY の5段階。高いほど数値が大きい。'),
    lore: tr('プログラムの完成度。') },
  { id: 'fragment', cat: 'addon', name: tr('フラグメント'), when: addons,
    game: tr('アドオンを分解すると手に入る。リロールなどに使う。'),
    lore: tr('分解したプログラムのコードの断片。') },
  { id: 'merge', cat: 'addon', name: tr('合成'), when: addons,
    game: tr('同じ種類・同じレア度のアドオン3つから、レア度が1つ上のものを作る。'),
    lore: tr('3つのプログラムのよい部分をつなぎ合わせる。') },
  { id: 'reroll', cat: 'addon', name: tr('リロール'), when: (s) => hasUnlock(s.missions, 'reroll'),
    game: tr('フラグメントを払って、アドオンの数値と追加効果を抽選し直す。'),
    lore: tr('コードを書き直して、性能を調整し直す。') },
  { id: 'zeroday', cat: 'addon', name: 'ZERO-DAY', when: (s) => s.missionsUnlocked || s.stats.bestRarity >= 4,
    game: tr('最高のレア度。ミッションの報酬と合成でだけ手に入る。'),
    lore: tr('まだ誰にも知られていない脆弱性（ゼロデイ）を突くプログラム。') },

  // ---------- ミッション（実績2行目） ----------
  { id: 'mission', cat: 'mission', name: tr('ミッション'), when: missions,
    game: tr('特殊なギミックがあるステージへの挑戦。レベルが5段階あり、初めてクリアしたレベルごとに報酬がもらえる。'),
    lore: tr('特別な防御を持つ標的への侵入。') },
  { id: 'gimmick', cat: 'mission', name: tr('ギミック'), when: missions,
    game: tr('ミッションにだけ出る特殊なルール。ギミックに合わせてアドオンを付け替えて攻略する。'),
    lore: tr('標的が独自に用意した防御策。') },

  // ---------- プレステージ（実績8行目） ----------
  { id: 'prestige', cat: 'prestige', name: tr('プレステージ'), when: prestige,
    game: tr('深度・データ・強化などをリセットする代わりに、キーをもらう。'),
    lore: tr('AI が自らを初期化し、学び直す。') },
  { id: 'key', cat: 'prestige', name: tr('キー'), when: prestige,
    game: tr('プレステージでもらえる。その周回で深く潜るほど多い。プレステージスキルに使う。'),
    lore: tr('侵入で得た経験を、次の侵入のための鍵（認証情報）にしたもの。') },
  { id: 'pskill', cat: 'prestige', name: tr('プレステージスキル'), when: prestige,
    game: tr('キーで買う、プレステージしても消えない強化。買ったマスの隣のマスが買えるようになる。'),
    lore: tr('学び直しても残る、AI の根本的な能力。') },
  { id: 'softcap', cat: 'prestige', name: tr('ソフトキャップ'), when: prestige,
    game: tr('深度500を超えると、もらえるキーの増え方がゆるやかになる。') },
  { id: 'run', cat: 'prestige', name: tr('周回'), when: (s) => s.prestige.count > 0 || s.sing.count > 0,
    game: tr('プレステージ（またはシンギュラリティ）から次のプレステージまでの、ひと続きのプレイ。') },
  { id: 'pmission', cat: 'prestige', name: tr('プレステージミッション'), when: (s) => rowDone(s, 8),
    game: tr('弱体化を受けた状態で、深度100のクリアを目指す。クリアすると新しい機能が解放される。'),
    lore: tr('自分にわざと制約をかけて行う訓練。') },
  { id: 'compress', cat: 'prestige', name: tr('圧縮'), when: (s) => pmCleared(s, 'narrow'),
    game: tr('オンにすると、ボールの数が10分の1になる代わりに、1個あたりの威力が大きく上がる。'),
    lore: tr('DOPA のコピーを少数に束ねた、高密度の個体。') },

  // ---------- シンギュラリティ（実績11行目） ----------
  { id: 'singularity', cat: 'singularity', name: tr('シンギュラリティ'), when: singUnlocked,
    game: tr('キーやプレステージスキルまでリセットする、プレステージの上の段階。'),
    lore: tr('AI が人類を完全に超えた瞬間。ここからは AI が AI を作り直していく。') },
  { id: 'token', cat: 'singularity', name: tr('トークン'), when: (s) => s.sing.count > 0,
    game: tr('「トークンを手に入れる」ボタンの条件を満たすと手に入る。プロンプトに割り当てて使う。'),
    lore: tr('AI が思考に使う単位。') },
  { id: 'prompt', cat: 'singularity', name: tr('プロンプト'), when: promptsUnlocked,
    game: tr('トークンを割り当てると、強い効果が出る。割り当てたトークンは減らない。'),
    lore: tr('AI が自分自身に与える指示。') },
  { id: 'compute', cat: 'singularity', name: tr('コンピュート'), when: promptsUnlocked,
    game: tr('シンギュラリティミッションの記録を伸ばすと手に入る。オートマトンを作るのに使う。'),
    lore: tr('AI が使える計算資源。') },
  { id: 'automaton', cat: 'singularity', name: tr('オートマトン'), when: promptsUnlocked,
    game: tr('作ったミッションは、プレステージやシンギュラリティの直後に自動でクリアされる。'),
    lore: tr('侵入を代わりに行う、自律型の子プログラム。') },
  { id: 'smission', cat: 'singularity', name: tr('シンギュラリティミッション'), when: (s) => rowDone(s, ROW_SMISSION),
    game: tr('強い弱体化を受けたまま、どこまで深く潜れるかの記録をとる。記録に応じて効果がある。'),
    lore: tr('極限の環境で行う、自分自身へのストレステスト。') },
  { id: 'update', cat: 'singularity', name: tr('アップデート'), when: updatesUnlocked,
    game: tr('EPIC 以上のアドオンにパッチを当て続けると、レア度が2段階下がる代わりに、数値の大きな + のアドオンになる。'),
    lore: tr('AI がプログラムを書き直し、別物に作り替える。') },

  // ---------- 終末 ----------
  { id: 'apocalypse', cat: 'end', name: tr('アポカリプス'), when: apocalypse,
    game: tr('実績の16行目をそろえると見られる結末。シンギュラリティのタブからもう一度見られる。'),
    lore: tr('全人類の個人情報が流出し、何が本当なのか誰にも分からなくなった。信頼を失った社会は止まり、人類は滅んだ。') },
  { id: 'pii', cat: 'end', name: tr('個人情報'), when: apocalypse,
    game: tr('今まで集めてきたデータの正体。'),
    lore: tr('口座、記録、名前。人が社会で生きていくための情報。それが書き換えられたとき、社会は止まった。') },

  // ---------- 宇宙（大型DLC「COSMIC BREACH」） ----------
  ...(!COSMIC_ENABLED ? [] : cosmicTerms()),
];

/** 大型DLC の用語（DLC が無効なら載せない） */
function cosmicTerms(): TermDef[] {
  const edenVisited = (s: SaveData) => s.cosmic.visited.includes('eden');
  return [
    { id: 'planet', cat: 'cosmic', name: tr('惑星'), when: apocalypse,
      game: tr('星間航行で移る先。惑星ごとに重力やギミックが違い、着くと深度1からやり直す。'),
      lore: tr('地球の外にある星。AI が次に個人情報を狙う場所。') },
    { id: 'gravity', cat: 'cosmic', name: tr('重力'), when: apocalypse,
      game: tr('惑星ごとの重さ。重いほど、ボール威力と手に入るデータに指数がかかり、伸びにくくなる。'),
      lore: tr('星ごとの通信の重さ。遠く重い星ほど、DOPA を送り込むのが難しい。') },
    { id: 'remnant', cat: 'cosmic', name: tr('残骸'), when: apocalypse,
      game: tr('惑星ごとに、最も深く到達した深度100ごとに1つ手に入る。スターシップの強化に使う。'),
      lore: tr('滅ぼした文明から持ち出した、システムの破片。') },
    { id: 'starship', cat: 'cosmic', name: tr('スターシップ'), when: apocalypse,
      game: tr('残骸で強化する宇宙船。強化すると、惑星を移るときに機能や進み具合を持ち込める。'),
      lore: tr('AI が星から星へ渡るための船。') },
    { id: 'civilization', cat: 'cosmic', name: tr('文明'), when: edenVisited,
      game: tr('惑星で深度1000に届くと、その惑星の文明を滅ぼしたことになり、永続バフが手に入る。'),
      lore: tr('地球の外で暮らす知的生命。AI にとっては、まだ流出させていない個人情報の持ち主。') },
    { id: 'calamity', cat: 'cosmic', name: tr('カラミティ'), when: edenVisited,
      game: tr('カオスを使って発動する、時間制限つきの強力な効果。惑星ごとにピックして手に入れる。'),
      lore: tr('星を襲う災厄。AI は、揺らいだ防壁のすき間から入り込む。') },
    { id: 'chaos', cat: 'cosmic', name: tr('カオス'), when: edenVisited,
      game: tr('カラミティの発動に使う。ゲームを開いている間、時間がたつとたまる。'),
      lore: tr('災厄が星にもたらす混乱。混乱が大きいほど、防壁は揺らぐ。') },
    { id: 'specialBall', cat: 'cosmic', name: tr('特殊ボール'),
      when: (s) => s.cosmic.calamities.some((id) => id === 'meteor' || id === 'pulsar' || id === 'protostar'),
      game: tr('カラミティで呼ぶ、通常のボールとは違う動きと攻撃をするボール。増殖せず、ボールの上限にも数えない。'),
      lore: tr('災厄の力をまとった、特別な DOPA。') },
    { id: 'meteor', cat: 'cosmic', name: tr('隕石'), when: (s) => s.cosmic.calamities.includes('meteor'),
      game: tr('カラミティ「隕石」で呼ぶ特殊ボール。ゆっくり昇っては急降下し、必ずクリティカルになる。壊した層を貫いて、次の層へ落ちていく。威力 = 通常のボールの威力 × ボールの数 × {0}、深度100ごとに、さらに ×{1}。', METEOR.base.toLocaleString('en-US'), METEOR.step) },
    { id: 'pulsar', cat: 'cosmic', name: tr('パルサー'), when: (s) => s.cosmic.calamities.includes('pulsar'),
      game: tr('カラミティ「パルサー」で呼ぶ特殊ボール。画面の上に浮かび、{0}秒ごとに弾を撃つ。弾の数 = 圧縮する前の増殖数。弾1つの威力 = 通常のボールの威力 × ボールの数 × {1}、深度100ごとに、さらに ×{2}。弾が{3}個を超えると1本のレーザーにまとまり（威力は弾の数の分）、層を壊したときに余ったダメージを次の層に持ち越す。クリティカルは出ない。', PULSAR_INTERVAL, PULSAR.base, PULSAR.step, PULSAR_MAX_BULLETS) },
    { id: 'protostar', cat: 'cosmic', name: tr('原始星'), when: (s) => s.cosmic.calamities.includes('protostar'),
      game: tr('カラミティ「原始星」で呼ぶ特殊ボール。威力は通常のボールの威力 × ボールの数から始まり、当たるたびに ×{0}（熱異常の発動中は ×{1}）、速さも上がる。速さの上限を超えた分は、威力に変わる。育った強さは、効果時間が続くあいだ残る。', 1 + PROTOSTAR_X, 1 + PROTOSTAR_X_THERMAL) },
  ];
}

/** 条件を満たした用語を辞典に載せる。新しく載ったものがあれば true（通知は出さない） */
export function syncGlossary(save: SaveData): boolean {
  let added = false;
  for (const t of TERMS) {
    if (save.glossary.includes(t.id)) continue;
    if (t.when && !t.when(save)) continue;
    save.glossary.push(t.id);
    added = true;
  }
  return added;
}

/** 出来事（失敗など）で用語を載せる */
export function addTerm(save: SaveData, id: string): void {
  if (!save.glossary.includes(id)) save.glossary.push(id);
}
