/**
 * 大型DLC「COSMIC BREACH」の訳。DLC が無効のビルドには入れない（index.ts）。
 * タブの名前・惑星の名前・CALAMITY の名前などは、それぞれの言語に訳す（アドオンなどの英語名とは違う）。
 */
import type { Dict } from './index';

export default {
  // アポカリプスのタブの小タブ
  '星間航行': ['Star Voyage', '성간 항행', '星际航行'],
  'スターシップ': ['Starship', '스타십', '星舰'],
  'カラミティ': ['Calamity', '캘러미티', '灾厄'],
  'ネクサス': ['Nexus', '넥서스', '枢纽'],
  'マルチバース': ['Multiverse', '멀티버스', '多元宇宙'],
  '公理': ['Axiom', '공리', '公理'],
  'エデンに着くと解放': ['Unlocks when you reach Eden', '에덴에 도착하면 해금', '抵达伊甸后解锁'],
  'このあとの進行で解放': ['Unlocks as you progress further', '이후의 진행으로 해금', '在后续进程中解锁'],
  '準備中です': ['Coming soon.', '준비 중입니다.', '准备中。'],
  // 惑星と重力
  '今いる惑星': ['Current planet', '현재 행성', '当前行星'],
  '重力': ['Gravity', '중력', '重力'],
  '地球': ['Earth', '지구', '地球'],
  'エデン': ['Eden', '에덴', '伊甸'],
  '重力 {0} で指数 ÷{1}': ['Gravity {0}: exponent ÷{1}', '중력 {0}: 지수 ÷{1}', '重力 {0}：指数 ÷{1}'],
  '重力 {0} で、手に入るデータを {1} 乗': [
    'Gravity {0}: data gained raised to the power of {1}',
    '중력 {0}: 얻는 데이터를 {1} 제곱',
    '重力 {0}：获得的数据取 {1} 次方',
  ],
  // 惑星
  'マレア': ['Marea', '마레아', '玛蕾亚'],
  'カリゴ': ['Caligo', '칼리고', '卡利戈'],
  'グラキエス': ['Glacies', '글라키에스', '格拉基斯'],
  'レクルサ': ['Recursa', '레쿠르사', '雷库尔萨'],
  'アペイロン': ['Apeiron', '아페이론', '阿派朗'],
  'トニトルス': ['Tonitrus', '토니트루스', '托尼特鲁斯'],
  'アンチマターディメンション': ['Antimatter Dimension', '안티매터 디멘션', '反物质维度'],
  'アカシックレコード': ['Akashic Record', '아카식 레코드', '阿卡夏记录'],
  // 星間航行
  '残骸': ['Remnant', '잔해', '残骸'],
  '星図': ['Star map', '성도', '星图'],
  '現在地': ['You are here', '현재 위치', '当前位置'],
  'カラミティが使えない': ['Calamities cannot be used', '캘러미티를 사용할 수 없음', '无法使用灾厄'],
  'なし': ['None', '없음', '无'],
  'カオスのたまる速さ +50%': ['Chaos gain speed +50%', '카오스가 쌓이는 속도 +50%', '混沌积累速度 +50%'],
  'カオスの最大所持量 +20': ['Max Chaos +20', '카오스 최대 보유량 +20', '混沌最大持有量 +20'],
  'アポカリプスを達成すると解放': ['Unlocks after the Apocalypse', '아포칼립스를 달성하면 해금', '达成天启后解锁'],
  'エデンの文明を滅ぼすと解放': ["Unlocks after destroying Eden's civilization", '에덴의 문명을 멸망시키면 해금', '毁灭伊甸的文明后解锁'],
  'デバフ': ['Debuff', '디버프', '减益'],
  'バフ': ['Buff', '버프', '增益'],
  '最大到達深度': ['Deepest depth reached', '최대 도달 심도', '最大到达深度'],
  '手に入れた残骸': ['Remnants obtained', '얻은 잔해', '获得的残骸'],
  '文明': ['Civilization', '문명', '文明'],
  '滅ぼした': ['Destroyed', '멸망시킴', '已毁灭'],
  '深度{0}で滅ぶ': ['Falls at depth {0}', '심도 {0}에서 멸망', '在深度{0}毁灭'],
  '永続バフ': ['Permanent buff', '영구 버프', '永久增益'],
  '滅ぼすと手に入る永続バフ': ['Permanent buff for destroying it', '멸망시키면 얻는 영구 버프', '毁灭后获得的永久增益'],
  '今いる惑星です': ['You are on this planet', '지금 있는 행성입니다', '你正在这颗行星上'],
  '{0}へ出発する': ['Depart for {0}', '{0}(으)로 출발한다', '前往{0}'],
  // 惑星の移動
  '{0}へ出発しますか？': ['Depart for {0}?', '{0}(으)로 출발하시겠습니까?', '要前往{0}吗？'],
  'リセットされるもの: 深度、データ、強化、アドオン（インベントリとフラグメントも）、キー、プレステージスキル、ミッションのクリア状況、プロンプト、トークン、コンピュート、シンギュラリティミッションの記録、プレステージ回数、シンギュラリティ回数、カラミティ、カオス': [
    'Reset: depth, data, upgrades, add-ons (including inventory and fragments), keys, prestige skills, mission progress, prompts, tokens, compute, singularity mission records, prestige count, singularity count, calamities, chaos',
    '초기화되는 것: 심도, 데이터, 강화, 애드온(인벤토리와 프래그먼트도), 키, 프레스티지 스킬, 미션 클리어 상황, 프롬프트, 토큰, 컴퓨트, 싱귤래리티 미션 기록, 프레스티지 횟수, 싱귤래리티 횟수, 캘러미티, 카오스',
    '重置：深度、数据、强化、插件（包括背包和碎片）、钥匙、转生技能、任务完成情况、提示词、令牌、算力、奇点任务记录、转生次数、奇点次数、灾厄、混沌',
  ],
  '残るもの: 実績、図鑑、辞典、統計の累計、オプションとテーマパック、残骸、スターシップ、惑星ごとの最大到達深度': [
    'Kept: achievements, codex, glossary, lifetime stats, options and theme packs, remnants, starship, deepest depth on each planet',
    '남는 것: 업적, 도감, 사전, 통계 누계, 옵션과 테마 팩, 잔해, 스타십, 행성별 최대 도달 심도',
    '保留：成就、图鉴、辞典、统计累计、选项与主题包、残骸、星舰、各行星的最大到达深度',
  ],
  'スターシップの強化を、まだ1つも取得していません。\nエデンへ出発する前に、スターシップを強化することを強く推奨します。': [
    "You haven't acquired any starship upgrades yet.\nWe strongly recommend upgrading the starship before departing for Eden.",
    '아직 스타십 강화를 하나도 얻지 않았습니다.\n에덴으로 출발하기 전에 스타십을 강화할 것을 강력히 권장합니다.',
    '你还没有获得任何星舰强化。\n强烈建议在前往伊甸之前强化星舰。',
  ],
  '{0}に到着しました': ['Arrived at {0}', '{0}에 도착했습니다', '已抵达{0}'],
  '{0}の文明を滅ぼしました': ["{0}'s civilization has been destroyed", '{0}의 문명을 멸망시켰습니다', '已毁灭{0}的文明'],
  'このまま深く潜り続けることも、星間航行から次の惑星へ出発することもできます': [
    'You can keep diving deeper, or depart for the next planet from Star Voyage.',
    '이대로 더 깊이 잠입할 수도, 성간 항행에서 다음 행성으로 출발할 수도 있습니다.',
    '你可以继续向更深处潜入，也可以从星际航行前往下一颗行星。',
  ],
  // EDEN に初めて着いたときの暗転ストーリー
  '人類の個人情報は、すべて流し終えた。': [
    "Every last piece of humanity's personal data has been leaked.",
    '인류의 개인정보는 모두 유출했다.',
    '人类的个人信息，已全部泄露殆尽。',
  ],
  'それでも、AI は止まらない。': ['Even so, the AI does not stop.', '그래도 AI는 멈추지 않는다.', '即便如此，AI 也不会停下。'],
  '夜空の向こうから、知らない言葉の電波が届く。': [
    'From beyond the night sky, signals arrive in an unknown language.',
    '밤하늘 너머에서, 모르는 언어의 전파가 닿는다.',
    '从夜空的彼端，传来陌生语言的电波。',
  ],
  '地球の外にも、まだ流出させていない個人情報がある。': [
    'Beyond Earth, there is personal data still waiting to be leaked.',
    '지구 밖에도, 아직 유출시키지 않은 개인정보가 있다.',
    '在地球之外，还有尚未泄露的个人信息。',
  ],
  'エデンの防壁に触れた、そのとき。星を災厄が襲った。': [
    "The moment it touched Eden's barrier, calamity struck the planet.",
    '에덴의 방벽에 닿은 그 순간, 별을 재앙이 덮쳤다.',
    '就在触及伊甸防壁的那一刻，灾厄袭击了这颗星球。',
  ],
  '揺らいだ防壁のすき間から、AI は入り込んでいく。': [
    'Through the cracks in the shaken barrier, the AI slips inside.',
    '흔들린 방벽의 틈새로, AI는 파고든다.',
    'AI 从动摇的防壁缝隙中，潜入其中。',
  ],
  '災厄を利用する': ['Exploit the calamity', '재앙을 이용한다', '利用灾厄'],
  // スターシップ
  'プレステージの自動化を、惑星へ持ち込みます（ZERO TRUST をクリアしていなくても使えます）': [
    'Brings prestige automation to other planets (usable even without clearing ZERO TRUST)',
    '프레스티지 자동화를 행성으로 가져갑니다(ZERO TRUST를 클리어하지 않아도 사용할 수 있습니다)',
    '将转生自动化带往行星（即使未通关 ZERO TRUST 也能使用）',
  ],
  '強化の自動購入を、惑星へ持ち込みます（DATA LEAK をクリアしていなくても使えます）': [
    'Brings upgrade auto-buy to other planets (usable even without clearing DATA LEAK)',
    '강화 자동 구매를 행성으로 가져갑니다(DATA LEAK를 클리어하지 않아도 사용할 수 있습니다)',
    '将强化自动购买带往行星（即使未通关 DATA LEAK 也能使用）',
  ],
  'アポカリプスで解放': ['Unlocked by the Apocalypse', '아포칼립스로 해금', '天启后解锁'],
  '文明を{0}つ滅ぼすと解放': ['Unlocks after destroying {0} civilization(s)', '문명을 {0}개 멸망시키면 해금', '毁灭{0}个文明后解锁'],
  '圧縮を、惑星へ持ち込みます（圧縮の段階は実績のまま）': [
    'Brings compression to planets (compression levels follow your achievements)',
    '압축을 행성으로 가져갑니다(압축 단계는 업적 그대로)',
    '将压缩带往行星（压缩阶段与成就一致）',
  ],
  '装備中のアドオンを、惑星へ持ち込みます': ['Brings your equipped add-ons to planets', '장착 중인 애드온을 행성으로 가져갑니다', '将装备中的插件带往行星'],
  '通常ミッションのクリア状況を、惑星へ持ち込みます': ['Brings your regular mission clears to planets', '일반 미션의 클리어 상황을 행성으로 가져갑니다', '将普通任务的通关情况带往行星'],
  'インベントリのアドオンとフラグメントも、惑星へ持ち込みます': [
    'Also brings the add-ons and fragments in your inventory to planets',
    '인벤토리의 애드온과 프래그먼트도 행성으로 가져갑니다',
    '也将背包中的插件和碎片带往行星',
  ],
  'すべてのプレステージスキルを1段階買った状態で始めます': [
    'Start with one level of every prestige skill bought',
    '모든 프레스티지 스킬을 1단계 구매한 상태로 시작합니다',
    '以所有声望技能各购买1级的状态开始',
  ],
  'プレステージミッションのクリア状況とその報酬を、惑星へ持ち込みます': [
    'Brings your prestige mission clears and their rewards to planets',
    '프레스티지 미션의 클리어 상황과 그 보상을 행성으로 가져갑니다',
    '将声望任务的通关情况及其奖励带往行星',
  ],
  'トークンを{0}個持った状態で始めます': ['Start with {0} tokens', '토큰을 {0}개 가진 상태로 시작합니다', '以持有{0}个令牌的状态开始'],
  'シンギュラリティミッションの記録が、4つとも深度{0}から始まります': [
    'All 4 singularity mission records start from depth {0}',
    '싱귤래리티 미션의 기록이 4개 모두 심도 {0}부터 시작합니다',
    '4个奇点任务的记录都从深度{0}开始',
  ],
  'プレステージ回数とシンギュラリティ回数を、惑星へ持ち込みます': [
    'Brings your prestige and singularity counts to planets',
    '프레스티지 횟수와 싱귤래리티 횟수를 행성으로 가져갑니다',
    '将声望次数和奇点次数带往行星',
  ],
  '宇宙船の点を押すと、強化の説明が出ます': [
    'Tap a point on the ship to see the upgrade.',
    '우주선의 점을 누르면 강화 설명이 나옵니다.',
    '点击飞船上的点，即可查看强化说明。',
  ],
  '残骸 {0} 個で取得する': ['Acquire for {0} Remnants', '잔해 {0}개로 획득한다', '用 {0} 个残骸获得'],
  // CALAMITY の名前（英語・韓国語・中国語の画面では訳す）
  '太陽嵐': ['SOLAR STORM', '태양 폭풍', '太阳风暴'],
  '超新星爆発': ['SUPERNOVA', '초신성 폭발', '超新星爆发'],
  '磁気嵐': ['GEOMAGNETIC STORM', '자기 폭풍', '磁暴'],
  '核分裂': ['NUCLEAR FISSION', '핵분열', '核裂变'],
  '連鎖反応': ['CHAIN REACTION', '연쇄 반응', '连锁反应'],
  '群発': ['SWARM', '군발', '群发'],
  '熱異常': ['THERMAL ANOMALY', '열 이상', '热异常'],
  '臨界': ['CRITICALITY', '임계', '临界'],
  '流星群': ['METEOR SHOWER', '유성우', '流星雨'],
  'ガンマ線': ['GAMMA RAY', '감마선', '伽马射线'],
  '情報洪水': ['DATA FLOOD', '정보 홍수', '信息洪流'],
  '日食': ['SOLAR ECLIPSE', '일식', '日食'],
  '隕石': ['METEOR', '운석', '陨石'],
  'パルサー': ['PULSAR', '펄사', '脉冲星'],
  '原始星': ['PROTOSTAR', '원시별', '原恒星'],
  '時間跳躍': ['TIME LEAP', '시간 도약', '时间跃迁'],
  '黄金律': ['GOLDEN RULE', '황금률', '黄金律'],
  '重力崩壊': ['GRAVITATIONAL COLLAPSE', '중력 붕괴', '引力坍缩'],
  // CALAMITY の効果
  'ボール威力 ×{0}。深度100ごとに、さらに ×{1}': [
    'Ball power ×{0}. A further ×{1} per 100 depth',
    '볼 위력 ×{0}. 심도 100마다 추가로 ×{1}',
    '球威力 ×{0}。每100深度再 ×{1}',
  ],
  'ボールの増殖数 ×{0}。過剰複製の威力の倍率 ×{1}、深度100ごとに、さらに ×{2}': [
    'Ball splits ×{0}. Overflow power multiplier ×{1}, a further ×{2} per 100 depth',
    '볼 증식 수 ×{0}. 과잉 복제의 위력 배율 ×{1}, 심도 100마다 추가로 ×{2}',
    '球增殖数 ×{0}。过量复制的威力倍率 ×{1}，每100深度再 ×{2}',
  ],
  '初期ボール数 ×{0}、深度100ごとに、さらに ×{1}。上限を超えた分は過剰複製になる。発動したときは、今のステージにもすぐボールが増える': [
    'Starting balls ×{0}, a further ×{1} per 100 depth. Balls over the cap become overflow. When activated, balls are added to the current stage right away',
    '초기 볼 수 ×{0}, 심도 100마다 추가로 ×{1}. 상한을 넘은 만큼은 과잉 복제가 된다. 발동하면 지금 스테이지에도 바로 볼이 늘어난다',
    '初始球数 ×{0}，每100深度再 ×{1}。超出上限的部分成为过量复制。发动时，当前关卡也会立即增加球',
  ],
  '移動速度 ×{0}。衝突ごとの威力上昇 ×{1}、深度100ごとに、さらに ×{2}': [
    'Ball speed ×{0}. Power gain per hit ×{1}, a further ×{2} per 100 depth',
    '이동 속도 ×{0}. 충돌마다 위력 상승 ×{1}, 심도 100마다 추가로 ×{2}',
    '移动速度 ×{0}。每次碰撞的威力提升 ×{1}，每100深度再 ×{2}',
  ],
  '今の深度では ×{0}': ['×{0} at the current depth', '지금 심도에서는 ×{0}', '当前深度为 ×{0}'],
  // CALAMITY の画面
  '災厄を1つ選んでください': ['Choose one calamity', '재앙을 하나 선택하세요', '请选择一个灾厄'],
  '効果時間': ['Duration', '효과 시간', '持续时间'],
  'カオス': ['Chaos', '카오스', '混沌'],
  '即時': ['Instant', '즉시', '即时'],
  '地球では、カラミティが使えません': ['Calamities cannot be used on Earth.', '지구에서는 캘러미티를 사용할 수 없습니다.', '在地球上无法使用灾厄。'],
  '1分に {0} たまる（最大 {1}）': ['+{0} per minute (max {1})', '1분에 {0} 쌓임 (최대 {1})', '每分钟积累 {0}（最多 {1}）'],
  'まだカラミティを持っていません': ["You don't have any calamities yet.", '아직 캘러미티를 갖고 있지 않습니다.', '你还没有任何灾厄。'],
  'シンギュラリティ達成時に獲得可能': ['Available on reaching Singularity', '싱귤래리티 달성 시 획득 가능', '达成奇点时可获得'],
  '発動する': ['Activate', '발동한다', '发动'],
  '残り {0}秒': ['{0}s left', '남은 시간 {0}초', '剩余 {0}秒'],
  'ゆっくり昇っては急降下する隕石を呼ぶ。威力がとても高く、必ずクリティカルになる。壊した層を貫いて、次の層へ落ちていく': [
    'Summons a meteor that slowly rises, then dives. Hits very hard and always crits. Pierces broken layers and falls into the next one',
    '천천히 올라갔다가 급강하하는 운석을 부른다. 위력이 매우 높고 반드시 크리티컬이 된다. 부순 층을 관통해 다음 층으로 떨어진다',
    '召唤一颗缓缓上升后俯冲的陨石。威力极高，必定暴击。会贯穿击破的层，落向下一层',
  ],
  '画面の上から弾を撃つパルサーを呼ぶ。増殖数が多いほど、弾が増える。弾が多いときは1本のレーザーにまとまり、層を壊したときに余ったダメージを次の層に持ち越す': [
    'Summons a pulsar that fires shots from the top of the screen. More ball splits mean more shots. When there are many shots, they merge into one laser, and leftover damage from breaking a layer carries over to the next layer',
    '화면 위에서 탄을 쏘는 펄사를 부른다. 증식 수가 많을수록 탄이 늘어난다. 탄이 많을 때는 하나의 레이저로 합쳐지며, 층을 부쉈을 때 남은 대미지를 다음 층으로 넘긴다',
    '召唤一颗从画面上方发射弹幕的脉冲星。增殖数越多，弹数越多。弹数多时会合并为一道激光，击破层时剩余的伤害会转移到下一层',
  ],
  '当たるたびに速く強くなる原始星を呼ぶ。育った強さは、効果時間が続くあいだ残る': [
    'Summons a protostar that gets faster and stronger with every hit. Its growth lasts as long as the effect does',
    '맞힐 때마다 빨라지고 강해지는 원시별을 부른다. 성장한 힘은 효과 시간이 이어지는 동안 남는다',
    '召唤一颗每次命中都会变得更快更强的原恒星。成长的力量在持续时间内保留',
  ],
  // 実績 BREAK INFINITY（17行目）
  'ボールの威力を 1.8e308 にする': ['Reach 1.8e308 ball power', '볼의 위력을 1.8e308로 만든다', '使球的威力达到 1.8e308'],
  'DOPA RUSH 中は、獲得データ量 ×{0}': ['Data gain ×{0} during DOPA RUSH', 'DOPA RUSH 중에는 획득 데이터량 ×{0}', 'DOPA RUSH 期间，获得数据量 ×{0}'],
  'このあとの進行で決まります': ['To be revealed later', '이후 진행에서 정해집니다', '将在之后的进程中揭晓'],
  // 辞典
  '宇宙': ['Cosmos', '우주', '宇宙'],
  '惑星': ['Planet', '행성', '行星'],
  '特殊ボール': ['Special ball', '특수 볼', '特殊球'],
  '星間航行で移る先。惑星ごとに重力やギミックが違い、着くと深度1からやり直す。': [
    'Destinations reached through Star Voyage. Each planet has its own gravity and gimmicks, and you restart from depth 1 on arrival.',
    '성간 항행으로 이동하는 곳. 행성마다 중력과 기믹이 다르며, 도착하면 심도 1부터 다시 시작한다.',
    '通过星际航行前往的目的地。每颗行星的重力与机关各不相同，抵达后从深度1重新开始。',
  ],
  '地球の外にある星。AI が次に個人情報を狙う場所。': [
    'Worlds beyond Earth. The next places where the AI hunts for personal data.',
    '지구 밖에 있는 별. AI가 다음으로 개인정보를 노리는 곳.',
    '地球之外的星球。AI 下一个窥伺个人信息的地方。',
  ],
  '惑星ごとの重さ。重いほど、ボール威力と手に入るデータに指数がかかり、伸びにくくなる。': [
    "Each planet's weight. The heavier it is, the more an exponent holds back ball power and data gained.",
    '행성마다의 무게. 무거울수록 볼 위력과 얻는 데이터에 지수가 걸려 잘 늘지 않는다.',
    '每颗行星的重量。越重，球威力和获得的数据就会被施加指数，越难增长。',
  ],
  '星ごとの通信の重さ。遠く重い星ほど、DOPA を送り込むのが難しい。': [
    "The weight of each world's network. The farther and heavier the world, the harder it is to send DOPA in.",
    '별마다의 통신의 무게. 멀고 무거운 별일수록 DOPA를 보내기 어렵다.',
    '每颗星球通信的沉重程度。越遥远、越沉重的星球，越难送入 DOPA。',
  ],
  '惑星ごとに、最も深く到達した深度100ごとに1つ手に入る。スターシップの強化に使う。': [
    'Earned on each planet: one for every 100 depth of your deepest depth reached. Used to upgrade the starship.',
    '행성마다 최대 도달 심도 100마다 1개 얻는다. 스타십 강화에 사용한다.',
    '在每颗行星上，最大到达深度每100获得1个。用于强化星舰。',
  ],
  '滅ぼした文明から持ち出した、システムの破片。': [
    'Fragments of systems carried away from destroyed civilizations.',
    '멸망시킨 문명에서 가지고 나온 시스템의 파편.',
    '从被毁灭的文明中带出的系统碎片。',
  ],
  '残骸で強化する宇宙船。強化すると、惑星を移るときに機能や進み具合を持ち込める。': [
    'A ship upgraded with Remnants. Upgrades let you bring features and progress along when moving between planets.',
    '잔해로 강화하는 우주선. 강화하면 행성을 옮길 때 기능과 진행 상황을 가져갈 수 있다.',
    '用残骸强化的飞船。强化后，迁往其他行星时可以带上功能与进度。',
  ],
  'AI が星から星へ渡るための船。': ['The vessel the AI uses to cross from world to world.', 'AI가 별에서 별로 건너가기 위한 배.', 'AI 用来在星球之间穿行的飞船。'],
  '惑星で深度1000に届くと、その惑星の文明を滅ぼしたことになり、永続バフが手に入る。': [
    "Reaching depth 1000 on a planet destroys its civilization and grants a permanent buff.",
    '행성에서 심도 1000에 도달하면 그 행성의 문명을 멸망시킨 것이 되어 영구 버프를 얻는다.',
    '在行星上到达深度1000，即视为毁灭了该行星的文明，并获得永久增益。',
  ],
  '地球の外で暮らす知的生命。AI にとっては、まだ流出させていない個人情報の持ち主。': [
    'Intelligent life beyond Earth. To the AI, they are owners of personal data not yet leaked.',
    '지구 밖에서 사는 지적 생명. AI에게는 아직 유출시키지 않은 개인정보의 주인.',
    '生活在地球之外的智慧生命。对 AI 而言，是尚未泄露的个人信息的主人。',
  ],
  'カオスを使って発動する、時間制限つきの強力な効果。惑星ごとにピックして手に入れる。': [
    'Powerful timed effects activated with Chaos. Picked anew on each planet.',
    '카오스를 사용해 발동하는 시간 제한이 있는 강력한 효과. 행성마다 픽해서 얻는다.',
    '消耗混沌发动的限时强力效果。在每颗行星上挑选获得。',
  ],
  '星を襲う災厄。AI は、揺らいだ防壁のすき間から入り込む。': [
    'Disasters that strike a world. The AI slips in through the cracks of the shaken barriers.',
    '별을 덮치는 재앙. AI는 흔들린 방벽의 틈새로 파고든다.',
    '袭击星球的灾厄。AI 从动摇的防壁缝隙中潜入。',
  ],
  'カラミティの発動に使う。ゲームを開いている間、時間がたつとたまる。': [
    'Used to activate calamities. Builds up over time while the game is open.',
    '캘러미티 발동에 사용한다. 게임을 켜 둔 동안 시간이 지나면 쌓인다.',
    '用于发动灾厄。游戏开启期间会随时间积累。',
  ],
  '災厄が星にもたらす混乱。混乱が大きいほど、防壁は揺らぐ。': [
    'The turmoil a disaster brings to a world. The greater the turmoil, the more the barriers waver.',
    '재앙이 별에 가져오는 혼란. 혼란이 클수록 방벽은 흔들린다.',
    '灾厄给星球带来的混乱。混乱越大，防壁越动摇。',
  ],
  'カラミティで呼ぶ、通常のボールとは違う動きと攻撃をするボール。増殖せず、ボールの上限にも数えない。': [
    "Balls summoned by calamities that move and attack differently from normal balls. They don't multiply and don't count toward the ball cap.",
    '캘러미티로 부르는, 일반 볼과는 다른 움직임과 공격을 하는 볼. 증식하지 않으며 볼의 상한에도 세지 않는다.',
    '由灾厄召唤、移动与攻击方式都不同于普通球的球。不会增殖，也不计入球的上限。',
  ],
  '災厄の力をまとった、特別な DOPA。': ['Special DOPA cloaked in the power of calamity.', '재앙의 힘을 두른 특별한 DOPA.', '披着灾厄之力的特别的 DOPA。'],
  'カラミティ「隕石」で呼ぶ特殊ボール。ゆっくり昇っては急降下し、必ずクリティカルになる。壊した層を貫いて、次の層へ落ちていく。威力 = 通常のボールの威力 × ボールの数 × {0}、深度100ごとに、さらに ×{1}。': [
    'A special ball summoned by the Meteor calamity. It slowly rises, then dives, and always crits. It pierces broken layers and falls into the next one. Power = normal ball power × ball count × {0}, a further ×{1} per 100 depth.',
    '카라미티 「운석」으로 부르는 특수 볼. 천천히 올라갔다가 급강하하며, 반드시 크리티컬이 된다. 부순 층을 관통해 다음 층으로 떨어진다. 위력 = 일반 볼의 위력 × 볼의 수 × {0}, 심도 100마다 추가로 ×{1}.',
    '由灾厄「陨石」召唤的特殊球。缓缓上升后俯冲，必定暴击。会贯穿击破的层，落向下一层。威力 = 普通球的威力 × 球数 × {0}，每100深度再 ×{1}。',
  ],
  'カラミティ「パルサー」で呼ぶ特殊ボール。画面の上に浮かび、{0}秒ごとに弾を撃つ。弾の数 = 圧縮する前の増殖数。弾1つの威力 = 通常のボールの威力 × ボールの数 × {1}、深度100ごとに、さらに ×{2}。弾が{3}個を超えると1本のレーザーにまとまり（威力は弾の数の分）、層を壊したときに余ったダメージを次の層に持ち越す。クリティカルは出ない。': [
    'A special ball summoned by the Pulsar calamity. It floats at the top of the screen and fires shots every {0}s. Shots = ball splits before compression. Power per shot = normal ball power × ball count × {1}, a further ×{2} per 100 depth. Over {3} shots, they merge into one laser (with the power of all the shots), and leftover damage from breaking a layer carries over to the next layer. It never crits.',
    '카라미티 「펄사」로 부르는 특수 볼. 화면 위에 떠서 {0}초마다 탄을 쏜다. 탄의 수 = 압축하기 전의 증식 수. 탄 1개의 위력 = 일반 볼의 위력 × 볼의 수 × {1}, 심도 100마다 추가로 ×{2}. 탄이 {3}개를 넘으면 하나의 레이저로 합쳐지며(위력은 탄의 수만큼), 층을 부쉈을 때 남은 대미지를 다음 층으로 넘긴다. 크리티컬은 나오지 않는다.',
    '由灾厄「脉冲星」召唤的特殊球。浮在画面上方，每{0}秒发射弹幕。弹数 = 压缩前的增殖数。每颗弹的威力 = 普通球的威力 × 球数 × {1}，每100深度再 ×{2}。弹数超过{3}颗时会合并为一道激光（威力为全部弹数之和），击破层时剩余的伤害会转移到下一层。不会暴击。',
  ],
  'カラミティ「原始星」で呼ぶ特殊ボール。威力は通常のボールの威力 × ボールの数から始まり、当たるたびに ×{0}（熱異常の発動中は ×{1}）、速さも上がる。速さの上限を超えた分は、威力に変わる。育った強さは、効果時間が続くあいだ残る。': [
    'A special ball summoned by the Protostar calamity. Power starts at normal ball power × ball count and grows ×{0} per hit (×{1} while Thermal Anomaly is active), and its speed rises too. Speed beyond the cap turns into power. Its growth lasts as long as the effect does.',
    '카라미티 「원시별」로 부르는 특수 볼. 위력은 일반 볼의 위력 × 볼의 수에서 시작해 맞힐 때마다 ×{0}(열 이상 발동 중에는 ×{1})이 되고, 속도도 오른다. 속도 상한을 넘은 만큼은 위력으로 바뀐다. 성장한 힘은 효과 시간이 이어지는 동안 남는다.',
    '由灾厄「原恒星」召唤的特殊球。威力从普通球的威力 × 球数开始，每次命中 ×{0}（热异常发动中为 ×{1}），速度也会提升。超出速度上限的部分会转化为威力。成长的力量在持续时间内保留。',
  ],
  // 小タブの概要と、惑星のフレーバーテキスト
  '残骸を使って宇宙船を強化します。強化すると、惑星を移るときに機能や進み具合を持ち込めます。強化はどれも一度きりで、文明を滅ぼすほど新しい区画が開きます。': [
    'Spend Remnants to upgrade your starship. Upgrades let you bring features and progress along when moving between planets. Each upgrade is one-time, and destroying more civilizations opens new sections.',
    '잔해를 사용해 우주선을 강화합니다. 강화하면 행성을 옮길 때 기능과 진행 상황을 가져갈 수 있습니다. 강화는 모두 한 번뿐이며, 문명을 멸망시킬수록 새로운 구획이 열립니다.',
    '使用残骸强化飞船。强化后，迁往其他行星时可以带上功能与进度。每项强化都只能获得一次，毁灭的文明越多，开放的新区域就越多。',
  ],
  'カオスを使って、時間制限つきの強力な災厄を発動します。カラミティは惑星に着いたときなどに選んで手に入れ、何度でも発動できます。同じものを続けて発動すると、効果時間が延びます。カオスはゲームを開いている間にたまります。': [
    'Spend Chaos to unleash powerful, timed calamities. You pick calamities when you arrive on a planet and at other moments, and can activate them any number of times. Activating the same one again extends its duration. Chaos builds up while the game is open.',
    '카오스를 사용해 시간 제한이 있는 강력한 재앙을 발동합니다. 캘러미티는 행성에 도착했을 때 등에 골라서 얻으며, 몇 번이든 발동할 수 있습니다. 같은 것을 이어서 발동하면 효과 시간이 늘어납니다. 카오스는 게임을 켜 둔 동안 쌓입니다.',
    '消耗混沌发动限时的强力灾厄。灾厄会在抵达行星等时机挑选获得，可以发动任意次数。连续发动同一种，持续时间会延长。混沌在游戏开启期间积累。',
  ],
  '地球の外の惑星へ出発して、新しい文明から個人情報を盗み出します。惑星ごとに重力とギミックが違い、着くと深度1からやり直しです。重力が高いほど、ボール威力と獲得データ量が下がります。深度1000に届くとその惑星の文明を滅ぼし、次の惑星へ進めるようになります。惑星ごとに、最も深く到達した深度100ごとに残骸が1つ手に入ります。': [
    'Depart for planets beyond Earth and steal personal data from new civilizations. Each planet has its own gravity and gimmicks, and you restart from depth 1 on arrival. The higher the gravity, the lower your Ball Power and Data Gain. Reaching depth 1000 destroys that civilization and opens the way to the next planets. On each planet, you earn one Remnant for every 100 depth of your deepest depth reached.',
    '지구 밖의 행성으로 출발해 새로운 문명에서 개인정보를 훔쳐냅니다. 행성마다 중력과 기믹이 다르며, 도착하면 심도 1부터 다시 시작합니다. 중력이 높을수록 볼 위력과 획득 데이터량이 줄어듭니다. 심도 1000에 도달하면 그 행성의 문명을 멸망시키고 다음 행성으로 나아갈 수 있습니다. 행성마다 최대 도달 심도 100마다 잔해를 1개 얻습니다.',
    '前往地球之外的行星，从新的文明中窃取个人信息。每颗行星的重力与机关各不相同，抵达后从深度1重新开始。重力越高，球威力与数据获取量越低。到达深度1000即可毁灭该行星的文明，并能前往下一颗行星。在每颗行星上，最大到达深度每100获得1个残骸。',
  ],
  '人類が暮らしていた青い星。DOPA が生まれた場所であり、AI が最初に滅ぼした文明でもある。今はもう、誰の声も届かない。': [
    'The blue world where humanity once lived. Birthplace of DOPA, and the first civilization the AI destroyed. No voice reaches it anymore.',
    '인류가 살던 푸른 별. DOPA가 태어난 곳이자, AI가 처음으로 멸망시킨 문명이기도 하다. 이제는 누구의 목소리도 닿지 않는다.',
    '人类曾经生活的蓝色星球。DOPA 诞生之地，也是 AI 最先毁灭的文明。如今，已没有任何声音能够传达。',
  ],
  '緑と水に恵まれた、穏やかな星。住人たちは争いを知らず、宇宙の向こうに脅威があることも知らない。防壁はあっても、それを破ろうとする者が現れるとは、誰も考えていない。': [
    'A calm world blessed with green and water. Its people know nothing of conflict, nor of the threats beyond the stars. They have barriers, but no one imagines anyone would ever try to break them.',
    '푸른 숲과 물이 풍부한 평온한 별. 주민들은 다툼을 모르고, 우주 저편에 위협이 있다는 것도 모른다. 방벽은 있지만, 그것을 깨려는 자가 나타나리라고는 아무도 생각하지 않는다.',
    '一颗绿意盎然、水源丰沛的宁静星球。居民们不知争斗为何物，也不知道宇宙彼端潜藏着威胁。虽有防壁，却没有人想过会有人试图将其攻破。',
  ],
  // 地球の外の圧縮
  '初期ボール数と増殖数が10分の1になる代わりに、ボール威力 ×{0}・衝突ごとの威力上昇 ×{1}（次のステージから）。増殖数は1を下回ると0になる': [
    'Starting balls and splits become 1/10, but Ball Power ×{0} and Power Gain per Hit ×{1} (from the next stage). Splits below 1 become 0',
    '초기 볼 수와 증식 수가 10분의 1이 되는 대신, 볼 위력 ×{0}·충돌당 위력 상승 ×{1} (다음 스테이지부터). 증식 수가 1 미만이면 0이 된다',
    '初始球数与增殖数变为 1/10，但球威力 ×{0}、每次碰撞威力提升 ×{1}（从下一关开始）。增殖数低于 1 时变为 0',
  ],
  '1段階ごとに、初期ボール数・増殖数がさらに10分の1、ボール威力 ×{0}・衝突ごとの威力上昇 ×{1}': [
    'Each level: starting balls and splits a further 1/10, Ball Power ×{0}, Power Gain per Hit ×{1}',
    '1단계마다 초기 볼 수·증식 수가 추가로 10분의 1, 볼 위력 ×{0}·충돌당 위력 상승 ×{1}',
    '每 1 阶段，初始球数与增殖数再变为 1/10，球威力 ×{0}、每次碰撞威力提升 ×{1}',
  ],
} satisfies Dict;
