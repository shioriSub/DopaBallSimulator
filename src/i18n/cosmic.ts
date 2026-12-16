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
  '損': ['Drawback', '손해', '代价'],
  '得': ['Benefit', '이득', '好处'],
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
} satisfies Dict;
