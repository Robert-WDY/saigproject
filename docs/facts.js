const facts = {
  "checkin": {
    "id": "checkin",
    "zh": "下午 3 点起可以入住。早到的话，先到前台问问有没有收拾好的房间，提前入住要看当天房态。",
    "en": "Check-in starts at 3 pm. Arriving early? Ask the front desk if your room is ready. Early check-in depends on availability.",
    "pattern": "入住|住进|几点能住|几点能进|几点住|提前.*房|拿房|开房|进房|进客房|进屋|进房间|房间.*准备|领房卡|取房卡|拿卡|拿钥匙|早到|到店|check[ -]?in|keys?|arriv|how early|room ready",
    "refs": [
      [
        "携程 · 酒店政策",
        "Ctrip · Hotel policies",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ],
      [
        "自拟住客须知 §1–3",
        "Guest guide · Demo §§1–3",
        "guide.html"
      ]
    ]
  },
  "checkout": {
    "id": "checkout",
    "zh": "请在中午 12 点前退房。想多留一会儿，建议提前问前台能延到几点、是否收费。",
    "en": "Please check out by noon. If you’d like a little longer, ask the front desk what time you can stay until and whether there’s a fee.",
    "pattern": "退房|交房|腾(出)?房|房.*腾|还房|交还房卡|交钥匙|还钥匙|还卡|退卡|退宿|还钥匙|hand.*keys? back|return.*keys?|几点前.*走|leave by|be out (?:of|by)|return.*key card|几点走|几点退|几点还|延迟退|晚退|最迟退|晚点走|退到|续住|check[ -]?out|leave (the )?room|vacate|late departure|stay (till|until)",
    "refs": [
      [
        "携程 · 酒店政策",
        "Ctrip · Hotel policies",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ],
      [
        "自拟住客须知 §1–3",
        "Guest guide · Demo §§1–3",
        "guide.html"
      ]
    ]
  },
  "late_arrival": {
    "id": "late_arrival",
    "zh": "前台 24 小时有人。若要过了午夜才到，建议提前致电确认保留房间和入住日期。",
    "en": "The front desk is open around the clock. If you’ll arrive after midnight, call ahead to confirm your booking date and ask them to hold the room.",
    "pattern": "半夜|凌晨|深夜|夜里|晚到|晚点到|夜班|midnight|late (check.?in|arrival)|arriv.*late|after dark|1 ?am|2 ?am",
    "refs": [
      [
        "携程 · 酒店政策",
        "Ctrip · Hotel policies",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ],
      [
        "自拟住客须知 §1–3",
        "Guest guide · Demo §§1–3",
        "guide.html"
      ]
    ]
  },
  "bags": {
    "id": "bags",
    "zh": "酒店提供免费行李寄存。到前台说一声，约好取回时间就好。过夜寄存请先确认。",
    "en": "You can leave your bags at the hotel for free. Let the front desk know when you’ll be back, especially if you need overnight storage.",
    "pattern": "行李|拉杆箱|旅行箱|存箱|箱子|存东西|存下|stash|drop off|store my|leave my stuff|寄存|存包|放包|背包|寄放|\\bbags?\\b|luggage|suitcase|backpack|baggage",
    "refs": [
      [
        "携程 · 服务及设施",
        "Ctrip · Amenities",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ],
      [
        "自拟住客须知 §1–3",
        "Guest guide · Demo §§1–3",
        "guide.html"
      ]
    ]
  },
  "breakfast": {
    "id": "breakfast",
    "zh": "早餐周一至周五 07:00–10:00，周六、周日 07:00–10:30。中西式都有，按菜单单点。是否含早看订单，另点按菜品计费。",
    "en": "Breakfast runs from 7 to 10 am on weekdays and from 7 to 10:30 am on weekends. You can order Chinese or Western dishes à la carte. Check your booking to see if breakfast is included. Extras are priced per dish.",
    "pattern": "早[点饭餐茶]|过早|早上.*吃|吃早|早餐|含早|开饭|包早|早上那顿|早上.*饭|早饭|晨餐|有早吗|早膳|早上.*供|morning spread|早自助|breakf|brekk?y|brekkie|bfast|brunch|morning meal|buffet",
    "refs": [
      [
        "携程 · 酒店政策",
        "Ctrip · Hotel policies",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ]
    ]
  },
  "breakfast_location": {
    "id": "breakfast_location",
    "zh": "酒店有巴公小酒馆，但公开资料没写明当天早餐在哪一层，请向前台确认用餐地点。",
    "en": "The hotel has a bistro called Le Marchand. I can’t confirm where breakfast is served today, so please check with the front desk before heading down.",
    "pattern": "(?:早餐|早饭|早点|过早).*(?:在哪|哪儿|哪里|哪一层|几楼|地点)|(?:哪里|哪儿).*(?:早餐|早饭|过早)|where.*(breakf|brekk)|breakfast.*(?:location|where)",
    "refs": [
      [
        "携程 · 酒店简介",
        "Ctrip · Hotel profile",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ],
      [
        "自拟住客须知 §1–3",
        "Guest guide · Demo §§1–3",
        "guide.html"
      ]
    ]
  },
  "wifi": {
    "id": "wifi",
    "zh": "公共区域有免费 Wi-Fi。客房网络、名称和密码请向前台确认，这里不展示密码。",
    "en": "Wi-Fi is free in public areas. For in-room access, the network name or the current password, please check with the front desk.",
    "pattern": "wi[ -]?fi|无线|网[络速]|连网|上网|wifi|蹭网|网密|网.*连|有网|网怎么|网咋|密码|联网|internet|password",
    "refs": [
      [
        "携程 · 服务及设施",
        "Ctrip · Amenities",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ],
      [
        "自拟住客须知 §1–3",
        "Guest guide · Demo §§1–3",
        "guide.html"
      ]
    ]
  },
  "gym": {
    "id": "gym",
    "zh": "酒店有 24 小时健身房，早起或晚归都能安排锻炼。",
    "en": "The gym is open 24 hours, so you can work out whenever it suits you.",
    "pattern": "健身|撸铁|跑步机|练腿|锻炼|gym|work ?out|weights|fitness|treadmill|\\btrain (before|after|at|in the)|training|exercise|cardio|go for a run",
    "refs": [
      [
        "携程 · 酒店简介",
        "Ctrip · Hotel profile",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ]
    ]
  },
  "laundry": {
    "id": "laundry",
    "zh": "酒店有收费洗衣、干洗和熨衣服务，也列有熨斗或挂烫机。具体费用和送回时间请先问前台。",
    "en": "Laundry, dry cleaning and pressing are available for a fee. Ask the front desk if you need an iron or a steamer. Ask the desk about prices and turnaround times.",
    "pattern": "洗衣|洗.*衣服|衣服.*洗|清洗|洗一下|干洗|熨|烫衣|press(ed|ing)|shirts? clean|clothes clean|laundry|wash.*clothes|dry.clean|iron",
    "refs": [
      [
        "携程 · 服务及设施",
        "Ctrip · Amenities",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ]
    ]
  },
  "parking": {
    "id": "parking",
    "zh": "酒店设施表列有停车场，没写清收费和剩余车位。开车前请先联系前台确认入口和费用。",
    "en": "The listing shows parking, but doesn’t confirm rates or available spaces. Call ahead to check the entrance and cost.",
    "pattern": "停车|停.{0,5}车|车.{0,4}停|车位|自驾|开车来|park(ing| my car| a car)",
    "refs": [
      [
        "携程 · 服务及设施",
        "Ctrip · Amenities",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ],
      [
        "自拟住客须知 §1–3",
        "Guest guide · Demo §§1–3",
        "guide.html"
      ]
    ]
  },
  "accessible": {
    "id": "accessible",
    "zh": "酒店列有电梯、楼梯扶手和轮椅。若需要全程无台阶通道或无障碍客房，请先让前台核实路线和房型。",
    "en": "The hotel has a lift, handrails on the stairs and wheelchairs. If you need step-free access all the way to your room, ask the desk to confirm the route and room layout.",
    "pattern": "无障碍|无台阶|行动不便|轮椅|电梯|step[ -]?free|mobility|楼梯|行动不便|wheelchair|elevator|\\blift\\b|accessible|stairs",
    "refs": [
      [
        "携程 · 服务及设施",
        "Ctrip · Amenities",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ],
      [
        "自拟住客须知 §1–3",
        "Guest guide · Demo §§1–3",
        "guide.html"
      ]
    ]
  },
  "pets": {
    "id": "pets",
    "zh": "携程的酒店政策写明不可携带宠物。",
    "en": "The hotel’s policy on Ctrip says pets aren’t allowed.",
    "pattern": "宠物|猫|狗|毛孩子|汪星|pet\\b|pets|puppy|pug\\b|kitten|poodle|retriever|pooch|furry friend|husky|金毛|柯基|泰迪|柴犬|宠物|\\bdog|\\bcat\\b",
    "refs": [
      [
        "携程 · 酒店政策",
        "Ctrip · Hotel policies",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ]
    ]
  },
  "children": {
    "id": "children",
    "zh": "酒店欢迎儿童入住。各房型可提供婴儿床，加床政策因房型而异，建议提前确认。",
    "en": "Children are welcome. Cots are listed for all room types, but extra beds depend on the room. Ask ahead to make sure one is available.",
    "pattern": "儿童|孩子|小朋友|小朋友们|娃|小孩儿|宝宝|小孩|婴儿|加床|kids?|child|baby|crib|cot\\b|extra bed",
    "refs": [
      [
        "携程 · 酒店政策",
        "Ctrip · Hotel policies",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ]
    ]
  },
  "deposit": {
    "id": "deposit",
    "zh": "入住要收押金，可用现金、信用卡、借记卡或第三方支付。酒店政策写明退房当天原路退还，金额请向前台确认。",
    "en": "A deposit is required. You can pay in cash, by card or through a third-party payment service. The policy says it’s refunded to the original payment method on check-out day. Ask the desk for the amount.",
    "pattern": "押金|保证金|deposit",
    "refs": [
      [
        "携程 · 酒店政策",
        "Ctrip · Hotel policies",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ]
    ]
  },
  "international": {
    "id": "international",
    "zh": "酒店接待各国家和地区的住客，办理入住的人需年满 18 岁。前台可用中英文沟通。证件请在现场办理时出示，别在聊天里发送。",
    "en": "International guests are welcome. The person checking in must be at least 18. Staff speak English and Mandarin. Show your ID in person at reception, never in this chat.",
    "pattern": "外宾|外国|说英|会英|懂英|讲英|说.*english|speak.*(english|mandarin|chinese)|english.speaking|护照|证件|身份证|未成年|几岁|passport|identity|document|foreign|international guest|age limit|under 18",
    "refs": [
      [
        "携程 · 酒店政策",
        "Ctrip · Hotel policies",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ],
      [
        "Trip.com · 酒店服务",
        "Trip.com · Services",
        "https://www.trip.com/hotels/wuhan-hotel-detail-124576571/hotel/?locale=en-US"
      ]
    ]
  },
  "amenities": {
    "id": "amenities",
    "zh": "这里有 24 小时健身房、中庭花园、屋顶花园和万里茶道展览馆。公共区 Wi-Fi 和行李寄存免费。",
    "en": "There’s a 24-hour gym, a courtyard garden, a rooftop garden and a Tea Route gallery. Public Wi-Fi and luggage storage are free.",
    "pattern": "设施|配套|服务有哪些|amenities|facilities|what.*offer",
    "refs": [
      [
        "携程 · 服务及设施",
        "Ctrip · Amenities",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ],
      [
        "携程 · 酒店简介",
        "Ctrip · Hotel profile",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ]
    ]
  },
  "dining": {
    "id": "dining",
    "zh": "酒店有巴公小酒馆、咖啡厅和酒吧，也列有送餐服务与清真食品。今日菜单和特殊饮食需求请跟餐厅确认。",
    "en": "You’ll find Le Marchand Bistro, a café and a bar at the hotel. Room service and halal food are listed too. Check with the restaurant about today’s menu and any dietary needs.",
    "pattern": "餐厅|酒店.*吃|酒吧|酒馆|送餐|清真|restaurant|bistro|room service|halal|bar\\b",
    "refs": [
      [
        "携程 · 酒店简介",
        "Ctrip · Hotel profile",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ],
      [
        "携程 · 服务及设施",
        "Ctrip · Amenities",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ]
    ]
  },
  "address": {
    "id": "address",
    "zh": "导航搜“武汉风貌巴公邸酒店”，地址是武汉市江岸区洞庭街 73 号。打车时可以直接给司机看这个地址。",
    "en": "Search for Hotel Banov Townscape Wuhan at 73 Dongting Street, Jiang’an District. Show your driver this address — 武汉风貌巴公邸酒店，江岸区洞庭街73号。",
    "pattern": "地址|定位|sat[ -]?nav|gps|导航|怎么走|怎么来|在哪儿|酒店在哪|怎么过去|怎么去酒店|hotel name|打[车的]|出租|司机|address|location|located|taxi|cabb?ie|cab\\b|didi|driver|where (is|are) (it|you|the hotel)|get (there|here|to the hotel)",
    "refs": [
      [
        "高德 · 地址与电话",
        "Amap · Address & phone",
        "https://www.amap.com/place/B0JU3C3BHI"
      ],
      [
        "Trip.com · 酒店服务",
        "Trip.com · Services",
        "https://www.trip.com/hotels/wuhan-hotel-detail-124576571/hotel/?locale=en-US"
      ]
    ]
  },
  "metro": {
    "id": "metro",
    "zh": "可坐地铁 1 号线或 6 号线到大智路站。从 A 口出来，走到酒店约 1 公里，约 16 分钟。",
    "en": "Take Metro Line 1 or 6 to Dazhi Road. From Exit A, it’s about a kilometre to the hotel, roughly a 16-minute walk.",
    "pattern": "地铁|轻轨|tube station|rapid transit|大智路|几号线|metro|subway|underground|dazhi",
    "refs": [
      [
        "携程 · 大智路步行距离",
        "Ctrip · Walk from Dazhi Rd",
        "https://m.ctrip.com/html5/hotel/hoteldetail/124576571.html"
      ],
      [
        "高德 · 武汉地铁线路",
        "Amap · Wuhan Metro",
        "https://amap.net/ssr/subway/wuhan-4201"
      ]
    ]
  },
  "airport_hankou": {
    "id": "airport_hankou",
    "zh": "从天河机场或汉口火车站来，可乘地铁 2 号线到江汉路站，再打车到洞庭街 73 号。去程反向乘坐，赶飞机请确认列车终点是天河机场。",
    "en": "From Tianhe Airport or Hankou Railway Station, take Line 2 to Jianghan Road, then a taxi to 73 Dongting Street. Heading back? Reverse the route and check the train destination, especially for the airport.",
    "pattern": "机场|天河|飞机|汉口站|汉口火车站|airport|tianhe|flight|hankou (railway |train )?station",
    "refs": [
      [
        "高德 · 武汉地铁线路",
        "Amap · Wuhan Metro",
        "https://amap.net/ssr/subway/wuhan-4201"
      ],
      [
        "高德 · 地址与电话",
        "Amap · Address & phone",
        "https://www.amap.com/place/B0JU3C3BHI"
      ]
    ]
  },
  "nearby": {
    "id": "nearby",
    "zh": "出门可以先沿黎黄陂路看老房子、喝杯咖啡。还有时间就逛逛江汉路步行街，傍晚去汉口江滩吹江风。",
    "en": "Start on Lihuangpi Road for old buildings and coffee. If you have a little longer, explore Jianghan Road pedestrian street and finish with an evening stroll along the Hankou riverfront.",
    "pattern": "附近|周边|晃悠|转转|逛|散步|好玩|打卡|咖啡|江滩|溜达|街区|拿铁|溜一圈|遛弯|散心|闲逛|latte|espresso|sightseeing|city ?walk|nearby|walk around|stroll|explore|sight|coffee|around here|things to do",
    "refs": [
      [
        "武汉市商务局 · 江岸美食",
        "Wuhan Commerce Bureau · Local food",
        "https://sw.wuhan.gov.cn/xwdt/gzdt/202305/t20230523_2204406.shtml"
      ],
      [
        "武汉市商务局 · 步行街指南",
        "Wuhan Commerce Bureau · Walking guide",
        "https://sw.wuhan.gov.cn/xwdt/gzdt/202609/t20260908_2844581.shtml"
      ],
      [
        "武汉市政府 · 巴公房子复活记",
        "City of Wuhan · Restoring Bagong House",
        "https://www.wuhan.gov.cn/sy/whyw/202205/t20220525_1976737.shtml"
      ]
    ]
  },
  "food": {
    "id": "food",
    "zh": "想尝汉口味道，可以从兰陵路一路逛吃，找老字号去吉庆街，想吃宵夜可以看看蔡锷路。",
    "en": "Try Lanling Road for a bite, Jiqing Street for old local favourites or Cai’e Road for a late-night snack.",
    "pattern": "好吃|小吃|宵夜|夜宵|美食|吃点|吃啥|吃什么|兰陵路|local food|snack|bite|\\beat\\b|street food",
    "refs": [
      [
        "武汉市商务局 · 江岸美食",
        "Wuhan Commerce Bureau · Local food",
        "https://sw.wuhan.gov.cn/xwdt/gzdt/202305/t20230523_2204406.shtml"
      ]
    ]
  },
  "history": {
    "id": "history",
    "zh": "“巴公”是人们对俄国茶商巴诺夫兄弟的称呼。兄弟俩合建的这栋公寓 1901 年动工，1910 年落成。最早住在这里的有银行职员和洋行雇员。今天的酒店就开在这座老公寓里。",
    "en": "“Bagong” was a local nickname for the Panoff brothers, two Russian tea merchants. Work on their apartment building began in 1901 and finished in 1910. Bank clerks and trading firm employees once lived where guests now stay.",
    "pattern": "历史|来历|故事|谁[建盖]|谁.*造|住.*(干啥|做什么|什么人)|原先|曾住|住过|老早|当年|original (use|residents)|former tenants|老房子|巴公房子是|竣工|建成|落成|盖好|谁.*出资|哪个年代|多老|多少岁|哪年|建[于造成]|啥时候建|以前|巴公是谁|名字|多少年|由来|年头|曾经|history|story|historic|built|who (?:built|lived|designed|commissioned|owned)|how old|(?:its|the house.s|this) name|construction|completed|used to|originally|always a hotel|before.*hotel|back in the day|when.*finish|background",
    "refs": [
      [
        "武汉市政府 · 巴公房子复活记",
        "City of Wuhan · Restoring Bagong House",
        "https://www.wuhan.gov.cn/sy/whyw/202205/t20220525_1976737.shtml"
      ],
      [
        "武汉市政府 · 江岸被世界看见",
        "City of Wuhan · Life in Jiang’an",
        "https://www.wuhan.gov.cn/sy/kwh/202607/t20260706_2817301.shtml"
      ],
      [
        "武汉市政府 · 百年巴公房子变身酒店",
        "City of Wuhan · From apartments to hotel",
        "https://www.wuhan.gov.cn/sy/whyw/202412/t20241206_2494358.shtml"
      ]
    ]
  },
  "restoration": {
    "id": "restoration",
    "zh": "看红砖墙就能找到修缮的线索。团队用传统工艺让约 56 万块红砖重现原来的纹理，还把过去堆放杂物的天井改成了人们可以停留的空间。",
    "en": "Look closely at the brickwork. Craftspeople used traditional techniques to bring out the texture of some 560,000 red bricks. The old service yards became courtyards where people can gather.",
    "pattern": "红砖|修缮|修复|天井|建筑风格|改造|brick|renovat|restor|courtyard|architect",
    "refs": [
      [
        "武汉市政府 · 老城改造新观察",
        "City of Wuhan · Red brick restoration",
        "https://www.wuhan.gov.cn/sy/kwh/202504/t20250416_2567829.shtml"
      ],
      [
        "中信设计 · 修缮项目",
        "CITIC Design · Courtyards",
        "https://design.citic/portal/article/project_detail/id/3423/cid/22.html"
      ]
    ]
  },
  "heritage": {
    "id": "heritage",
    "zh": "巴公房子是中俄万里茶道的重要遗存。2019 年列入《中国世界文化遗产预备名单》，2021 年列为湖北省文物保护单位。进入预备名单不等于已列入世界遗产名录。",
    "en": "Bagong House is a landmark on the tea route between China and Russia. It joined China’s tentative list for World Heritage in 2019 and received provincial protection in 2021. A tentative listing is only a nomination step.",
    "pattern": "文保|遗产|保护单位|世界文化|unesco|heritage|protected",
    "refs": [
      [
        "武汉市政府 · 百年巴公房子变身酒店",
        "City of Wuhan · From apartments to hotel",
        "https://www.wuhan.gov.cn/sy/whyw/202412/t20241206_2494358.shtml"
      ],
      [
        "武汉市政府 · 巴公房子复活记",
        "City of Wuhan · Restoring Bagong House",
        "https://www.wuhan.gov.cn/sy/whyw/202205/t20220525_1976737.shtml"
      ]
    ]
  },
  "gallery": {
    "id": "gallery",
    "zh": "这里曾与中俄茶叶贸易密切相关。酒店里的万里茶道展览馆讲述巴诺夫兄弟和茶道的故事。开放时间和参观安排请先问前台。",
    "en": "The house has ties to the tea trade between China and Russia. The hotel’s Tea Route gallery tells the brothers’ story. Check opening hours and access with the front desk before you visit.",
    "pattern": "万里茶道|展览|博物馆|茶叶|gallery|tea (road|route|trade)|museum|exhibit",
    "refs": [
      [
        "携程 · 酒店简介",
        "Ctrip · Hotel profile",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ],
      [
        "武汉市政府 · 百年巴公房子变身酒店",
        "City of Wuhan · From apartments to hotel",
        "https://www.wuhan.gov.cn/sy/whyw/202412/t20241206_2494358.shtml"
      ]
    ]
  },
  "hotel_open": {
    "id": "hotel_open",
    "zh": "修缮后的武汉风貌巴公邸酒店于 2024 年开业，有 45 间客房。",
    "en": "Hotel Banov Townscape Wuhan opened in the restored building in 2024 and has 45 rooms.",
    "pattern": "开业|客房数|几间|多少间|变成酒店|how many rooms|opened|become a hotel",
    "refs": [
      [
        "携程 · 酒店简介",
        "Ctrip · Hotel profile",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ],
      [
        "武汉市政府 · 百年巴公房子变身酒店",
        "City of Wuhan · From apartments to hotel",
        "https://www.wuhan.gov.cn/sy/whyw/202412/t20241206_2494358.shtml"
      ]
    ]
  },
  "desk": {
    "id": "desk",
    "zh": "酒店前台 24 小时服务，可用中文或英文沟通。点“致电前台”拨打酒店公开电话 027-59325588，请接线员转前台。",
    "en": "The desk is staffed 24/7 in English and Mandarin. Tap “Call reception” to dial +86 27 5932 5588 and ask for the front desk.",
    "pattern": "人工|前台|真人|联系|电话|找人|拨号|打给|客服|human|call|phone|reception|front desk|speak to|real person",
    "refs": [
      [
        "高德 · 地址与电话",
        "Amap · Address & phone",
        "https://www.amap.com/place/B0JU3C3BHI"
      ],
      [
        "携程 · 酒店政策",
        "Ctrip · Hotel policies",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ],
      [
        "Trip.com · 酒店服务",
        "Trip.com · Services",
        "https://www.trip.com/hotels/wuhan-hotel-detail-124576571/hotel/?locale=en-US"
      ]
    ]
  },
  "request": {
    "id": "request",
    "zh": "这件事需要工作人员处理。请直接致电前台说明需求，聊天不会自动派单。",
    "en": "The hotel team can help with that. Please call reception and tell them what you need. This chat doesn’t place service requests.",
    "pattern": "毛巾|空调|坏了|报修|打扫|锁在|进不去|门打不开|锁外面|locked .*out|lockout|can.t get in|key.*(work|lost|broken|fail)|locked out|heating|too hot|too cold|clean my room|leak|投诉|太吵|换房|丢了|丢失|房卡|枕头|towels?|broken|not working|housekeeping|lost|noisy|pillow|complaint",
    "refs": [
      [
        "自拟住客须知 §1–3",
        "Guest guide · Demo §§1–3",
        "guide.html"
      ],
      [
        "高德 · 地址与电话",
        "Amap · Address & phone",
        "https://www.amap.com/place/B0JU3C3BHI"
      ]
    ]
  },
  "unknown": {
    "id": "unknown",
    "zh": "手头的资料没法确认这件事。请致电前台核实，也可以换个说法问我。",
    "en": "I can’t confirm that from the information I have. Please call reception to check, or try asking me another way.",
    "pattern": "(?!)",
    "refs": [
      [
        "自拟住客须知 §1–3",
        "Guest guide · Demo §§1–3",
        "guide.html"
      ],
      [
        "高德 · 地址与电话",
        "Amap · Address & phone",
        "https://www.amap.com/place/B0JU3C3BHI"
      ]
    ]
  },
  "help": {
    "id": "help",
    "zh": "欢迎来汉口！可以问我入住、早餐、设施、出行或老房子的故事。要找人帮忙，随时点“致电前台”。",
    "en": "Welcome to Hankou! Ask me about your stay, breakfast, getting around or the story of this house. You can also call reception at any time.",
    "pattern": "你好|您好|谢谢|你能|可以问|^hi\\b|hello|thanks|help\\b",
    "refs": [
      [
        "自拟住客须知 §1–3",
        "Guest guide · Demo §§1–3",
        "guide.html"
      ]
    ]
  },
  "privacy": {
    "id": "privacy",
    "zh": "请勿发送证件信息、联系方式或其他个人资料。请删去这些内容，只描述想了解的事项。",
    "en": "Please leave out ID numbers, contact details and other personal information. Ask again without those details.",
    "pattern": "(?!)",
    "refs": [
      [
        "手册第 32 单红线 · 须知 §4",
        "Brief 32 · Privacy §4",
        "guide.html#privacy"
      ]
    ]
  },
  "weekend": {
    "id": "weekend",
    "zh": "周六和周日早上 7 点开餐，10:30 结束，比平日多半小时。中西式单点，是否含早请看订单，另点按菜品计费。",
    "en": "On Saturdays and Sundays, breakfast runs from 7 to 10:30 am, ending half an hour later than on weekdays. Chinese and Western dishes are served à la carte. Check your booking to see if breakfast is included. Extras are priced per dish.",
    "pattern": "(?!)",
    "refs": [
      [
        "携程 · 酒店政策",
        "Ctrip · Hotel policies",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ]
    ]
  },
  "weekday": {
    "id": "weekday",
    "zh": "周一至周五早餐从早上 7 点供应到 10 点。中西式单点，是否含早请看订单，另点按菜品计费。",
    "en": "Monday through Friday, breakfast is served from 7 to 10 am. There’s a choice of Chinese and Western dishes à la carte. Check your booking to see if breakfast is included. Extras are priced per dish.",
    "pattern": "(?!)",
    "refs": [
      [
        "携程 · 酒店政策",
        "Ctrip · Hotel policies",
        "https://hotels.ctrip.com/hotels/124576571.html"
      ]
    ]
  }
};
