/* 内置样例片库（演示数据）
 * 说明：
 *  - 这里的条目用于展示界面与搜索流程，海报为程序生成的渐变海报，不依赖外部图片。
 *  - cc:true 的两部短片是 Blender 基金会 CC 授权的开源电影，可以在站内真实播放。
 *  - 其余条目只提供正版平台的搜索入口，不包含任何片源。
 * 想换真实数据：保留字段结构，把 CATALOG 换成你的接口返回即可（见 sources.js 顶部说明）。
 */
window.HOT_KEYWORDS = ['星际穿越', '千与千寻', '漫长的季节', '鬼灭之刃', '让子弹飞', '怪奇物语', '沙丘', '请回答1988'];

window.CATALOG = [
  {
    id: 'm-interstellar', title: '星际穿越', en: 'Interstellar', year: 2014, type: 'movie',
    rating: 9.4, region: '美国', genres: ['科幻', '冒险', '剧情'], runtime: '169 分钟',
    director: '克里斯托弗·诺兰', cast: ['马修·麦康纳', '安妮·海瑟薇', '杰西卡·查斯坦'],
    summary: '地球濒临荒芜，前宇航员库珀穿过虫洞，为人类寻找新家园，代价是与女儿跨越数十年的时间差。',
    hue: 214, featured: true
  },
  {
    id: 'm-shawshank', title: '肖申克的救赎', en: 'The Shawshank Redemption', year: 1994, type: 'movie',
    rating: 9.7, region: '美国', genres: ['剧情', '犯罪'], runtime: '142 分钟',
    director: '弗兰克·德拉邦特', cast: ['蒂姆·罗宾斯', '摩根·弗里曼'],
    summary: '被误判入狱的银行家安迪，用二十年的耐心挖出一条通往自由的路，也点亮了狱友的希望。',
    hue: 30, featured: true
  },
  {
    id: 'm-spirited', title: '千与千寻', en: 'Spirited Away', year: 2001, type: 'movie',
    rating: 9.4, region: '日本', genres: ['动画', '奇幻', '冒险'], runtime: '125 分钟',
    director: '宫崎骏', cast: ['柊瑠美', '入野自由'],
    summary: '少女千寻误入神灵世界，为了救回变成猪的父母，在汤屋里打工成长，学会勇敢与告别。',
    hue: 165, featured: true
  },
  {
    id: 'm-inception', title: '盗梦空间', en: 'Inception', year: 2010, type: 'movie',
    rating: 9.4, region: '美国', genres: ['科幻', '悬疑', '动作'], runtime: '148 分钟',
    director: '克里斯托弗·诺兰', cast: ['莱昂纳多·迪卡普里奥', '渡边谦', '艾伦·佩吉'],
    summary: '盗梦师柯布带队进入目标的梦境深处植入念头，越往下走，现实与幻觉的边界越模糊。',
    hue: 220
  },
  {
    id: 'm-truman', title: '楚门的世界', en: 'The Truman Show', year: 1998, type: 'movie',
    rating: 9.4, region: '美国', genres: ['剧情', '科幻'], runtime: '103 分钟',
    director: '彼得·威尔', cast: ['金·凯瑞', '劳拉·琳妮'],
    summary: '楚门的一生是一档全天候直播的真人秀，当他开始怀疑天空的裂缝，整个世界都在挽留他。',
    hue: 200
  },
  {
    id: 'm-parasite', title: '寄生虫', en: 'Parasite', year: 2019, type: 'movie',
    rating: 8.8, region: '韩国', genres: ['剧情', '悬疑', '黑色幽默'], runtime: '132 分钟',
    director: '奉俊昊', cast: ['宋康昊', '李善均', '曹如晶'],
    summary: '住在半地下室的一家四口，用一场精心设计的骗局进入豪宅工作，直到地下室的秘密被打开。',
    hue: 96
  },
  {
    id: 'm-godfather', title: '教父', en: 'The Godfather', year: 1972, type: 'movie',
    rating: 9.3, region: '美国', genres: ['剧情', '犯罪'], runtime: '175 分钟',
    director: '弗朗西斯·福特·科波拉', cast: ['马龙·白兰度', '阿尔·帕西诺'],
    summary: '柯里昂家族的权力移交，一个不想沾手家业的儿子，最终成为最冷静的教父。',
    hue: 18
  },
  {
    id: 'm-gump', title: '阿甘正传', en: 'Forrest Gump', year: 1994, type: 'movie',
    rating: 9.5, region: '美国', genres: ['剧情', '爱情'], runtime: '142 分钟',
    director: '罗伯特·泽米吉斯', cast: ['汤姆·汉克斯', '罗宾·怀特'],
    summary: '智商偏低的阿甘用最笨的方式跑过了美国半个世纪的历史，也一直没放下心里的那个女孩。',
    hue: 195
  },
  {
    id: 'm-bullets', title: '让子弹飞', en: 'Let the Bullets Fly', year: 2010, type: 'movie',
    rating: 9.0, region: '中国大陆', genres: ['喜剧', '动作', '剧情'], runtime: '132 分钟',
    director: '姜文', cast: ['姜文', '葛优', '周润发'],
    summary: '民国年间，假县长马邦德带着土匪张麻子进了鹅城，与地头蛇黄四郎斗智斗狠，句句有玄机。',
    hue: 8, featured: true
  },
  {
    id: 'm-ia', title: '无间道', en: 'Infernal Affairs', year: 2002, type: 'movie',
    rating: 9.3, region: '中国香港', genres: ['犯罪', '悬疑', '剧情'], runtime: '101 分钟',
    director: '刘伟强 / 麦兆辉', cast: ['刘德华', '梁朝伟', '黄秋生'],
    summary: '警队卧底与黑帮内鬼在天台相遇，两个人都想找回自己的身份，却只能活下来一个。',
    hue: 210
  },
  {
    id: 'm-farewell', title: '霸王别姬', en: 'Farewell My Concubine', year: 1993, type: 'movie',
    rating: 9.6, region: '中国大陆', genres: ['剧情', '爱情', '历史'], runtime: '171 分钟',
    director: '陈凯歌', cast: ['张国荣', '张丰毅', '巩俐'],
    summary: '程蝶衣与段小楼唱了一辈子《霸王别姬》，戏里戏外的身份与情义，被时代一寸寸撕开。',
    hue: 350
  },
  {
    id: 'm-dying', title: '我不是药神', en: 'Dying to Survive', year: 2018, type: 'movie',
    rating: 9.0, region: '中国大陆', genres: ['剧情', '喜剧'], runtime: '117 分钟',
    director: '文牧野', cast: ['徐峥', '周一围', '王传君'],
    summary: '保健品店老板程勇成了印度仿制药的"代购"，在赚钱与救命之间，他慢慢站到了病人那一边。',
    hue: 25
  },
  {
    id: 'm-wandering2', title: '流浪地球 2', en: 'The Wandering Earth II', year: 2023, type: 'movie',
    rating: 8.3, region: '中国大陆', genres: ['科幻', '灾难'], runtime: '173 分钟',
    director: '郭帆', cast: ['吴京', '刘德华', '李雪健'],
    summary: '太阳氦闪前夜，人类用行星发动机推动地球流浪，代价是一代人的取舍与牺牲。',
    hue: 218
  },
  {
    id: 'm-dune2', title: '沙丘 2', en: 'Dune: Part Two', year: 2024, type: 'movie',
    rating: 8.0, region: '美国', genres: ['科幻', '冒险', '史诗'], runtime: '166 分钟',
    director: '丹尼斯·维伦纽瓦', cast: ['提莫西·查拉梅', '赞达亚', '丽贝卡·弗格森'],
    summary: '保罗与弗雷曼人结成同盟，在复仇与预言之间，他必须决定自己成为救世主还是毁灭者。',
    hue: 33
  },
  {
    id: 'm-oppenheimer', title: '奥本海默', en: 'Oppenheimer', year: 2023, type: 'movie',
    rating: 8.9, region: '美国', genres: ['传记', '历史', '剧情'], runtime: '180 分钟',
    director: '克里斯托弗·诺兰', cast: ['基里安·墨菲', '艾米莉·布朗特', '小罗伯特·唐尼'],
    summary: '原子弹之父在洛斯阿拉莫斯的三年，与之后漫长审判里那句"我成了死神"。',
    hue: 12
  },
  {
    id: 'm-zootopia', title: '疯狂动物城', en: 'Zootopia', year: 2016, type: 'movie',
    rating: 9.2, region: '美国', genres: ['动画', '喜剧', '冒险'], runtime: '109 分钟',
    director: '拜伦·霍华德', cast: ['金妮弗·古德温', '杰森·贝特曼'],
    summary: '兔子警官朱迪和狐狸尼克联手查案，在这座人人皆可成为任何模样的城市里拆穿偏见。',
    hue: 275
  },
  {
    id: 'm-spiderverse', title: '蜘蛛侠：平行宇宙', en: 'Into the Spider-Verse', year: 2018, type: 'movie',
    rating: 8.7, region: '美国', genres: ['动画', '动作', '科幻'], runtime: '117 分钟',
    director: '鲍勃·佩尔西凯蒂', cast: ['沙梅克·摩尔', '杰克·约翰逊'],
    summary: '黑人少年迈尔斯获得蜘蛛能力，与来自不同宇宙的蜘蛛侠并肩，学会自己跳下那一步。',
    hue: 300
  },
  {
    id: 'm-yourname', title: '你的名字。', en: 'Your Name', year: 2016, type: 'movie',
    rating: 8.5, region: '日本', genres: ['动画', '爱情', '奇幻'], runtime: '106 分钟',
    director: '新海诚', cast: ['神木隆之介', '上白石萌音'],
    summary: '住在东京的少年与乡下少女在梦中交换身体，直到他们发现彼此之间隔着三年的灾难。',
    hue: 190
  },
  {
    id: 'm-journeywest', title: '大话西游之大圣娶亲', en: 'A Chinese Odyssey', year: 1995, type: 'movie',
    rating: 9.2, region: '中国香港', genres: ['喜剧', '爱情', '奇幻'], runtime: '95 分钟',
    director: '刘镇伟', cast: ['周星驰', '朱茵', '吴孟达'],
    summary: '至尊宝戴上金箍就再也爱不了她，不戴金箍就救不了她——一段用笑话讲完的遗憾。',
    hue: 340
  },
  {
    id: 'm-blade2049', title: '银翼杀手 2049', en: 'Blade Runner 2049', year: 2017, type: 'movie',
    rating: 8.3, region: '美国', genres: ['科幻', '悬疑'], runtime: '163 分钟',
    director: '丹尼斯·维伦纽瓦', cast: ['瑞恩·高斯林', '哈里森·福特'],
    summary: '复制人警探K在追查一桩旧案时，发现了可能颠覆人类与复制人界限的秘密。',
    hue: 280
  },
  {
    id: 'm-grandbudapest', title: '布达佩斯大饭店', en: 'The Grand Budapest Hotel', year: 2014, type: 'movie',
    rating: 8.9, region: '美国', genres: ['喜剧', '剧情', '冒险'], runtime: '99 分钟',
    director: '韦斯·安德森', cast: ['拉尔夫·费因斯', '托尼·雷沃罗利'],
    summary: '传奇门房古斯塔夫与门童零，为一幅名画和一份遗产在欧洲大陆上演一场对称美学的逃亡。',
    hue: 320
  },
  {
    id: 'm-legend1900', title: '海上钢琴师', en: 'The Legend of 1900', year: 1998, type: 'movie',
    rating: 9.3, region: '意大利', genres: ['剧情', '音乐'], runtime: '165 分钟',
    director: '朱塞佩·托纳多雷', cast: ['蒂姆·罗斯', '普路特·泰勒·文斯'],
    summary: '出生在邮轮上的钢琴天才1900，一生没有踏上陆地，用琴声丈量了整个世界。',
    hue: 206
  },
  {
    id: 'm-flowers', title: '花（CC0 短片）', en: 'Flower', year: 2016, type: 'movie',
    rating: 7.6, region: '美国', genres: ['短片', '实验'], runtime: '14 秒',
    director: 'MDN 示例素材', cast: [],
    summary: '一段 CC0 授权的微距花卉短片，用来演示站内播放器的手感与交互。',
    hue: 145, cc: true,
    video: { url: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4', label: 'CC0 片源' }
  },
  {
    id: 'm-sintel', title: '辛特尔', en: 'Sintel', year: 2010, type: 'movie',
    rating: 8.5, region: '荷兰', genres: ['动画', '奇幻', '短片'], runtime: '15 分钟',
    director: 'Colin Levy（Blender 基金会）', cast: [],
    summary: '少女辛特尔穿越荒原寻找她养大的幼龙，一部 CC 授权的开源动画短片。',
    hue: 260, cc: true,
    video: { url: 'https://media.w3.org/2010/05/sintel/trailer.mp4', label: 'CC 片源 · 预告' }
  },
  {
    id: 'm-bunny', title: '大雄兔', en: 'Big Buck Bunny', year: 2008, type: 'movie',
    rating: 8.0, region: '荷兰', genres: ['动画', '喜剧', '短片'], runtime: '10 分钟',
    director: 'Sacha Goedegebure（Blender 基金会）', cast: [],
    summary: '一只温和的大兔子被三只小动物欺负后开始反击，Blender 基金会的开源动画代表作。',
    hue: 88, cc: true,
    video: { url: 'https://media.w3.org/2010/05/bunny/movie.mp4', label: 'CC 片源' }
  },
  {
    id: 't-end', title: '漫长的季节', en: 'The Long Season', year: 2023, type: 'tv',
    rating: 9.4, region: '中国大陆', genres: ['悬疑', '剧情', '犯罪'], runtime: '全 12 集',
    director: '辛爽', cast: ['范伟', '秦昊', '陈明昊'],
    summary: '一桩十八年前的碎尸案，把东北小城里的三个男人困在了一个过不完的秋天。',
    hue: 40, featured: true, episodes: 12
  },
  {
    id: 't-threebody', title: '三体', en: 'Three-Body', year: 2023, type: 'tv',
    rating: 8.7, region: '中国大陆', genres: ['科幻', '悬疑'], runtime: '全 30 集',
    director: '杨磊', cast: ['张鲁一', '于和伟', '陈瑾'],
    summary: '物理学家接连自杀，倒计时出现在汪淼眼前，人类第一次看清宇宙的黑暗森林。',
    hue: 205, episodes: 30
  },
  {
    id: 't-reply1988', title: '请回答 1988', en: 'Reply 1988', year: 2015, type: 'tv',
    rating: 9.7, region: '韩国', genres: ['剧情', '家庭', '青春'], runtime: '全 20 集',
    director: '申元浩', cast: ['李惠利', '朴宝剑', '柳俊烈'],
    summary: '首尔双门洞的五户人家，在1988年的胡同里一起长大、一起搬走，把青春留在旧照片里。',
    hue: 48, episodes: 20
  },
  {
    id: 't-got', title: '权力的游戏', en: 'Game of Thrones', year: 2011, type: 'tv',
    rating: 9.5, region: '美国', genres: ['奇幻', '剧情', '史诗'], runtime: '全 8 季',
    director: '大卫·贝尼奥夫 / D.B. 威斯', cast: ['艾米莉亚·克拉克', '基特·哈灵顿'],
    summary: '七大王国的铁王座之争，与长城之外越来越近的寒冬，没有人能置身事外。',
    hue: 225, episodes: 73, seasons: 8
  },
  {
    id: 't-stranger', title: '怪奇物语', en: 'Stranger Things', year: 2016, type: 'tv',
    rating: 8.9, region: '美国', genres: ['科幻', '恐怖', '青春'], runtime: '全 4 季',
    director: '达菲兄弟', cast: ['米莉·博比·布朗', '薇诺娜·瑞德'],
    summary: '1980年代的小镇，男孩失踪、女孩出现，颠倒世界从实验室的裂缝里渗出来。',
    hue: 348, episodes: 34
  },
  {
    id: 't-doctors', title: '机智的医生生活', en: 'Hospital Playlist', year: 2020, type: 'tv',
    rating: 9.6, region: '韩国', genres: ['剧情', '医疗', '友情'], runtime: '全 2 季',
    director: '申元浩', cast: ['曹政奭', '柳演锡', '郑敬淏'],
    summary: '五个从医学院同窗到中年同事的医生，组乐队、值夜班，在生死之间保留日常的温度。',
    hue: 172, episodes: 24
  },
  {
    id: 't-blackmirror', title: '黑镜', en: 'Black Mirror', year: 2011, type: 'tv',
    rating: 9.4, region: '英国', genres: ['科幻', '悬疑', '单元剧'], runtime: '全 6 季',
    director: '查理·布鲁克', cast: [],
    summary: '每一集都是一则科技寓言：屏幕、评分、记忆回放，把人的处境照得越来越冷。',
    hue: 240, episodes: 27
  },
  {
    id: 't-gourmet', title: '孤独的美食家', en: 'Kodoku no Gurume', year: 2012, type: 'tv',
    rating: 8.6, region: '日本', genres: ['剧情', '美食'], runtime: '全 10 季',
    director: '溝口憲司', cast: ['松重丰'],
    summary: '进口杂货商井之头五郎，每集在工作间隙找一家小店，认真吃完一顿饭。',
    hue: 36, episodes: 120
  },
  {
    id: 't-dark', title: '暗黑', en: 'Dark', year: 2017, type: 'tv',
    rating: 8.9, region: '德国', genres: ['科幻', '悬疑', '惊悚'], runtime: '全 3 季',
    director: '巴伦·博·欧达尔', cast: ['路易斯·霍夫曼', '丽莎·维卡里'],
    summary: '温登小镇的儿童失踪案，牵出四个家族跨越三代的时间循环，起点就是终点。',
    hue: 232, episodes: 26
  },
  {
    id: 'a-aot', title: '进击的巨人', en: 'Attack on Titan', year: 2013, type: 'anime',
    rating: 9.6, region: '日本', genres: ['动画', '动作', '奇幻'], runtime: '全 4 季',
    director: '荒木哲郎', cast: ['梶裕贵', '石川由依'],
    summary: '城墙崩塌的那天，艾伦失去了母亲，也把"把巨人全部驱逐出去"当作活着的理由。',
    hue: 20, featured: true, episodes: 87
  },
  {
    id: 'a-demon', title: '鬼灭之刃', en: 'Demon Slayer', year: 2019, type: 'anime',
    rating: 8.7, region: '日本', genres: ['动画', '动作', '奇幻'], runtime: '全 4 季',
    director: '外崎春雄', cast: ['花江夏树', '鬼头明里'],
    summary: '灶门炭治郎背着变成鬼的妹妹踏上旅程，用呼吸法斩杀恶鬼，寻找让妹妹变回人的方法。',
    hue: 356, episodes: 63
  },
  {
    id: 'a-deathnote', title: '死亡笔记', en: 'Death Note', year: 2006, type: 'anime',
    rating: 9.3, region: '日本', genres: ['动画', '悬疑', '犯罪'], runtime: '全 37 集',
    director: '荒木哲郎', cast: ['宫野真守', '山口胜平'],
    summary: '捡到死亡笔记的高中生夜神月，与名侦探L展开一场关于正义定义的智力对决。',
    hue: 268, episodes: 37
  },
  {
    id: 'a-rick', title: '瑞克和莫蒂', en: 'Rick and Morty', year: 2013, type: 'anime',
    rating: 9.7, region: '美国', genres: ['动画', '科幻', '喜剧'], runtime: '全 7 季',
    director: '贾斯汀·罗兰', cast: ['贾斯汀·罗兰', '克里斯·帕内尔'],
    summary: '疯狂科学家外公拉着外孙穿梭多元宇宙，每集都在用荒诞玩笑拆解存在主义。',
    hue: 120, episodes: 71
  },
  {
    id: 'a-mob', title: '灵能百分百', en: 'Mob Psycho 100', year: 2016, type: 'anime',
    rating: 9.4, region: '日本', genres: ['动画', '超能力', '成长'], runtime: '全 3 季',
    director: '立川让', cast: ['伊藤节生', '樱井孝宏'],
    summary: '拥有强大超能力却极度社恐的中学生影山茂夫，努力用普通人的方式长大。',
    hue: 150, episodes: 37
  },
  {
    id: 'a-naruto', title: '火影忍者', en: 'Naruto', year: 2002, type: 'anime',
    rating: 9.0, region: '日本', genres: ['动画', '热血', '冒险'], runtime: '全 720 集',
    director: '伊达勇登', cast: ['竹内顺子', '杉山纪彰'],
    summary: '被村里孤立的漩涡鸣人，立志成为火影，用不服输换来了所有人的认可。',
    hue: 28, episodes: 720
  },
  {
    id: 'a-kingdom', title: '王国', en: 'Kingdom', year: 2019, type: 'tv',
    rating: 8.6, region: '韩国', genres: ['古装', '恐怖', '悬疑'], runtime: '全 2 季',
    director: '金成勋', cast: ['朱智勋', '裴斗娜'],
    summary: '朝鲜王朝末年，一场从南方蔓延的怪病让死者复活，王世子踏上追查真相的路。',
    hue: 14, episodes: 12
  }
];
