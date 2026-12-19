# T02-15　需求匹配与派单路由

豚豚互助先判断同学是否顺路、有空、愿意帮忙，再结合时间余量、费用和信用分批询问。系统能解释推荐理由和未打扰其他人的原因。无人响应时逐步扩大范围，仍无合适人选就及时告知求助人，避免群发和长时间等待。

[打开作品](https://projects.wuduoyi.cn/t02/15/)　·　[展示视频](https://projects.wuduoyi.cn/t02-media/15.mp4)

`index.html` 和 `site.js` 是这个网站的入口和配置。`../topic.js` 组织页面，`../mono.css` 处理电脑和手机布局。数据经 `/t02/api/meal` 进入服务端，虚拟身份与授权按独立会话保存。互助只使用模拟积分。

[服务端入口](../../server.py)　·　[订单逻辑](../../meals.py)　·　[界面验证](../../tests/loop_sites.py)

[前后台截图及核验记录](../../materials/15/)　·　[分章节观看](https://projects.wuduoyi.cn/t02-media/15/)
