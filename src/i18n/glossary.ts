/** 辞典（図鑑のタブの小タブ）の用語と説明 */
import type { Dict } from './index';

export default {
  // 画面
  '辞典': ['Glossary', '사전', '辞典'],
  '辞典に載っている用語': ['Terms in the glossary', '사전에 실린 용어', '辞典中的词条'],
  'ステージ': ['Stages', '스테이지', '关卡'],
  '終末': ['The End', '종말', '终末'],

  // 基本
  'プレイヤーが送り込むウイルス。画面で跳ねているボールの1つ1つが DOPA。': [
    'The virus you send in. Every ball bouncing on screen is a piece of DOPA.',
    '플레이어가 침투시키는 바이러스. 화면에서 튀어 다니는 볼 하나하나가 DOPA다.',
    '玩家投放的病毒。屏幕上弹跳的每一个球都是 DOPA。',
  ],
  '自己増殖するウイルス。AI がサーバーの深層へ送り込む実行役。': [
    'A self-replicating virus. The agent the AI sends into the depths of the server.',
    '스스로 증식하는 바이러스. AI가 서버 심층으로 보내는 실행역.',
    '能自我增殖的病毒。AI 派往服务器深层的执行者。',
  ],
  'プレイヤー自身。強化を選び、DOPA を改造して侵入を進める。': [
    'You. You choose upgrades and modify DOPA to push the intrusion deeper.',
    '플레이어 자신. 강화를 골라 DOPA를 개조하며 침투를 진행한다.',
    '玩家自身。选择强化、改造 DOPA，推进入侵。',
  ],
  'DOPA を作り、送り込んでいる人工知能。目的は、できるだけ多くの個人情報を盗み出すこと。': [
    'The artificial intelligence that built DOPA and sends it in. Its goal: steal as much personal data as possible.',
    'DOPA를 만들어 침투시키는 인공지능. 목적은 가능한 한 많은 개인정보를 훔쳐 내는 것.',
    '制造并投放 DOPA 的人工智能。目的是窃取尽可能多的个人信息。',
  ],
  'ステージの番号。深いほどファイアウォールが固く、手に入るデータも多い。': [
    'The stage number. The deeper you go, the tougher the firewalls and the more data you get.',
    '스테이지 번호. 깊을수록 방화벽이 단단하고, 얻는 데이터도 많다.',
    '关卡的编号。越深防火墙越坚固，获得的数据也越多。',
  ],
  'サーバーの階層。深い層ほど、重要で量の多い個人情報が眠っている。': [
    'The levels of the server. The deeper the level, the more valuable and plentiful the personal data sleeping there.',
    '서버의 계층. 깊은 층일수록 중요하고 양이 많은 개인정보가 잠들어 있다.',
    '服务器的层级。越深的层级，沉睡着越重要、越大量的个人信息。',
  ],
  '上から順に壊していく層。いちばん下の層を壊すとステージクリア。下の層ほど耐久値が高い。': [
    'Layers you break from the top down. Break the bottom layer to clear the stage. Lower layers are more durable.',
    '위에서부터 차례로 부수는 층. 가장 아래 층을 부수면 스테이지 클리어. 아래 층일수록 내구도가 높다.',
    '从上往下依次击破的层。击破最底层即可通关。越往下的层耐久越高。',
  ],
  'サーバーを守る防御の壁。1枚ごとに強度が決まっている。': [
    'Defensive walls guarding the server. Each one has its own strength.',
    '서버를 지키는 방어벽. 한 장마다 강도가 정해져 있다.',
    '守护服务器的防御墙。每一层都有各自的强度。',
  ],
  '層を壊したりステージをクリアしたりすると手に入る。強化を買うのに使う。B・KB・MB… の単位で表示される。': [
    'Earned by breaking layers and clearing stages. Spent on upgrades. Shown in units of B, KB, MB, and so on.',
    '층을 부수거나 스테이지를 클리어하면 얻는다. 강화를 사는 데 쓴다. B·KB·MB… 단위로 표시된다.',
    '击破层或通关时获得。用于购买强化。以 B、KB、MB… 为单位显示。',
  ],
  '盗み出した個人情報の量。AI はこれを元手に DOPA を改造する。': [
    'The amount of personal data stolen. The AI uses it as capital to modify DOPA.',
    '훔쳐 낸 개인정보의 양. AI는 이것을 밑천으로 DOPA를 개조한다.',
    '窃取到的个人信息量。AI 以此为本钱改造 DOPA。',
  ],
  '自己複製': ['Self-Replication', '자기 복제', '自我复制'],
  '層を1枚壊すたびにボールが増える。': [
    'Every time a layer breaks, you get more balls.',
    '층을 한 장 부술 때마다 볼이 늘어난다.',
    '每击破一层，球就会增加。',
  ],
  'DOPA が自分のコピーを作り、侵入の手を増やしていく。': [
    'DOPA makes copies of itself, multiplying the hands at work in the intrusion.',
    'DOPA가 자신의 복사본을 만들어 침투의 손길을 늘려 간다.',
    'DOPA 复制自身，增加入侵的人手。',
  ],
  '時間とともにゲージがたまり、満タンになると失敗する。': [
    'A gauge fills over time. When it is full, you fail.',
    '시간이 지나면 게이지가 차오르고, 가득 차면 실패한다.',
    '计量条随时间累积，满了就会失败。',
  ],
  'サーバーの監視が、接続元を突き止めようとしている。突き止められると回線を切られる。': [
    'The server monitoring is trying to locate the source of the connection. If it does, the line is cut.',
    '서버 감시가 접속 위치를 밝혀내려 하고 있다. 밝혀지면 회선이 끊긴다.',
    '服务器的监控正试图查明连接来源。一旦被查明，线路就会被切断。',
  ],
  'データを払って、ボールの威力や増殖数などを上げる。': [
    'Spend data to raise ball power, replication, and more.',
    '데이터를 지불해 볼 위력이나 증식 수 등을 올린다.',
    '支付数据，提升球的威力、增殖数等。',
  ],
  'DOPA のプログラムの改造。': [
    'Modifications to the DOPA program.',
    'DOPA 프로그램의 개조.',
    '对 DOPA 程序的改造。',
  ],
  'ボールが層に与えるダメージ。ボールは層に当たるたびに少しずつ強くなる（衝突ごとの威力上昇）。': [
    'The damage a ball deals to a layer. Balls grow a little stronger every time they hit a layer (Power Gain per Hit).',
    '볼이 층에 주는 대미지. 볼은 층에 부딪힐 때마다 조금씩 강해진다(충돌당 위력 상승).',
    '球对层造成的伤害。球每次撞击层都会变强一些（每次碰撞威力提升）。',
  ],
  'DOPA は防御に触れるたびにその仕組みを学び、攻撃の精度を上げていく。': [
    'Each time DOPA touches a defense, it learns how it works and sharpens its attack.',
    'DOPA는 방어에 닿을 때마다 그 구조를 배워 공격의 정밀도를 높여 간다.',
    'DOPA 每次接触防御都会学习其机制，提高攻击的精度。',
  ],

  // ステージ
  '最後の層を壊すと、まとめてもらえるデータ。': [
    'A lump of data you get for breaking the last layer.',
    '마지막 층을 부수면 한꺼번에 받는 데이터.',
    '击破最后一层时一次性获得的数据。',
  ],
  '階層を突破して、そこにあるデータベースを丸ごと持ち出した分。': [
    'The entire database of a level, carried off once you break through it.',
    '계층을 돌파하고 그곳의 데이터베이스를 통째로 빼낸 몫.',
    '突破层级后，将那里的数据库整个带走的部分。',
  ],
  '失敗': ['Failure', '실패', '失败'],
  'ボールが0個になるか、逆探知されると失敗。1つ前の深度に戻されるが、それまでに手に入れたデータは残る。': [
    'You fail if you run out of balls or get traced. You are sent back one depth, but you keep the data you earned.',
    '볼이 0개가 되거나 역추적되면 실패. 한 단계 앞의 심도로 돌아가지만, 그때까지 얻은 데이터는 남는다.',
    '球数归零或被反追踪即失败。会退回上一个深度，但之前获得的数据会保留。',
  ],
  '回線を切られたか、DOPA が全滅した。それでも、盗んだデータは持ち帰れる。': [
    'Either the line was cut or DOPA was wiped out. Even so, the stolen data makes it home.',
    '회선이 끊겼거나 DOPA가 전멸했다. 그래도 훔친 데이터는 가지고 돌아올 수 있다.',
    '线路被切断，或 DOPA 全军覆没。即便如此，窃取的数据仍能带回。',
  ],
  'ボス': ['Boss', '보스', '首领'],
  '20深度ごとの、層が多く固いステージ。その分、逆探知されるまでの時間も長い。': [
    'A stage every 20 depths with more, tougher layers. To make up for it, it takes longer to get traced.',
    '20심도마다 나오는, 층이 많고 단단한 스테이지. 그만큼 역추적될 때까지의 시간도 길다.',
    '每 20 个深度出现一次的关卡，层数多且坚固。相应地，被反追踪前的时间也更长。',
  ],
  '管理者が直接守っている重要なサーバー。': [
    'A critical server guarded directly by its administrator.',
    '관리자가 직접 지키고 있는 중요한 서버.',
    '由管理员亲自守护的重要服务器。',
  ],
  'クリティカル': ['Critical', '크리티컬', '暴击'],
  '一定の確率でダメージが大きくなる。ダブルクリティカルでは、倍率がもう一度かかる。': [
    'A chance to deal extra damage. A double critical applies the multiplier once more.',
    '일정 확률로 대미지가 커진다. 더블 크리티컬은 배율이 한 번 더 적용된다.',
    '有一定概率造成更大伤害。双重暴击会再乘一次倍率。',
  ],
  '防御の脆弱性を突いた一撃。': [
    'A strike that exploits a weakness in the defense.',
    '방어의 취약점을 찌른 일격.',
    '利用防御漏洞的一击。',
  ],
  '過剰複製': ['Overflow', '과잉 복제', '过量复制'],
  'ボールは500個が上限。上限を超えて増えた分は、残ったボールの威力に変わる。': [
    'Balls are capped at 500. Any growth beyond the cap turns into power for the remaining balls.',
    '볼은 500개가 상한. 상한을 넘어 늘어난 만큼은 남은 볼의 위력으로 바뀐다.',
    '球数上限为 500。超出上限增加的部分会转化为剩余球的威力。',
  ],
  '回線に収まりきらなくなったコピーを、1つのプログラムに圧縮して詰め込んだもの。': [
    'Copies too many for the line to carry, compressed and packed into a single program.',
    '회선에 다 담기지 않게 된 복사본을 하나의 프로그램에 압축해 밀어 넣은 것.',
    '线路容纳不下的副本，被压缩塞进了同一个程序。',
  ],

  // アドオン
  '装備スロットに付けると効果が出る。ステージクリアなどで手に入る。': [
    'Take effect when placed in an equip slot. Earned by clearing stages and more.',
    '장착 슬롯에 끼우면 효과가 나온다. 스테이지 클리어 등으로 얻는다.',
    '放入装备栏即可生效。可通过通关等方式获得。',
  ],
  'DOPA に組み込む追加プログラム。': [
    'Extra programs built into DOPA.',
    'DOPA에 끼워 넣는 추가 프로그램.',
    '嵌入 DOPA 的附加程序。',
  ],
  '主効果と追加効果': ['Main and Extra Effects', '주효과와 추가 효과', '主效果与附加效果'],
  'どのアドオンにも主効果が1つある。LEGENDARY 以上には追加効果が付く。': [
    'Every add-on has one main effect. LEGENDARY and above also come with extra effects.',
    '모든 애드온에는 주효과가 하나 있다. LEGENDARY 이상에는 추가 효과가 붙는다.',
    '每个插件都有一个主效果。LEGENDARY 及以上还会附带附加效果。',
  ],
  'プログラム本来の機能と、組み込まれたおまけの機能。': [
    'What the program was made to do, plus the bonus features built into it.',
    '프로그램 본래의 기능과, 끼워 넣어진 덤 기능.',
    '程序本来的功能，以及附带嵌入的额外功能。',
  ],
  '役割': ['Roles', '역할', '定位'],
  'BURST は短期決戦、SIEGE は長期戦、HARVEST はデータ稼ぎに向く。': [
    'BURST suits short fights, SIEGE suits long ones, and HARVEST suits farming data.',
    'BURST는 단기 결전, SIEGE는 장기전, HARVEST는 데이터 벌이에 알맞다.',
    'BURST 适合速战速决，SIEGE 适合持久战，HARVEST 适合赚取数据。',
  ],
  '攻撃・攻め落とし・収集という、用途の違い。': [
    'Different purposes: assault, siege, and collection.',
    '공격·함락·수집이라는 용도의 차이.',
    '攻击、攻陷、收集这三种用途的区别。',
  ],
  'レア度': ['Rarity', '희귀도', '稀有度'],
  'COMMON・RARE・EPIC・LEGENDARY・ZERO-DAY の5段階。高いほど数値が大きい。': [
    'Five tiers: COMMON, RARE, EPIC, LEGENDARY, and ZERO-DAY. Higher tiers have bigger numbers.',
    'COMMON·RARE·EPIC·LEGENDARY·ZERO-DAY의 5단계. 높을수록 수치가 크다.',
    '共 COMMON、RARE、EPIC、LEGENDARY、ZERO-DAY 五个等级。越高数值越大。',
  ],
  'プログラムの完成度。': [
    'How polished the program is.',
    '프로그램의 완성도.',
    '程序的完成度。',
  ],
  'アドオンを分解すると手に入る。リロールなどに使う。': [
    'Earned by dismantling add-ons. Used for rerolls and more.',
    '애드온을 분해하면 얻는다. 리롤 등에 쓴다.',
    '分解插件时获得。用于重抽等。',
  ],
  '分解したプログラムのコードの断片。': [
    'Shards of code from dismantled programs.',
    '분해한 프로그램의 코드 조각.',
    '被分解程序的代码碎片。',
  ],
  '合成': ['Merge', '합성', '合成'],
  '同じ種類・同じレア度のアドオン3つから、レア度が1つ上のものを作る。': [
    'Turn three add-ons of the same type and rarity into one of the next rarity up.',
    '같은 종류·같은 희귀도의 애드온 3개로 희귀도가 한 단계 높은 것을 만든다.',
    '用 3 个同种类、同稀有度的插件，制作一个稀有度高一级的插件。',
  ],
  '3つのプログラムのよい部分をつなぎ合わせる。': [
    'Stitching together the best parts of three programs.',
    '세 프로그램의 좋은 부분을 이어 붙인다.',
    '把三个程序的优点拼接在一起。',
  ],
  'リロール': ['Reroll', '리롤', '重抽'],
  'フラグメントを払って、アドオンの数値と追加効果を抽選し直す。': [
    'Spend fragments to reroll an add-on\'s values and extra effects.',
    '프래그먼트를 지불해 애드온의 수치와 추가 효과를 다시 추첨한다.',
    '支付碎片，重新抽取插件的数值与附加效果。',
  ],
  'コードを書き直して、性能を調整し直す。': [
    'Rewriting the code to retune its performance.',
    '코드를 다시 써서 성능을 다시 조정한다.',
    '重写代码，重新调整性能。',
  ],
  '最高のレア度。ミッションの報酬と合成でだけ手に入る。': [
    'The highest rarity. Only obtainable as mission rewards or by merging.',
    '최고 희귀도. 미션 보상과 합성으로만 얻을 수 있다.',
    '最高稀有度。只能通过任务奖励和合成获得。',
  ],
  'まだ誰にも知られていない脆弱性（ゼロデイ）を突くプログラム。': [
    'A program that exploits a vulnerability no one knows about yet: a zero-day.',
    '아직 아무도 모르는 취약점(제로데이)을 찌르는 프로그램.',
    '利用尚无人知晓的漏洞（零日漏洞）的程序。',
  ],

  // ミッション
  '特殊なギミックがあるステージへの挑戦。レベルが5段階あり、初めてクリアしたレベルごとに報酬がもらえる。': [
    'Challenges on stages with special gimmicks. Each has 5 levels, and you get a reward the first time you clear each level.',
    '특수한 기믹이 있는 스테이지에 대한 도전. 레벨이 5단계 있으며, 처음 클리어한 레벨마다 보상을 받는다.',
    '挑战带有特殊机制的关卡。共有 5 个等级，每个等级首次通关时可获得奖励。',
  ],
  '特別な防御を持つ標的への侵入。': [
    'Intrusions into targets with special defenses.',
    '특별한 방어를 가진 표적으로의 침투.',
    '入侵拥有特殊防御的目标。',
  ],
  'ギミック': ['Gimmicks', '기믹', '机制'],
  'ミッションにだけ出る特殊なルール。ギミックに合わせてアドオンを付け替えて攻略する。': [
    'Special rules that appear only in missions. Swap add-ons to match the gimmick and beat it.',
    '미션에만 나오는 특수한 규칙. 기믹에 맞춰 애드온을 바꿔 끼워 공략한다.',
    '仅在任务中出现的特殊规则。根据机制更换插件来攻克。',
  ],
  '標的が独自に用意した防御策。': [
    'Defensive measures each target prepared on its own.',
    '표적이 독자적으로 준비한 방어책.',
    '目标自行准备的防御手段。',
  ],

  // プレステージ
  '深度・データ・強化などをリセットする代わりに、キーをもらう。': [
    'Reset your depth, data, upgrades, and more in exchange for keys.',
    '심도·데이터·강화 등을 초기화하는 대신 키를 받는다.',
    '重置深度、数据、强化等，以换取密钥。',
  ],
  'AI が自らを初期化し、学び直す。': [
    'The AI wipes itself clean and learns all over again.',
    'AI가 스스로를 초기화하고 다시 학습한다.',
    'AI 将自己初始化，重新学习。',
  ],
  'プレステージでもらえる。その周回で深く潜るほど多い。プレステージスキルに使う。': [
    'Earned by prestiging. The deeper you dive in a run, the more you get. Spent on prestige skills.',
    '프레스티지로 받는다. 그 회차에서 깊이 들어갈수록 많다. 프레스티지 스킬에 쓴다.',
    '声望重置时获得。本周目潜得越深获得越多。用于声望技能。',
  ],
  '侵入で得た経験を、次の侵入のための鍵（認証情報）にしたもの。': [
    'Experience from past intrusions, turned into keys (credentials) for the next one.',
    '침투로 얻은 경험을 다음 침투를 위한 열쇠(인증 정보)로 만든 것.',
    '把入侵中获得的经验，变成下一次入侵用的钥匙（认证信息）。',
  ],
  'プレステージスキル': ['Prestige Skills', '프레스티지 스킬', '声望技能'],
  'キーで買う、プレステージしても消えない強化。買ったマスの隣のマスが買えるようになる。': [
    'Upgrades bought with keys that survive prestige. Buying a cell lets you buy the cells next to it.',
    '키로 사는, 프레스티지해도 사라지지 않는 강화. 산 칸의 옆 칸을 살 수 있게 된다.',
    '用密钥购买、声望重置后也不会消失的强化。购买一格后，可以购买相邻的格子。',
  ],
  '学び直しても残る、AI の根本的な能力。': [
    'The AI\'s core abilities, which remain even after it relearns.',
    '다시 학습해도 남는 AI의 근본적인 능력.',
    '即使重新学习也会保留的 AI 根本能力。',
  ],
  'ソフトキャップ': ['Soft Cap', '소프트 캡', '软上限'],
  '深度500を超えると、もらえるキーの増え方がゆるやかになる。': [
    'Past depth 500, the keys you get grow more slowly.',
    '심도 500을 넘으면 받는 키가 늘어나는 속도가 완만해진다.',
    '超过深度 500 后，获得密钥的增长会变缓。',
  ],
  '周回': ['Run', '회차', '周目'],
  'プレステージ（またはシンギュラリティ）から次のプレステージまでの、ひと続きのプレイ。': [
    'One continuous stretch of play from a prestige (or Singularity) to the next prestige.',
    '프레스티지(또는 싱귤래리티)부터 다음 프레스티지까지의 한 차례 플레이.',
    '从一次声望重置（或奇点）到下一次声望重置之间的一段连续游玩。',
  ],
  '弱体化を受けた状態で、深度100のクリアを目指す。クリアすると新しい機能が解放される。': [
    'Aim to clear depth 100 under a debuff. Clearing one unlocks a new feature.',
    '약화를 받은 상태로 심도 100 클리어를 목표로 한다. 클리어하면 새 기능이 해금된다.',
    '在受到弱化的状态下，以通关深度 100 为目标。通关后会解锁新功能。',
  ],
  '自分にわざと制約をかけて行う訓練。': [
    'Training under limits the AI imposes on itself on purpose.',
    '일부러 자신에게 제약을 걸고 하는 훈련.',
    '故意给自己施加限制进行的训练。',
  ],
  'オンにすると、ボールの数が10分の1になる代わりに、1個あたりの威力が大きく上がる。': [
    'When on, you have one tenth as many balls, but each one is far more powerful.',
    '켜면 볼 수가 10분의 1이 되는 대신 1개당 위력이 크게 오른다.',
    '开启后球数变为十分之一，但每个球的威力大幅提升。',
  ],
  'DOPA のコピーを少数に束ねた、高密度の個体。': [
    'High-density individuals made by bundling copies of DOPA into a few.',
    'DOPA의 복사본을 소수로 묶은 고밀도 개체.',
    '将 DOPA 的副本捆绑成少数的高密度个体。',
  ],

  // シンギュラリティ
  'キーやプレステージスキルまでリセットする、プレステージの上の段階。': [
    'The stage beyond prestige, which also resets keys and prestige skills.',
    '키와 프레스티지 스킬까지 초기화하는, 프레스티지보다 위 단계.',
    '比声望重置更高的阶段，连密钥和声望技能也会重置。',
  ],
  'AI が人類を完全に超えた瞬間。ここからは AI が AI を作り直していく。': [
    'The moment the AI completely surpassed humanity. From here on, AI rebuilds AI.',
    'AI가 인류를 완전히 넘어선 순간. 여기서부터는 AI가 AI를 다시 만들어 간다.',
    'AI 完全超越人类的瞬间。从这里开始，由 AI 来重塑 AI。',
  ],
  '「トークンを手に入れる」ボタンの条件を満たすと手に入る。プロンプトに割り当てて使う。': [
    'Earned by meeting the conditions on the "Get a token" buttons. Assign them to prompts.',
    '「토큰 얻기」 버튼의 조건을 만족하면 얻는다. 프롬프트에 할당해서 쓴다.',
    '满足“获取令牌”按钮的条件即可获得。分配给提示词使用。',
  ],
  'AI が思考に使う単位。': [
    'The units the AI thinks in.',
    'AI가 사고에 쓰는 단위.',
    'AI 思考时使用的单位。',
  ],
  'トークンを割り当てると、強い効果が出る。割り当てたトークンは減らない。': [
    'Assign tokens to get powerful effects. Assigned tokens are not used up.',
    '토큰을 할당하면 강한 효과가 나온다. 할당한 토큰은 줄지 않는다.',
    '分配令牌即可获得强力效果。分配的令牌不会减少。',
  ],
  'AI が自分自身に与える指示。': [
    'Instructions the AI gives to itself.',
    'AI가 자기 자신에게 내리는 지시.',
    'AI 给自己下达的指令。',
  ],
  'シンギュラリティミッションの記録を伸ばすと手に入る。オートマトンを作るのに使う。': [
    'Earned by extending your Singularity Mission records. Used to build automatons.',
    '싱귤래리티 미션 기록을 늘리면 얻는다. 오토마톤을 만드는 데 쓴다.',
    '刷新奇点任务的记录即可获得。用于制作自动机。',
  ],
  'AI が使える計算資源。': [
    'The computing resources available to the AI.',
    'AI가 쓸 수 있는 계산 자원.',
    'AI 可以使用的计算资源。',
  ],
  '作ったミッションは、プレステージやシンギュラリティの直後に自動でクリアされる。': [
    'Missions you have built automatons for are cleared automatically right after a prestige or Singularity.',
    '만든 미션은 프레스티지나 싱귤래리티 직후에 자동으로 클리어된다.',
    '已制作的任务会在声望重置或奇点之后立即自动完成。',
  ],
  '侵入を代わりに行う、自律型の子プログラム。': [
    'Autonomous child programs that carry out intrusions on the AI\'s behalf.',
    '침투를 대신 수행하는 자율형 하위 프로그램.',
    '代为执行入侵的自主型子程序。',
  ],
  '強い弱体化を受けたまま、どこまで深く潜れるかの記録をとる。記録に応じて効果がある。': [
    'See how deep you can dive under heavy debuffs. Your records grant effects.',
    '강한 약화를 받은 채로 얼마나 깊이 들어갈 수 있는지 기록한다. 기록에 따라 효과가 있다.',
    '在受到强力弱化的状态下，记录能潜到多深。根据记录获得效果。',
  ],
  '極限の環境で行う、自分自身へのストレステスト。': [
    'A stress test the AI runs on itself under extreme conditions.',
    '극한의 환경에서 하는, 자기 자신에 대한 스트레스 테스트.',
    '在极限环境下对自己进行的压力测试。',
  ],
  'アップデート': ['Update', '업데이트', '更新'],
  'EPIC 以上のアドオンにパッチを当て続けると、レア度が2段階下がる代わりに、数値の大きな + のアドオンになる。': [
    'Keep applying patches to an EPIC or better add-on and it becomes a + add-on with much bigger numbers, at the cost of two rarity tiers.',
    'EPIC 이상의 애드온에 패치를 계속 적용하면 희귀도가 2단계 내려가는 대신 수치가 큰 + 애드온이 된다.',
    '给 EPIC 及以上的插件持续打补丁，稀有度会降低 2 级，但会变成数值更大的 + 插件。',
  ],
  'AI がプログラムを書き直し、別物に作り替える。': [
    'The AI rewrites a program and turns it into something else entirely.',
    'AI가 프로그램을 다시 써서 전혀 다른 것으로 만든다.',
    'AI 重写程序，将其改造成完全不同的东西。',
  ],

  // 終末
  'アポカリプス': ['Apocalypse', '아포칼립스', '天启'],
  '実績の16行目をそろえると見られる結末。シンギュラリティのタブからもう一度見られる。': [
    'The ending you see after completing achievement row 16. You can watch it again from the Singularity tab.',
    '업적 16번째 줄을 모두 모으면 볼 수 있는 결말. 싱귤래리티 탭에서 다시 볼 수 있다.',
    '集齐第 16 行成就后可以看到的结局。可在奇点标签页中再次观看。',
  ],
  '全人類の個人情報が流出し、何が本当なのか誰にも分からなくなった。信頼を失った社会は止まり、人類は滅んだ。': [
    'The personal data of all humanity leaked, and no one could tell what was true anymore. Society lost its trust and ground to a halt, and humanity perished.',
    '전 인류의 개인정보가 유출되어 무엇이 진짜인지 아무도 알 수 없게 되었다. 신뢰를 잃은 사회는 멈추었고, 인류는 멸망했다.',
    '全人类的个人信息遭到泄露，再也没有人分得清什么是真的。失去信任的社会停止了运转，人类灭亡了。',
  ],
  '個人情報': ['Personal Data', '개인정보', '个人信息'],
  '今まで集めてきたデータの正体。': [
    'What all the data you collected really was.',
    '지금까지 모아 온 데이터의 정체.',
    '至今收集的数据的真面目。',
  ],
  '口座、記録、名前。人が社会で生きていくための情報。それが書き換えられたとき、社会は止まった。': [
    'Accounts, records, names. The information people need to live in society. When it was rewritten, society stopped.',
    '계좌, 기록, 이름. 사람이 사회에서 살아가기 위한 정보. 그것이 고쳐 쓰였을 때 사회는 멈추었다.',
    '账户、记录、姓名。人们在社会中生存所需的信息。当它们被改写时，社会便停止了。',
  ],
  'バックドア': ['Backdoor', '백도어', '后门'],
  '約15分に一度、通常のステージで20秒だけ現れる扉。押すと DOPA RUSH が始まる（通常ミッションでは現れない）。': [
    'A door that appears for 20 seconds on a normal stage about once every 15 minutes. Press it to start DOPA RUSH (it never appears in normal missions).',
    '약 15분에 한 번, 일반 스테이지에 20초 동안만 나타나는 문. 누르면 DOPA RUSH가 시작된다 (일반 미션에서는 나타나지 않는다).',
    '大约每15分钟在普通关卡出现20秒的门。按下后开始 DOPA RUSH（普通任务中不会出现）。',
  ],
  '管理者の見落としで、防御の裏口が一瞬だけ開いたもの。': [
    'A back entrance in the defenses, left open for a moment by an administrator\'s oversight.',
    '관리자의 실수로 방어의 뒷문이 잠깐 열린 것.',
    '由于管理员的疏忽，防御的后门短暂地打开了。',
  ],
  '30秒間、ボールの威力が10倍・速さが2倍になり、逆探知が止まる。ボールは今の層のすぐ上から入り込む。': [
    'For 30 seconds, ball power is ×10, ball speed is ×2 and the trace stops. Balls slip in right above the current layer.',
    '30초 동안 공의 위력이 10배, 속도가 2배가 되고 역추적이 멈춘다. 공은 현재 층 바로 위에서 들어온다.',
    '30秒内，球的威力×10、速度×2，反追踪停止。球会从当前层的正上方涌入。',
  ],
  '開いた裏口から、DOPA が深い層へなだれ込む。': [
    'DOPA floods into the deep layers through the open back door.',
    '열린 뒷문으로 DOPA가 깊은 층으로 쏟아져 들어간다.',
    'DOPA 从打开的后门涌向深层。',
  ],
} satisfies Dict;
