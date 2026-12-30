'use strict';
// 刃月 v19 故事系统「月落」——纯数据 + 纯函数 helpers（无 DOM；浏览器 classic script / Node vm 均可读）。
// 数据来源：用户原文《刃月》十六关完整故事叙事 · 月落（v19_STORY_SOURCE.md，忠实完整转录；仅清理 &#x662F; → 是）。
// 契约见 v19_SPEC.md §A：STORY + storyChapters / storyEntry / storyOrder / storyUnlocked / storyHint /
// storyProgress / storyNextKey / storyPrevKey。storyRead key 记法：'prologue' | '1'..'16' | 'ending'。

const STORY = {
  title: "月落",
  subtitle: "《刃月》十六关完整故事叙事",
  tagline: "月下 · 刀光 · 生死一瞬",
  endingTagline: "月落 · 刀锈 · 人终于可以活",
  notice: "含完整剧透；仅设一个好结局。",
  prologue: {
    "key": "prologue",
    "kind": "prologue",
    "no": "序幕",
    "title": "一本从不赊账的账",
    "blocks": [
      {
        "p": [
          "三百年前，天上一轮月亮被钉在将圆未圆的位置，再没有圆过，也没有落过。人间称它「不死月」。",
          "那一年大疫与天灾并行，人间推举出**十六位执刃者**登上高天原，与日神**天照**立了一份约："
        ]
      },
      {
        "ul": [
          "**天照借给人间三百年无灾太平，月不落、劫不入；**",
          "**每三十年，须从十六人中「借走」一人的结局，令其下凡重演自己最痛的一夜；**",
          "**若三百年内有人能一路打上高天原、斩断日轮，则契约作废，账两清。**"
        ]
      },
      {
        "p": [
          "这份约最冷的地方在于：**天照从未违约，也从未撒谎。** 她不杀人、不夺魂、不设陷阱。她只做一件事——**借走「结局」**。",
          "被借走结局的人不会老、不会真正死去，也不能改变自己的行为。他们被固定成某个舞台上的守关者，一遍又一遍重演自己一生中那一夜：举刀、追信、封门、落笔、松不开的手。谁击败他、夺走他的兵器，谁就替他「签收」了那份结局，他才得以真正停下。",
          "而兵器上会留下那份执念。",
          "于是就有了**白夜**。",
          "白夜不是天选的救世主。每一轮，都是同一个被天照借走名字的人，从枫月台醒来，白发、失忆、只持一把太刀「月影」与一把不知是谁留下的折扇。他往上走，一路斩落十六位执刃者，一路把十六把兵器挂到自己腰间——他以为自己是在变强，实际上是在**替十六个人背债**。",
          "**夺武机制的真实含义：你赢一次，就多背一个人的人生。**",
          "到第十六关时，站在日轮面前的已经不只是白夜，而是十六份执念叠成的一个「人」。天照要收的从来不是他的命，是他终于攒够分量、可以一次性结清的**一个完整的人间愿望**。"
        ]
      }
    ]
  },
  acts: [
    {
      "id": 1,
      "no": "第一幕",
      "name": "月下",
      "levels": [
        1,
        2,
        3,
        4
      ],
      "theme": "人间最后一夜的余烬",
      "advance": "白夜重学挥刀；前三人的死都是「没能放下」；第四人第一次照见自己的愧"
    },
    {
      "id": 2,
      "no": "第二幕",
      "name": "蚀日",
      "levels": [
        5,
        6,
        7,
        8
      ],
      "theme": "契约开始渗血",
      "advance": "慢刀与快刀出现，是判笔不再掩饰；第八关站着**上一轮的白夜**"
    },
    {
      "id": 3,
      "no": "第三幕",
      "name": "黄泉",
      "levels": [
        9,
        10,
        11,
        12
      ],
      "theme": "死人开始说话",
      "advance": "引渡、铸兵、画影、清账；白夜得知自己腰上的兵器全是「送葬」"
    },
    {
      "id": 4,
      "no": "第四幕",
      "name": "天劫",
      "levels": [
        13,
        14,
        15,
        16
      ],
      "theme": "账本摊开",
      "advance": "记名官、观星官、收Last账者，最后轮到债权方天照自己"
    }
  ],
  chapters: [
    {
      id: 1,
      key: "1",
      kind: 'chapter',
      level: 0,
      act: 1,
      place: "枫月台",
      boss: "赤鬼",
      weapon: "鬼丸",
      weaponKind: "大太刀",
      size: 1.35,
      title: "枫月台 · 赤鬼 · 鬼丸",
      mantra: "举了三次，没落下的刀",
      blocks: [
        { h: "生前", p: ["初代十六执刃者中守枫月台的消防卒「赤」。城破前他奉命点火烧城以断疫路，火起时妻儿还在城里。他举了三次刀，三次都没能落下；最后那一刀是天照替他落的。"] },
        { h: "被固定的一夜", p: ["他永远在枫月台重演「横斩 → 冲进火里 → 再横斩」——三连、无快慢刀，因为一个举不起刀的人没有快慢可言。「赤焰劫」不是他的招，是从他刀上泼出来的那场火。"] },
        { h: "夺武", p: ["鬼丸落进白夜手里，刀身还是温的。"] },
        { h: "教学关", p: ["教学关的真实含义：按 K 弹反，即**第一次不硬接命运**。"] },
      ],
      quote: { who: "赤鬼", text: "别学我……举了刀，就再也放不下了。" },
    },
    {
      id: 2,
      key: "2",
      kind: 'chapter',
      level: 1,
      act: 1,
      place: "幽篁谷",
      boss: "影鸦",
      weapon: "鸦羽",
      weaponKind: "双短刃",
      size: 1,
      title: "幽篁谷 · 影鸦 · 鸦羽",
      mantra: "追一片送不到的羽毛",
      blocks: [
        { h: "生前", p: ["替大户送密信的斥候。竹林尽头她发现全城已死，唯一活着递出回信的信使，是她自己亲手射落的。她把一封假捷报送回了家，换来一家子的爵位，也换来整座幽篁谷被封谷饿死。"] },
        { h: "被固定的一夜", p: ["她永远在竹间追一片送不到的羽毛。贴地风刃与飞羽刃，是她射出去又被风卷回来的信；后手连段与上挑，是她一次次回身想改口却改不了。"] },
        { h: "夺武", p: [] },
      ],
      quote: { who: "影鸦", text: "你替我送到了吗？……没送到就好。" },
    },
    {
      id: 3,
      key: "3",
      kind: 'chapter',
      level: 2,
      act: 1,
      place: "雪见神社",
      boss: "霜牙",
      weapon: "霜月",
      weaponKind: "冰刃太刀",
      size: 1,
      title: "雪见神社 · 霜牙 · 霜月",
      mantra: "妹妹早死了，雪却没停",
      blocks: [
        { h: "生前", p: ["神社巫女。妹妹染疫将死，她向月立誓「替她受一冬」，一冬变成三百年。妹妹早死了，雪却没停。"] },
        { h: "被固定的一夜", p: ["冰棘锁住脚下的人，不让任何人走出神社——当年她没能拦住妹妹出门。半血后的三连霜华阵，是她一遍遍把妹妹叫回屋里的三声。"] },
        { h: "夺武", p: ["雪停了一瞬。"] },
      ],
      quote: { who: "霜牙", text: "雪停了……原来她早就不冷了。" },
    },
    {
      id: 4,
      key: "4",
      kind: 'chapter',
      level: 3,
      act: 1,
      place: "惊雷渡",
      boss: "雷鸦",
      weapon: "雷切",
      weaponKind: "雷刃",
      size: 1,
      title: "惊雷渡 · 雷鸦 · 雷切",
      mantra: "每一次回头都来不及",
      blocks: [
        { h: "生前", p: ["渡口摆渡人，兼替追兵卖渡客。最后一夜他救了一个孩子，却把孩子的父亲推下船。"] },
        { h: "被固定的一夜", p: ["落雷无法格挡，是他每一次回头都来不及的愧；瞬步绕背与擒拿，是他一辈子从背后捅的人，最后捅到自己的影子。四连快节奏，全是「来不及」。"] },
        { h: "夺武", p: [] },
      ],
      quote: { who: "雷鸦", text: "渡票我收了……可那一程，我没渡过去。" },
    },
    {
      id: 5,
      key: "5",
      kind: 'chapter',
      level: 4,
      act: 2,
      place: "焚城关",
      boss: "狱鬼",
      weapon: "狱炎",
      weaponKind: "鬼金棒",
      size: 1.9,
      title: "焚城关 · 狱鬼 · 狱炎",
      mantra: "一整座门压在他肩上",
      blocks: [
        { h: "生前", p: ["守城门卒。城破时他奉命点燃火药，却先从里面把城门锁死。他不是忠于谁，是怕门一开，城外的人看见城里已经没人了。"] },
        { h: "被固定的一夜", p: ["他烧着一座空城。双焰浪连续两次袭来——第一次烧敌人，第二次烧自己；熔岩依次喷发，是城门下没冷透的炭。1.9× 的体型不是威压，是「一整座门压在他肩上」。"] },
        { h: "夺武", p: [] },
      ],
      quote: { who: "狱鬼", text: "别开门……门后什么都没有了。" },
    },
    {
      id: 6,
      key: "6",
      kind: 'chapter',
      level: 5,
      act: 2,
      place: "蚀日天宫",
      boss: "蚀日天君",
      weapon: "蚀日剑",
      weaponKind: "神剑·剑气",
      size: 1.15,
      title: "蚀日天宫 · 蚀日天君 · 蚀日剑",
      mantra: "只要账算得平，死人不算什么",
      blocks: [
        { h: "生前", p: ["初代十六人里最会讲道理的一位，替天照拟了那份三百年契约的祭司。他把「每三十年借走一人」写进礼制，称作「神恩」。他并不觉得自己骗了谁——他真的相信，只要账算得平，死几个人不算什么。"] },
        { h: "被固定的一夜", p: ["**快慢刀自这一关起出现**，因为判笔不再掩饰。慢刀的长蓄力，是落笔前那一停；万剑阵与双月斩，是他替天照签下的成千上万个名字。落星与弦月斩之后半血觉醒「万剑 / 夜 / 剑雨」，是账页翻到了背面。"] },
        { h: "夺武", p: [] },
      ],
      quote: { who: "蚀日天君", text: "我算过三百年……没算到会有人来跟我算账。" },
    },
    {
      id: 7,
      key: "7",
      kind: 'chapter',
      level: 6,
      act: 2,
      place: "无间渊",
      boss: "夜叉",
      weapon: "冥狱",
      weaponKind: "锁镰·拉拽",
      size: 1,
      title: "无间渊 · 夜叉 · 冥狱",
      mantra: "松一次，整本账就塌了",
      blocks: [
        { h: "生前", p: ["契约的狱卒，负责把「违约或反悔」的人拖回约里。三百年他拖过十六个自己，每一个都求他松手，他一次也没松——松一次，整本账就塌了。"] },
        { h: "被固定的一夜", p: ["锁镰的拉拽，是他把人拖下去的动作；冰、火、雷三试炼是他审过的三种死法；半血后霜华阵与连锁落雷，是深渊开始连坐。钩斩 → 回身 → 横掠 → 慢横 → 快突，像一条从不松口的链。"] },
        { h: "夺武", p: [] },
      ],
      quote: { who: "夜叉", text: "别挣……松了链子，下头就没人替你记着了。" },
    },
    {
      id: 8,
      key: "8",
      kind: 'chapter',
      level: 7,
      act: 2,
      place: "太虚之巅",
      boss: "蚀日·真",
      weapon: "蚀日神剑",
      weaponKind: "终焉神剑",
      size: 1.4,
      title: "太虚之巅 · 蚀日·真 · 蚀日神剑",
      mantra: "上一个自己",
      blocks: [
        { h: "生前", p: ["**上一轮的白夜。**", "他走完过十五关，站在这里砍下了日轮的一角；最后一瞬，天照借走了他的名字，把他固定成这一关的守门人。他记得所有事，所以他的打法与玩家如出一辙：闪身斩、快横、慢斜、快回身、慢重劈，破防、擒拿、瞬步背刺——全是你自己练出来的招。蚀月光束跳不过，只能看清再闪：那是「认出自己」的一击。"] },
        { h: "叙事功能", p: ["第二幕的刀口。击败他、夺回蚀日神剑，白夜第一次听见对方用他自己的声音喊出一个被借走的名字，但风太大，没听清。"] },
      ],
      quote: { who: "蚀日·真", text: "别再往上走了……上一个我，也是这么想的。" },
    },
    {
      id: 9,
      key: "9",
      kind: 'chapter',
      level: 8,
      act: 3,
      place: "三途川",
      boss: "鬼灯",
      weapon: "鬼灯",
      weaponKind: "长枪",
      size: 1.05,
      title: "三途川 · 鬼灯 · 鬼灯",
      mantra: "最后把自己的名字也数丢了",
      blocks: [
        { h: "生前", p: ["三途川的引渡女，替契约收殓「被借走结局」的人。三百年她数过每一具没能过河的尸骨，最后把自己的名字也数丢了。"] },
        { h: "被固定的一夜", p: ["彼岸花与血樱从脚下冒出，鬼火缓缓飘来——不是拦你，是想让你停下来听她报一个名字；长枪突刺极远，是她替亡者「点名」的方式。她的被动「黄泉引」攻击吸血，实为从每一个倒下的人身上取回一点点自己遗失的名字。"] },
        { h: "夺武", p: [] },
      ],
      quote: { who: "鬼灯", text: "你腰上那几把……都是我送过的。这把也给你。" },
    },
    {
      id: 10,
      key: "10",
      kind: 'chapter',
      level: 9,
      act: 3,
      place: "黑铁狱",
      boss: "铁牛",
      weapon: "裂岩",
      weaponKind: "战斧",
      size: 2.4,
      title: "黑铁狱 · 铁牛 · 裂岩",
      mantra: "每铸一把，浇进一个名字",
      blocks: [
        { h: "生前", p: ["铸兵的匠奴，十六把兵器全出自他手。熔到最后一炉时他发现：每铸一把，就有一个活人的名字被浇进铁里。他故意把炉子锻塌，压断了自己的脊背。"] },
        { h: "被固定的一夜", p: ["2.4× 的铁像立在黑铁狱，贴地震地波是他的锤声，依次喷发的熔岩是炉里没冷透的铁。他每挨一刀，都有一块铁被从身上剜走——**白夜腰上的兵器越齐，他便越碎**。"] },
        { h: "夺武", p: [] },
      ],
      quote: { who: "铁牛", text: "这些刀……本来都不该有刃。" },
    },
    {
      id: 11,
      key: "11",
      kind: 'chapter',
      level: 10,
      act: 3,
      place: "镜月湖",
      boss: "白露",
      weapon: "霜羽",
      weaponKind: "长弓",
      size: 1,
      title: "镜月湖 · 白露 · 霜羽",
      mantra: "画尽重逢，却画不出自己",
      blocks: [
        { h: "生前", p: ["宫中替人「照影」的画师，能把人心里最想再见一次的亡者画到湖面上。三百年她画过无数重逢，却从没画过自己——她的影子被天照借走了，镜月湖里照不出她。"] },
        { h: "被固定的一夜", p: ["成排箭雨是她一幅幅撕掉的画；冰锥与冰棘是来不及落完的墨；她瞬步绕背放箭，只为逼你回头看一眼湖：湖里没有她，只有一整排等着被画完的人。"] },
        { h: "夺武", p: [] },
      ],
      quote: { who: "白露", text: "别看湖……看了就会想起来，自己也是被画出来的。" },
    },
    {
      id: 12,
      key: "12",
      kind: 'chapter',
      level: 11,
      act: 3,
      place: "血枫林",
      boss: "夜枭",
      weapon: "夜枭",
      weaponKind: "双镰",
      size: 1,
      title: "血枫林 · 夜枭 · 夜枭",
      mantra: "想被永远罚在林子里",
      blocks: [
        { h: "生前", p: ["替契约「清账」的杀手，也是十六人中**唯一主动请求被借走结局**的一个——他杀过太多人，想被永远罚在林子里。"] },
        { h: "被固定的一夜", p: ["血樱成片炸开，是他刀下开过的花；机关刃与飞羽刃贴地飞旋，是他二十年磨出来的手法；半血后箭雨加入，是他终于把弓也拿了起来，不再只靠一双手。他恨白夜来终结他：夺走双镰等于替他「赦免」，而他坚信自己不配。"] },
        { h: "夺武", p: [] },
      ],
      quote: { who: "夜枭", text: "我不是败给你……是终于有人肯替我收刀了。" },
    },
    {
      id: 13,
      key: "13",
      kind: 'chapter',
      level: 12,
      act: 4,
      place: "铜雀台",
      boss: "铜雀",
      weapon: "铜雀",
      weaponKind: "连弩",
      size: 1,
      title: "铜雀台 · 铜雀 · 铜雀",
      mantra: "账不能错，可这一格刻不深",
      blocks: [
        { h: "生前", p: ["司掌契约「记名」的机关官。三百年的名字全刻在铜雀台的齿轮上，每转一格，就有一人被放下去重演那一夜。"] },
        { h: "被固定的一夜", p: ["六连快弩（三快突→慢突→快横→快斜）是账页翻动的声音；机关刃横冲、箭雨成排、日蚀光柱只能闪避——那是刻刀落下时不容商量的准头。他不是恶人，只是「账不能错」这五个字本身。在你踏上台的那一刻，他就把这一轮也刻了进去。"] },
        { h: "夺武", p: [] },
      ],
      quote: { who: "铜雀", text: "刻上了……可这一格，我怎么刻不深？" },
    },
    {
      id: 14,
      key: "14",
      kind: 'chapter',
      level: 13,
      act: 4,
      place: "陨星原",
      boss: "星陨",
      weapon: "陨星",
      weaponKind: "方天戟",
      size: 1.25,
      title: "陨星原 · 星陨 · 陨星",
      mantra: "每一戟都指向天上的钉子",
      blocks: [
        { h: "生前", p: ["观星官，最早算出「月亮被钉死了三百年」的人。他把星图呈上高天原，得到的回应是一场陨星雨，把他与整座观星台一并砸进原野。"] },
        { h: "被固定的一夜", p: ["陨石成片砸落、落星雨与震地波接连而至，方天戟横扫半个场地——天象本身在替神抹掉证词。但他在死前把星图塞进了白夜手里：**你之所以一路知道该往哪儿走，不是直觉，是他用命递上来的路。** 长突→横扫→跳斩→快突→慢重劈，每一戟都指向天上那个钉子。"] },
        { h: "夺武", p: [] },
      ],
      quote: { who: "星陨", text: "我看见过月亮落下去的样子……你替我走到那儿吧。" },
    },
    {
      id: 15,
      key: "15",
      kind: 'chapter',
      level: 14,
      act: 4,
      place: "九幽鬼门",
      boss: "阎罗",
      weapon: "九幽",
      weaponKind: "战锤",
      size: 2.2,
      title: "九幽鬼门 · 阎罗 · 九幽",
      mantra: "过门的人，都得留下点什么",
      blocks: [
        { h: "生前", p: ["鬼门后收Last账的人。三百年所有「被借走结局」者都在他身后排队，他是最后一道门。"] },
        { h: "被固定的一夜", p: ["鬼火、日蚀光柱、震地波轮番落下；半血后彼岸花与陨石齐至——门要关了，所有没结清的账都会被封进阴里。2.2× 沉重而清晰的长前摇，是他在等你自己承认：腰上十六把兵器，一把都不清白。慢重劈 → 快横 → 慢重劈 → 快蹲 → 慢重劈，一记一记，都是注销的印。"] },
        { h: "夺武", p: [] },
      ],
      quote: { who: "阎罗", text: "过门的人……都得留下点什么。你留下的是自己吧。" },
    },
    {
      id: 16,
      key: "16",
      kind: 'chapter',
      level: 15,
      act: 4,
      place: "高天原",
      boss: "天照",
      weapon: "日轮",
      weaponKind: "日轮神剑",
      size: 3,
      title: "高天原 · 天照 · 日轮",
      mantra: "一字不改的三百年",
      blocks: [
        { h: "她是谁", p: ["不是魔神，是**「绝不赊账」的日轮本身**。三百年前人间自己签了字，她便一字不改地执行了三百年。她给过十六次机会，也借走过十六个结局；她一次都没有多取，也一次都没有宽免。"] },
        { h: "最终战", p: ["七连 + 极快慢刀——快横、快突、快斜（三百年的催账）→ 长停慢重劈（落笔注销的一瞬）→ 快横、快回身 → 慢斜（日轮终于落下）。光柱、陨石、血樱、箭雨与震地波轮番降临：**那全是你这一路夺来的十六把兵器，一件件在她手里还给你。**", "白夜最后斩断日轮用的不是任何一把夺来的神兵，而是最初那把太刀「月影」——**一闪**，瞬身到她身后，极细的一线横断。因为走到这里他终于明白：要斩的不是神，是那个「必须永远有人替别人付账」的旧约。"] },
      ],
      quote: { who: "天照（日轮碎裂前）", text: "我没有欠你们。是你们不敢不签。" },
    },
  ],
  ending: {
    "key": "ending",
    "kind": "ending",
    "no": "终章",
    "title": "月落",
    "subtitle": "好结局 · 仅此一个",
    "blocks": [
      {
        "p": [
          "日轮断，被钉死三百年的月亮第一次真正落下。契约的账面归零。",
          "**没有人复活，也没有谁得到宽恕。**",
          "十六位执刃者在同一刻从各自重演的那一夜里醒来：赤鬼终于放下鬼丸；霜牙的雪停了；影鸦听见竹林外风把信带走了；白露在镜月湖里第一次照见自己；蚀日·真叫出了白夜那个被借走的名字，然后散去；铁牛塌下去的炉子凉了；铜雀台上那一格怎么也刻不深的名，自己淡了。",
          "**白夜腰间的十六把兵器一把接一把锈断、化灰。**",
          "执念一散，兵器就只是铁。他每走一步，背上便轻一分，也空一分。",
          "天照没有死。日轮碎后，她第一次变成了不再需要任何人付账的寻常日光，照在人间——既不平分苦难，也不抹掉苦难。三百年被「不死月」挡在门外的一切，终于重新来到：有瘟疫，有饥荒，有离别，但也有真正会落下去的夜、和真正会升起来的早晨。",
          "最后一幕，白夜回到枫月台，把最初那把太刀插进土里，给十六个空刀位各立一块**无字木牌**。没有名字，是因为这一轮之后，再没人需要被记在账上。",
          "然后他卸下所有兵器，走下山，进了一个不知道「白夜」是谁的镇子。有人在门前晾衣，有孩子追着萤火跑，没人需要他拔刀。他坐下来，吃了一顿不是在路上、也不是为了赶去下一关的饭。"
        ]
      }
    ],
    "quotes": [
      "月落之后，没有人再替谁欠着命。",
      "刀都锈了，人终于可以活。"
    ]
  },
};

// —— helpers（纯函数；不改 STORY；浏览器顶层函数自动挂 window）——
// 章节数组（按 id 升序；返回副本，改返回值不影响 STORY.chapters）。
function storyChapters() {
  return STORY.chapters.slice().sort((a, b) => a.id - b.id);
}
// 规范 key：'prologue' | '1'..'16' | 'ending'（数字 1..16 也接受）；非法 → null。
function storyKeyOf(key) {
  if (key == null) return null;
  const s = typeof key === 'number' ? (Number.isInteger(key) ? String(key) : '') : String(key).trim();
  if (s === 'prologue' || s === 'ending') return s;
  return storyOrder().includes(s) ? s : null;
}
// 阅读顺序：序幕 → 1..16 章 → 终章。
function storyOrder() {
  return ['prologue', ...storyChapters().map((c) => String(c.id)), 'ending'];
}
// 取条目（序幕 / 章节（key 可为 1..16 或 '1'..'16'） / 终章）；返回条目自带 kind 与规范化 key；非法 → null。
function storyEntry(key) {
  const k = storyKeyOf(key);
  if (!k) return null;
  if (k === 'prologue') return STORY.prologue;
  if (k === 'ending') return STORY.ending;
  return STORY.chapters.find((c) => String(c.id) === k) || null;
}
// 解锁判定：序幕恒 true；章节 n = cleared >= n；终章 = cleared >= 16。cleared 为已通关数（0..16）。
function storyUnlocked(key, cleared) {
  const k = storyKeyOf(key);
  if (!k) return false;
  if (k === 'prologue') return true;
  const n = Math.max(0, Math.min(16, Math.floor(Number(cleared) || 0)));
  return n >= (k === 'ending' ? 16 : Number(k));
}
// 锁定提示：章节 → 「击败第 N 关后解锁」；终章 → 「通关第十六关（终章）后解锁」；序幕/非法 → 空串。
function storyHint(key) {
  const k = storyKeyOf(key);
  if (!k || k === 'prologue') return '';
  return k === 'ending' ? '通关第十六关（终章）后解锁' : '击败第 ' + k + ' 关后解锁';
}
// 把 read（数组 / Set / 逗号或空白分隔字符串）规范成合法 key 的 Set（只保留 prologue / 1..16 / ending，去重）。
function storyReadSet(read) {
  const out = new Set();
  const add = (v) => {
    const k = storyKeyOf(v);
    if (k) out.add(k);
  };
  if (read instanceof Set || Object.prototype.toString.call(read) === '[object Set]') read.forEach(add);
  else if (Array.isArray(read)) read.forEach(add);
  else if (typeof read === 'string') read.split(/[\s,，;；]+/).forEach(add);
  return out;
}
// 进度：{ total:16, unlockedChapters, endingUnlocked, read:[按阅读序], unread:[已解锁未读的章节+终章], newCount }。
// 说明：prologue 默认算已读、不计入 unread/newCount；new 只统计已解锁且未读的章节 + 终章；read 返回规范化后的已读 key（含 prologue）。
function storyProgress(cleared, read) {
  const n = Math.max(0, Math.min(16, Math.floor(Number(cleared) || 0)));
  const readSet = storyReadSet(read);
  const order = storyOrder();
  const readArr = order.filter((k) => readSet.has(k));
  const unread = order.filter((k) => k !== 'prologue' && storyUnlocked(k, n) && !readSet.has(k));
  return {
    total: 16,
    unlockedChapters: n,
    endingUnlocked: n >= 16,
    read: readArr,
    unread,
    newCount: unread.length,
  };
}
// 相邻 key（含序幕/终章；无则 null）。
function storyNextKey(key) {
  const k = storyKeyOf(key);
  if (!k) return null;
  const order = storyOrder();
  const i = order.indexOf(k);
  return i >= 0 && i < order.length - 1 ? order[i + 1] : null;
}
function storyPrevKey(key) {
  const k = storyKeyOf(key);
  if (!k) return null;
  const i = storyOrder().indexOf(k);
  return i > 0 ? storyOrder()[i - 1] : null;
}
