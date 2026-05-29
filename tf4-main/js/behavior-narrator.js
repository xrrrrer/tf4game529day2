// === js/behavior-narrator.js — AI行为剧情叙述系统 v1.0 ===
// Phase 4: 当NPC行为执行后，自动生成叙事文本并写入时间线
// 加载顺序: 在 ai-behavior-system.js 之后、game-engine.js 之前
// 实际: index.html 中在 debug-monitor.js 之后加载

var BehaviorNarrator = (function(){
    'use strict';

    // ============ 叙事模板库 ============
    // 每个 behavior 至少3条模板，支持 {npcName} {targetName} 变量
    // 风格：韩团练习生·青春群像·微情绪流动

    var NARRATIVE_TEMPLATES = {

        // --- 感情类 ---

        cold_war: [
            "{npcName}今天明显拉开了距离，训练时站到了最边上，全程低着头没看任何人。",
            "{npcName}的背包被挪到了角落，他犹豫了一下，没有拿回来。休息时间一个人对着镜子反复练同一个动作。",
            "走廊里{targetName}从对面走来，{npcName}突然拐进了洗手间——速度很快，像逃跑一样。",
            "{npcName}戴上了耳机，把音量调到最大。队友跟他说话时，他只是轻轻摇头，笑了笑，那个笑很薄。",
            "练习室里{targetName}说了句什么，{npcName}从旁边经过时脚步顿了一下，然后径直走了出去。门在身后缓缓合上。",
            "{npcName}今天在群聊里只发了三个字——「知道了」。像是隔着一层很厚的玻璃在说话。",
            "休息时间大家都在分享零食，{npcName}从包里掏出一袋软糖放在桌上，自己一颗没吃。{targetName}拿了一颗。",
            "{npcName}趴在窗台上看外面下雨，雨滴砸在玻璃上又滑下去。有人叫他去吃饭，他说「不饿」。"
        ],

        high_love_approach: [
            "{npcName}不知什么时候坐到了{targetName}旁边——没有刻意，像是在那里很久了。递过来一瓶拧好盖的水。",
            "练习结束，{npcName}喊住了{targetName}，说「你今天的第二段副歌特别稳」。说完眼睛亮了一下，很快又看向别处。",
            "{npcName}今天穿了{targetName}上次说好看的那件卫衣。他自己大概也没意识到。",
            "{npcName}在休息时给{targetName}的杯子里续了温水，动作很轻，轻到没人发现。",
            "{npcName}的手机闹钟响了，铃声是{targetName}最喜欢的歌。他飞快地按掉了，耳朵尖有点红。",
            "排练结束后{targetName}的毛巾找不到了，{npcName}从包里抽出一条干净的递过去。「新的，没用过。」",
            "{npcName}今天在练习室多留了半小时，{targetName}也没走。两个人隔着一段距离各自拉伸，但谁都没开口要走。",
            "{npcName}路过便利店时多买了一瓶草莓牛奶——{targetName}上次随口说好喝的那个牌子。结账时在想什么，收银员叫了他两次。"
        ],

        secret_crush: [
            "{npcName}在{targetName}说话时，手里的水瓶转了又转，一次也没抬眼，但嘴角始终微微抿着。",
            "有人在群里发了{targetName}的练习视频，{npcName}点了收藏——两秒后又取消了，假装只是路过。",
            "{npcName}的手机壁纸是练习室的合照。{targetName}刚好站在他旁边，刚好是画面里唯一清晰的脸。",
            "{npcName}今天在镜子前多站了十分钟——{targetName}就在斜后方练舞，两个人的影子偶尔交叠。",
            "{npcName}写了一段歌词在备忘录里，写完之后又删掉了。只留了一个标题：「关于你」。",
            "队员们在聊理想型，问到{npcName}时他支吾了半天，最后说了句「会跳舞的」。好几个人笑了，{targetName}没笑。",
            "{npcName}翻到了{targetName}三个月前的朋友圈，每一条都看了，但一条点赞都没留下。像一阵风，吹过了不惊动任何树叶。",
            "练习室的空调坏了，{targetName}热得把外套脱了。{npcName}把唯一一台风扇转了个方向——动作很小，然后继续练自己的。"
        ],

        avoid_eye_contact: [
            "{npcName}和{targetName}的视线在空中碰了一瞬，{npcName}立刻低头翻起了手机——屏幕上什么消息也没有。",
            "排舞时两个人被分到了相邻站位，{npcName}的每个动作都偏离了半个节拍——手肘擦过{targetName}的袖口时，迅速收了回来。",
            "{npcName}今天没有跟{targetName}说一个字。但每次{targetName}路过，他握紧水瓶的手指节都发白。",
            "休息时间{targetName}坐到了{targetName}常坐的位置旁边，{npcName}站起来——去了练习室的另一边，耳机线缠了两圈才解开。",
            "{npcName}在走廊转角听到{targetName}的声音，停了两秒，然后转身往反方向走了。假装要去另一头的洗手间。",
            "有队友问{npcName}怎么最近不怎么跟{targetName}说话了，{npcName}笑了笑说「没有啊」。然后低头喝了口水，喝了好久。",
            "队员们在玩真心话大冒险，{npcName}被问到在场最在意的人是谁。他选了喝酒——一大杯，一口闷了。",
            "{npcName}今天戴了口罩训练，说是有点感冒。但{targetName}靠近时他的呼吸节奏明显变了。口罩遮住了大半张脸，眼睛露在外面的部分很亮。"
        ],

        jealous_outburst: [
            "{npcName}把水瓶重重放到桌上，声响让好几个队友都看了过来。{targetName}望了他一眼，{npcName}说「没事」，但语气不是。",
            "练习时{targetName}和另一个队友配合了一段，{npcName}站在后排，动作突然变得很用力——像是跟地板有仇。",
            "{npcName}今天在群聊里回了三句话，每一句都在呛{targetName}。群里沉默了很久。",
            "有人问{targetName}晚上的加练去不去，{npcName}抢在前面说「我去」。那两个字像是从牙缝里挤出来的。",
            "{npcName}在休息室里看到{targetName}和别人靠得很近地在看手机，突然站起身来，椅子刮过地面的声音很刺耳。",
            "{npcName}今天的舞步比平时凶狠太多了——指导老师说「很有力度」，但没人注意他每次发力前都会先看{targetName}一眼。",
            "{npcName}在厕所里对着镜子深呼吸了五次。出来的时候眼眶有点红，但表情已经完全收好了。",
            "{npcName}把自己关在录音棚里一个人唱了很久，选了一首关于背叛的歌。外放的声音大到走廊里都能听到。"
        ],

        silent_observe: [
            "{npcName}安静地坐在练习室最远的角落里，目光穿过镜子的反射，落在{targetName}的背影上，一动不动。",
            "有人注意到{targetName}今天状态不太好。{npcName}是第一个发现的——从早上开始就时不时往那边看，但什么都没说。",
            "{npcName}翻着手机相册，停在了一张合照上，拇指轻轻划过{targetName}的脸。很快又锁了屏。",
            "晚餐时间{targetName}最后一个走进食堂，{npcName}面前的饭菜已经凉了，他才拿起筷子。",
            "{npcName}注意到{targetName}今天穿了新鞋，看了两秒，什么都没说。但当天晚上他的搜索记录多了一条那个牌子的鞋。",
            "队员们在讨论年末舞台的站位，{npcName}一直没插嘴。但散会后他在白板上重新画了一个阵型——{targetName}在正中间。画完擦掉了。",
            "{npcName}在{targetName}的社交主页上停留了很久，从最近的动态翻到了三年前的第一条。退出后清空了浏览记录。",
            "{npcName}今天带了两把伞。果然下雨了，他看见{targetName}站在屋檐下，犹豫了一下还是把伞放回了包里。另一个队友先递了伞。"
        ],

        // --- 团队类 ---

        support_teammate: [
            "{npcName}走到{targetName}身后，轻轻拍了拍他的肩膀。「刚才那段你跳得很好的」。说完自然地站在了他旁边。",
            "休息时间{npcName}主动拉着{targetName}复盘上轮走位，用手机画了三个路线图，末了补了一句「你能行」。",
            "{npcName}看到{targetName}对着镜子反复练一个转身，走过去示范了两遍。两个人练到别的队友都走了。",
            "{npcName}买了两个人的咖啡，把热的那杯递给了{targetName}。「你早上嗓子有点紧，别喝凉的」。",
            "练习后{targetName}坐在地上喘气，{npcName}蹲下来递了条毛巾。「别急，慢慢来」。语气很轻，像是怕惊动什么。",
            "{npcName}在队内开会时主动帮{targetName}解释了一个失误：「那个动作本来就容易错，我之前也练了三天。」",
            "深夜{targetName}在群里发了一句「睡不着」，{npcName}秒回了一个月亮表情。然后私信发了三条——全是猫咪视频。",
            "{npcName}注意到{targetName}的护膝有点旧了，第二天带了一副新的放在他柜子里。没署名，但{targetName}看了他一眼。"
        ],

        practice_together: [
            "{npcName}和{targetName}约好了晚上加练，两个人的节拍器同步闪烁，像心跳叠在一起。",
            "练习室里{targetName}和{npcName}一遍遍对着同一段编舞，汗水滴在地板上，两个人都没停。",
            "{npcName}练到一半突然转过身对{targetName}说「咱们再来一遍」。已经是第十遍了，{targetName}点了点头。",
            "两个影子在练习室的灯光下来回交错，{npcName}和{targetName}的呼吸声慢慢变成了同一个节奏。",
            "凌晨一点，保安来赶人了。{npcName}和{targetName}收拾东西时相视一笑——那种笑，不需要任何理由。",
            "{npcName}把自己的蓝牙音箱带来了，放了首很老的练习曲。{targetName}说「这首歌我也练过」，然后两个人一起哼了出来。",
            "练到最后两个人都躺在地上看天花板，{npcName}突然说「咱们下个月的舞台一定会炸」。{targetName}「嗯」了一声，然后两个人又笑了。",
            "{npcName}从口袋里掏出两颗润喉糖，一颗给自己，一颗递给{targetName}。糖纸的声音在空旷的练习室里很脆很脆。"
        ],

        compete_for_center: [
            "{npcName}临时把自己的站位往前调了半步——刚好遮住{targetName}在镜子里的角度。指导老师皱眉看了他一眼。",
            "评分表贴出来的瞬间，{npcName}第一个凑上去看。他找的不是自己的排名，是{targetName}的。",
            "{npcName}今天穿了最新的练习鞋，选了最亮的配色。整晚都在对着镜子练表情管理。",
            "自由练习时间{npcName}站到了舞台正中央，音响声音开得很大。{targetName}在侧边看了很久，没有说话。",
            "{npcName}在分组时主动选了B组——因为{targetName}在A组。他说「我想换个风格」，但所有人都知道原因。",
            "月末测评前{npcName}加练了整整一周，每天最后一个走。不是为了拿第一，是为了比{targetName}高哪怕零点一分。",
            "{npcName}在自由练习时特意选了一段{targetName}最拿手的编舞，当着所有人的面跳了一遍——跳得比任何一次都认真。",
            "{npcName}和{targetName}被点名一起示范新动作，两个人从始至终没有对视。但结束后在场的人不约而同鼓了掌。"
        ],

        // --- 心理类 ---

        withdraw_social: [
            "{npcName}今天没有加入任何闲聊。队员们围着吃夜宵时，他一个人坐在窗边，把耳机塞得很深。",
            "有人在群聊里圈了{npcName}，他一直没回。手机屏幕亮了又暗，他看都没看一眼。",
            "{npcName}今天请了假，说是不舒服。队友去敲门时听到里面放着很轻的钢琴曲，没有人应。",
            "休息时间{npcName}把自己关在了练习室的小隔间里，窗帘拉得很紧。外面的笑声一阵一阵传进来。",
            "{npcName}在食堂端着餐盘站了一会儿，看到队员们围在一起坐满了，转身去了角落的单人桌。",
            "{npcName}今天穿了件有帽子的卫衣，帽子拉得很低。训练时全程没摘，指导老师叫了他两次他才掀开。",
            "{npcName}在走廊里遇到队员时微微点了一下头——连嘴都没张开。他最近的话越来越少，像是被什么东西压住了。",
            "有人在{targetName}的柜子里塞了一盒巧克力。{npcName}看见了，也看见{targetName}拆开时笑了一下。他转过身，把耳机音量调到最大。"
        ],

        overtrain: [
            "{npcName}从早上练到了深夜，身体明显已经到极限了——但他的脚尖还在追逐节拍，像是停不下来。",
            "工作人员来关灯的时候，{npcName}摆了摆手说「马上就好」。那盏灯又亮了一个小时。",
            "{npcName}今天被指导老师点名了两次——不是批评，是让他休息。但他只是点头，然后继续练。",
            "队友一个个走了，练习室里只剩{npcName}。镜子里的他眼睛发红，但每个动作都没有偷懒。",
            "{npcName}的膝盖上多了一副新护具，但旧的那副已经磨得起了球。他换上新护具，又站到了镜子前。",
            "凌晨两点，{npcName}发了一条动态：「还不够」。配图是空荡荡的练习室，和他汗透的T恤。三分钟后删了。",
            "{npcName}在洗手间晕了几秒，撑着洗手台站住了。没有人看到。他洗了把脸，回去继续做拉伸。",
            "{npcName}的手机闹钟设了六个——最早的一个在凌晨四点半。被队友不小心看到时，他只是说「设错了」。"
        ],

        // ============================================================
        // Phase 6: 新增10个行为的叙事模板
        // ============================================================

        protect_partner: [
            "{npcName}看到有人在网上说了{targetName}的不好，直接切了小号逐条回怼——每条都打了很长的一段。",
            "练习时有人撞到了{targetName}，{npcName}第一时间挡在了中间。「小心点。」那三个字不重，但所有人都停下了。",
            "有工作人员批评{targetName}的队形感不够好，{npcName}立刻接话：「我们刚才配合也有问题，再走一遍吧。」把话头引开了。",
            "{npcName}注意到{targetName}被分到了最边上的站位，皱了皱眉。主动去找指导老师聊了五分钟，回来时站位表已经重排了。",
            "在食堂排队打饭时{targetName}最爱的菜只剩下最后一份了，{npcName}排在前面，犹豫了一下夹了旁边的菜。",
            "{npcName}知道{targetName}今天胃不舒服，悄悄去药店买了一盒胃药，放在{targetName}的柜子上——还压了一张便签：「按时吃」。",
            "有人半开玩笑地说了句{targetName}的口音，{npcName}在旁边淡淡接了一句「我觉得挺好听的」。场面安静了两秒。",
            "{npcName}在后台看到{targetName}的演出服拉链有点松，二话不说蹲下来帮他整理。抬起头时两个人的距离很近，呼吸叠在一起。"
        ],

        fake_distance: [
            "{npcName}故意在{targetName}靠近时转了个身，假装在看手机——但手机拿倒了，自己过了三秒才发现。",
            "群聊里{targetName}发了条消息，{npcName}打了回复又删掉，最后只发了一个句号。那个句号看起来像是还有话没说完。",
            "{npcName}今天在走廊和{targetName}擦肩而过时面无表情，但走过去之后脚步放慢了——像在等什么。什么都没等到。",
            "{npcName}在休息室选了个最远的位置坐下，但全程都在用余光看{targetName}。手里的苹果一口没咬，转了好几圈。",
            "{npcName}今天没跟{targetName}说一句话，但走的时候在门口停了一下，像在确认{targetName}还在不在。确认完了才推门出去。",
            "{npcName}被问到跟{targetName}是什么关系时，他说「就队友啊」。说完低头系鞋带，系了很久，久到提问的人先走了。",
            "{npcName}今天穿了件{targetName}不喜欢的颜色的T恤——至少他之前以为是。但{targetName}经过时说了句「这颜色不错」，{npcName}的脸一下子僵住了。",
            "{npcName}一个人在天台上吹风，手机里是{targetName}发来的语音，他没点开——但也没删。拇指在播放键上悬了很久。"
        ],

        emotional_breakdown: [
            "{npcName}突然在练习室里停了下来，蹲在地上。音乐还在响，但他的手在抖，膝盖上滴了什么东西——不知道是汗还是别的。",
            "{npcName}今天哭了。没有声音，眼泪顺着脸颊滑到下巴，他自己好像隔了几秒才发现——然后飞快地擦掉了。",
            "{npcName}在厕所隔间里待了很久，出来时眼眶是红的。他在洗手台前捧了把水，对着镜子努力扯出一个笑——没扯出来。",
            "{npcName}的练习动作突然乱了——不是技术问题，是整个人像被抽空了一样。指导老师叫停的时候他还在机械地动着。",
            "{npcName}把自己反锁在更衣室里，外面有人在敲门。他蹲在角落里，用袖子捂住了嘴——怕被人听到声音。",
            "{npcName}今天没来训练，所有人的消息都没回。后来有人在宿舍天台找到了他，坐在栏杆边上，只是坐着。",
            "{npcName}对镜子里自己的倒影发了好一会儿的呆，然后突然蹲下，把脸埋在手心里。旁边的{targetName}看见了，没出声，给他面前放了张纸巾。",
            "走廊尽头的灯坏了，{npcName}一个人靠着墙坐在黑暗里。有人在远处喊他的名字，他张了张嘴——发不出声音。"
        ],

        late_night_chat: [
            "{npcName}和{targetName}在练习室关灯后还没走，靠着镜子坐在地上。谁也不记得是谁先开的口，但说了很多很多。",
            "凌晨零点，{npcName}的私信框亮了——是{targetName}发了一首歌的链接。「今天特别想听这首，你听听看。」两个人心照不宣。",
            "{npcName}和{targetName}在宿舍阳台上坐着，一人一瓶汽水。月亮很亮，风很轻，有些话不需要说得太明白。",
            "{npcName}今天练习结束后主动留了下来，{targetName}也在。两人并排坐在练习室的地板上，聊起了小时候的事——笑声一阵一阵的。",
            "{npcName}和{targetName}聊到了凌晨两点，从天上的星星聊到地上的梦想。{npcName}中间说了句「其实我挺怕的」，然后安静了很久。",
            "手机屏幕照亮{npcName}的脸，他翻了翻跟{targetName}的聊天记录——从早安到晚安，从上个月到昨天。这条线越来越长了。",
            "{npcName}今天主动给{targetName}发了条语音：「刚练完，突然想到你。」发完就把手机扣在胸口，心跳声快得像是节拍器坏掉了。",
            "深夜的宿舍走廊里{npcName}和{targetName}靠在门框上说话，声音压得很低很轻——像是在分享一个只有两个人知道的秘密。"
        ],

        lead_training: [
            "{npcName}站起来拍了拍手，「大家再走一遍，我数节拍。」声音不大，但练习室里立刻安静了下来。",
            "新编舞难度很大，好几个队友动作跟不上。{npcName}把动作拆成了四段，一个八拍一个八拍地带着大家啃。",
            "{npcName}注意到{targetName}的动作有点僵硬，走过去说「你试试这样发力」，然后示范了两遍——很耐心。",
            "{npcName}今天主动召集大家提前半小时集合热身。站在最前面领操，节奏稳得像一个小教练。",
            "{npcName}给每个队友都写了改进建议，卡片上的字整整齐齐。{targetName}拿到时愣了一下，然后说了声「谢谢」。是真的感谢。",
            "月末测评前{npcName}组织了三次合练，每次都是他第一个到、最后一个走。大家的动作肉眼可见地整齐了。",
            "{npcName}在练习时说「这里我们需要调整一下」，然后用商量而非命令的语气。所有人都安静地听着。",
            "{npcName}把自己总结的发力技巧打印了七份——每个队友一张，包括{targetName}。纸张边角裁得很整齐。"
        ],

        hidden_competition: [
            "{npcName}和{targetName}被分在同一组，两个人都没说话但动作都格外用力——像是在隔空较劲。",
            "有人夸{targetName}进步很快，{npcName}在旁边听到了。接下来他的练习强度明显提了一个档。",
            "{npcName}偷偷把{targetName}上周的测评视频反复看了好几遍，一边看一边皱眉——然后对着镜子练了同样的段落。",
            "{npcName}和{targetName}今天对视了至少三次，每次都是{npcName}先移开——但眼里的光越来越亮，像被点燃了。",
            "{npcName}在自由练习时间选了{targetName}最擅长的舞种来跳，而且跳得极好。跳完瞟了一眼{targetName}的方向——看他在看。",
            "{npcName}知道{targetName}这周加练了三天，自己就加了五天。两个人在凌晨的走廊里撞见时谁都没解释。",
            "{npcName}和{targetName}像两面镜子，互相映照又互相追赶。指导老师私下说这两个孩子在一起进步最快——是那种不服输的快。",
            "{npcName}在自己的手机备忘录里写了一个列表：「今天比{targetName}好的部分：1.副歌转体角度 2.……」写到第四点时停下了，然后把备忘录锁了。"
        ],

        group_support: [
            "{npcName}提议大家把手叠在一起喊个口号，一圈人围过来，{targetName}的手放在{npcName}的手上面——叠得很稳，很暖。",
            "{npcName}注意到队里有人情绪低落，主动提议晚上一起去吃火锅。「我请客」——他说得很随意，像是不值一提。",
            "月末测评成绩出来后{npcName}第一时间在群里发了段长文，不是炫耀自己的排名——是夸了每个人的亮点。{targetName}的那段写得最认真。",
            "{npcName}买了一大袋零食放在练习室中间，说「路过的随便拿」。然后远远坐回角落，看着大家围过来时笑了一下。",
            "{npcName}把队友们叫到白板前，画了一个新的走位方案——把每个人的优势都放大了。包括{targetName}的。",
            "{npcName}在练习室里放了一首老歌，所有人都跟着哼了起来——声音零碎但暖和。{npcName}唱得不大声，节奏最稳。",
            "有人因为失误被批评哭了，{npcName}陪她在走廊里坐了半小时。什么都没说——只是坐着。后来{targetName}也出来了，三个人一起看星星。",
            "{npcName}在群聊里说「咱们这个团能做很久的」。下面跟了一排一样的回复——{targetName}是第一个跟的。"
        ],

        manipulate_teammate: [
            "{npcName}在分组时悄悄向指导老师提议了几句，{targetName}被调整到了不太擅长的位置——而{npcName}接替了他空缺的站位。",
            "{npcName}在休息时笑着对{targetName}说「听说你最讨厌这支舞，真的吗？」声音不大，但旁边好几个人听到了。{targetName}的笑僵了一下。",
            "{npcName}在群聊里发了一段模棱两可的话，没有指名道姓但指向很明显。{targetName}隔了很久才回：「什么意思？」——没人再回。",
            "{npcName}在{targetName}的耳机没电时凑过去，用手机放了一首歌——好听得不像随手选的。后来{targetName}说那是他最在意的歌，{npcName}说「我知道呀」。",
            "{npcName}在队友面前提了几次{targetName}犯过的某个小失误，每次都笑着说「没关系的」。但那个失误被记得越来越清楚。",
            "{npcName}在{targetName}独自练舞时走进去，站在旁边看了一会儿——然后用一种很温和的语气指出了三个问题。「我只是想帮你。」说得很真诚。",
            "走廊里{npcName}叫住了{targetName}，聊了十分钟——出来时{targetName}的表情有点恍惚。{npcName}在转角处勾了一下嘴角。",
            "{npcName}在所有人的饮料杯上都贴了手写的鼓励标签，唯独{targetName}的杯子上什么都没有。{targetName}注意到了，没说什么。"
        ],

        silent_control: [
            "{npcName}不需要说太多话，他在场的时候，练习室的分组、站位、休息节奏——总有人先看他的反应。{targetName}今天也是。",
            "讨论编舞方案时{npcName}没有第一个发言，但轮到他说话的时候，所有人都不约而同安静了下来。{targetName}的笔停在纸上很久。",
            "{npcName}坐在角落里没什么表情，但{targetName}的站位调整后，他微微皱了一下眉——十分钟后，站位又回到了原来的样子。",
            "{npcName}在{targetName}的衣服上发现了瑕疵，没说破，只是默默递了一件自己的备用的过去。{targetName}接过去穿上了——从此只找{npcName}借。",
            "{npcName}的眼神在练习室里像一个安静的调度站，{targetName}的动作在某处慢了半拍，他在镜子里看了一眼——{targetName}立刻调整了。",
            "有人提议了一个新方案，{npcName}没有反对——只是沉默地看着白板。那阵沉默很长，长到方案被收回了。",
            "{npcName}在群聊里发的每一条消息都极短：「来。」「改。」「可以。」但每一条都被秒回——{targetName}总是回得最快。",
            "{npcName}和{targetName}之间有一种奇怪的默契——{targetName}会在{npcName}还没开口时就先调整动作。像是被一根看不见的线牵着。"
        ],

        resource_monopoly: [
            "{npcName}提前跟声乐老师预约了所有的录音时段，排班表上他的名字出现了四次——别人的名字只有一两个。{targetName}的名字没出现。",
            "有人想借练习室加练，{npcName}礼貌地说「我这周已经订满了」。但后来{targetName}经过时发现他一个人在里面练——只有一个人。",
            "{npcName}拿到了新的训练资源包，把最好的几个音轨留在了自己手里。「剩下的大家分。」语气很自然，像是理所当然。",
            "{npcName}的柜子里存了三副备用耳机、两条备用数据线、一把排练室的备用钥匙——每个队友都找他借过东西。每次借出去他都微笑，但清单上每一笔都记得很清楚。",
            "{npcName}知道{targetName}最近在练某个高难度动作，特意先找了指导老师把这个动作的教学片段截走了。「我帮你整理过了」——发过去时文件是空的。",
            "{npcName}在群里说周末有额外的形体课名额，「先到先得」。发出来的瞬间他自己填了最后一张表格——时间戳显示他是第一个填的。",
            "{npcName}的舞蹈视频被剪辑师优先处理了，{targetName}的排在最后一个——没人在意排期表是谁排的。{npcName}那天晚上请剪辑师喝了杯咖啡。",
            "队员们在讨论新曲分配段落时{npcName}主动说「我无所谓哪个段」。最后拿到的是最出彩的部分。{targetName}在桌子底下攥紧了手。"
        ]
    };

    // ============ 内部状态 ============
    var _listenerRegistered = false;
    var _narrativeCount = 0;
    var _recentNarratives = []; // 最近20条，防重复
    var _maxRecent = 20;

    // ============ 工具函数 ============

    /** 从数组中随机选取元素 */
    function _pick(arr){
        if(!arr || arr.length === 0) return '';
        return arr[Math.floor(Math.random() * arr.length)];
    }

    /** 获取当前游戏日期 */
    function _gameDate(){
        try { if(typeof gameState !== 'undefined' && gameState.date) return gameState.date.toLocaleDateString('zh-CN'); } catch(e){}
        return '';
    }

    /** 获取当前回合数 */
    function _gameRound(){
        try { if(typeof gameState !== 'undefined') return gameState.roundCount || 0; } catch(e){}
        return 0;
    }

    /** 获取当前阶段名称 */
    function _gamePhase(){
        try {
            if(typeof TIMELINE_PHASES !== 'undefined' && typeof gameState !== 'undefined'){
                return TIMELINE_PHASES[gameState.currentPhaseIndex] ? TIMELINE_PHASES[gameState.currentPhaseIndex].name : '';
            }
        } catch(e){}
        return '';
    }

    /** 选取一个随机的target NPC（不同于当前NPC） */
    function _pickTarget(npc){
        try {
            if(!gameState || !gameState.npcs) return null;
            var candidates = [];
            for(var i = 0; i < gameState.npcs.length; i++){
                if(gameState.npcs[i].id !== npc.id && gameState.npcs[i].name){
                    candidates.push(gameState.npcs[i]);
                }
            }
            if(candidates.length === 0) return null;
            return candidates[Math.floor(Math.random() * candidates.length)];
        } catch(e){ return null; }
    }

    /** 替换模板变量 */
    function _fillTemplate(template, npcName, targetName){
        var text = template;
        text = text.replace(/\{npcName\}/g, npcName || '练习生');
        text = text.replace(/\{targetName\}/g, targetName || '队友');
        return text;
    }

    /** 防重复：检查是否最近生成过相同的 narrative */
    function _isDuplicate(npcId, behaviorId, text){
        var now = Date.now();
        for(var i = _recentNarratives.length - 1; i >= 0; i--){
            var r = _recentNarratives[i];
            if(r.npcId === npcId && r.behaviorId === behaviorId && r.text === text){
                // 5秒内完全相同的narrative视为重复
                if(now - r.time < 5000) return true;
            }
        }
        return false;
    }

    function _addRecent(npcId, behaviorId, text){
        _recentNarratives.push({ npcId: npcId, behaviorId: behaviorId, text: text, time: Date.now() });
        if(_recentNarratives.length > _maxRecent) _recentNarratives.shift();
    }

    // ============ 核心：叙事生成 ============

    /**
     * 根据行为payload生成叙事文本
     * @param {{ npcId, npcName, behavior, label, round, extra }} payload
     * @returns {{ text:string, behaviorId:string, npcId:number, npcName:string, time:number }|null}
     */
    function renderNarrative(payload){
        if(!payload || !payload.behavior) return null;

        var behaviorId = payload.behavior;
        var templates = NARRATIVE_TEMPLATES[behaviorId];

        // 如果没有模板，静默跳过
        if(!templates || templates.length === 0){
            return null;
        }

        // 查找NPC
        var npcName = payload.npcName || '?';
        var npcId = payload.npcId;
        var npc = null;
        try {
            if(gameState && gameState.npcs){
                for(var i = 0; i < gameState.npcs.length; i++){
                    if(Number(gameState.npcs[i].id) === Number(npcId)){
                        npc = gameState.npcs[i];
                        npcName = npc.name || npcName;
                        break;
                    }
                }
            }
        } catch(e){ /* 降级使用payload中的名称 */ }

        // 选取target NPC
        var target = _pickTarget(npc || {id: npcId, name: npcName});
        var targetName = target ? target.name : '队友';

        // 随机选取模板并填充
        var template = _pick(templates);
        var text = _fillTemplate(template, npcName, targetName);

        // 防重复
        if(_isDuplicate(npcId, behaviorId, text)){
            // 尝试换一条模板
            var tries = 0;
            while(_isDuplicate(npcId, behaviorId, text) && tries < templates.length){
                template = _pick(templates);
                text = _fillTemplate(template, npcName, targetName);
                tries++;
            }
        }

        _addRecent(npcId, behaviorId, text);

        var result = {
            text: text,
            behaviorId: behaviorId,
            npcId: npcId,
            npcName: npcName,
            time: Date.now()
        };

        _narrativeCount++;
        return result;
    }

    // ============ 时间线写入 ============

    /**
     * 将叙事写入游戏时间线
     * 优先使用 pushTimeline → addTimeline → gameState.eventLog
     */
    function _writeTimeline(narrative){
        if(!narrative || !narrative.text) return;

        var round = _gameRound();
        var date = _gameDate();
        var phase = _gamePhase();

        var entry = {
            type: 'ai_behavior',
            behaviorId: narrative.behaviorId,
            npcName: narrative.npcName,
            text: narrative.text,
            round: round,
            date: date,
            time: narrative.time
        };

        // 优先尝试 addTimeline / pushTimeline
        if(typeof addTimeline === 'function'){
            try {
                addTimeline(entry.text, 'ai_behavior', narrative.npcName);
                return;
            } catch(e){}
        }
        if(typeof pushTimeline === 'function'){
            try {
                pushTimeline(entry);
                return;
            } catch(e){}
        }

        // 降级：写入 gameState.eventLog（兼容现有回忆系统）
        try {
            if(typeof gameState !== 'undefined' && gameState.eventLog){
                gameState.eventLog.push({
                    round: round,
                    date: date,
                    phase: phase,
                    summary: '🤖 ' + narrative.text.substring(0, 40),
                    fullText: narrative.text,
                    changes: [],
                    type: 'ai_behavior',
                    behaviorId: narrative.behaviorId
                });
                // 限制eventLog长度
                if(gameState.eventLog.length > 80){
                    gameState.eventLog.shift();
                }
            }
        } catch(e){ /* 静默 */ }
    }

    // ============ 事件监听 ============

    /**
     * 处理 npc:behaviorExecuted 事件
     */
    function _onBehaviorExecuted(payload){
        // 生成叙事
        var narrative = renderNarrative(payload);
        if(!narrative) return;

        // 写入时间线
        _writeTimeline(narrative);

        // DebugMonitor 记录
        if(window.DebugMonitor && DebugMonitor.logBehavior){
            DebugMonitor.logBehavior({
                type: 'narrative',
                npcId: narrative.npcId,
                npcName: narrative.npcName,
                behaviorId: narrative.behaviorId,
                text: narrative.text.substring(0, 60)
            });
        }
    }

    /** 注册EventBus监听（幂等） */
    function _initListener(){
        if(_listenerRegistered) return;
        _listenerRegistered = true;
        if(typeof EventBus !== 'undefined'){
            EventBus.on('npc:behaviorExecuted', _onBehaviorExecuted);
        }
    }

    // ============ 查询/调试 ============

    /** 获取 narrative 计数 */
    function getNarrativeCount(){
        return _narrativeCount;
    }

    /** 获取最近 narratives */
    function getRecentNarratives(n){
        n = n || 10;
        return _recentNarratives.slice(-n);
    }

    /** 获取模板列表 */
    function getTemplates(behaviorId){
        if(behaviorId) return NARRATIVE_TEMPLATES[behaviorId] || [];
        return Object.keys(NARRATIVE_TEMPLATES).map(function(k){
            return { behavior: k, count: NARRATIVE_TEMPLATES[k].length };
        });
    }

    /** 重置 */
    function resetAll(){
        _narrativeCount = 0;
        _recentNarratives = [];
    }

    // ============ 初始化 ============
    _initListener();

    // ============ 暴露 ============
    return {
        NARRATIVE_TEMPLATES: NARRATIVE_TEMPLATES,
        renderNarrative: renderNarrative,
        getNarrativeCount: getNarrativeCount,
        getRecentNarratives: getRecentNarratives,
        getTemplates: getTemplates,
        resetAll: resetAll,
        _initListener: _initListener,
        _onBehaviorExecuted: _onBehaviorExecuted
    };
})();

// 全局暴露
window.BehaviorNarrator = BehaviorNarrator;
