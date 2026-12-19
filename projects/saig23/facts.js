// Replies use the same article as the corresponding story unless marked "both".
const factsBySite=[
 [
 [/谁.*(建|盖|造)|哪国|茶商|建造者|who built|brother|merchant/i,'俄国茶商巴诺夫兄弟共同建造了巴公房子。','The Banov brothers, Russian tea merchants, built Bagong House.'],
 [/修缮|修复|木门|restor|door/i,'修缮时，工匠把三扇旧木门上保存完好的部件拼成了一扇门。','Restorers combined surviving parts of three old doors to make one door.'],
 [/公寓|用途|原来|做什么|apartment|used for|original use/i,'最初是高级公寓，内部有 29 套公寓、5 套商铺和少量单间。','It began as upscale housing with 29 apartments, five shops and a few single rooms.'],
 [/三角|外形|shape|triangle/i,'整栋楼呈三角形，尖角处的三楼有一间形似僧帽的厅室。','The building is triangular, with a hat-shaped room on the third floor at its tip.']
 ],
 [
 [/水位|石柱|洪水|flood|pillar/i,'石柱上的标记记录了 1931 年武汉大洪水的最高水位。','The mark on the pillar records the peak of the 1931 Wuhan flood.'],
 [/修缮|修复|restor/i,'平和打包厂从 2017 年启动修缮，到 2024 年全面完工。','Restoration began in 2017 and was completed in 2024.'],
 [/哪国|哪家|belong/i,'这曾是英国平和洋行在武汉的贸易打包基地。','It served as the Wuhan packing base of a British trading company.'],
 [/打包|货物|棉花|用途|药材|原来|pack|cotton|goods|used for/i,'工人把棉花、药材等货物压缩打包，再经长江运往欧洲。','Workers packed cotton and medicinal goods for shipment down the Yangtze to Europe.']
 ],
 [
 [/迁入|搬入|搬进|入驻|move/i,'据《武汉文史资料》，美国领事馆于 1915 年迁入车站路江边这座楼。','A local historical study dates the consulate’s move into this building to 1915.'],
 [/公寓|原来|以前|前身|红砖|风格|apartment|original|used for/i,'据《武汉文史资料》，这里原是俄国茶商的公寓，建筑为红砖巴洛克式。','The local history journal describes a Russian tea merchant’s apartments in a red brick Baroque building.']
 ],
 [[/地铁|几栋|隧道|metro|subway/i,'修建地铁 6 号线时，大智路至江汉路这段中山大道沿线有 65 栋老建筑，盐业银行旧址就在其中。','The old bank was one of 65 historic buildings along this stretch of Zhongshan Avenue during Metro Line 6 construction.']],
 [[/图书馆|迁入|读者|后来|藏书|library|readers/i,'武汉图书馆于 1957 年底迁入，1958 年 2 月在这里开馆。','Wuhan Library moved in at the end of 1957 and opened here in February 1958.']],
 [[/邻居|明信片|圣约翰|neighbou?r|postcard/i,'东正教堂曾与圣约翰堂相邻，1931 年的明信片上可以看到两座教堂。','Saint John’s Church stood next door. Both appear on a 1931 postcard.']],
 [
 [/始建|动工|start/i,'据武汉市政府网站报道，这栋楼始建于 1935 年。','The city report dates the start of construction to 1935.'],
 [/外观|外墙|塔楼|颜色|特色|colou?r|wall|tower|look like/i,'这栋楼有红色的外墙，从街上能看到塔楼般的轮廓。','Look for red outer walls and a tower-like silhouette.']
 ],
 [[/争议|考证|办公|证据|经营|地图|disput|evidence|trade|map/i,'韩少斌认为，目前的史料不足以确认美最时洋行曾在一元路 2 号开展业务。','Han Shaobin finds the evidence for Melchers operating at 2 Yiyuan Road inconclusive.']],
 [[/门牌|办公|争议|1004|1044|street number|office|disput/i,'区名录登记中山大道 1044 号。韩少斌考证的是 1004 号，两者是否同一栋楼暂无确切资料。','The register gives 1044 Zhongshan Avenue. Han Shaobin discusses number 1004. It is unclear whether they refer to the same building.','both']],
 [
 [/舞台|台口|stage/i,'湖北省文旅厅记载，台口宽 14 米、高 8.5 米，主舞台深 22 米。','The stage opening measures 14 metres wide and 8.5 metres high. The main stage is 22 metres deep.'],
 [/演出过|上演过|东方红|perform(ed|ance)|east is red/i,'1965 年 4 月，武汉剧院上演过音乐舞蹈史诗《东方红》。','The theatre staged The East Is Red in April 1965.'],
 [/启用|投入使用|opened|opening/i,'武汉剧院于 1959 年 10 月建成启用。','Wuhan Theatre was completed and opened in October 1959.']
 ]
]
