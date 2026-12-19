# T02-13　互助单担保结算（沙盒）

豚豚互助用虚拟积分托管解决校园代买中双方对垫付和收款的顾虑。系统按预算预锁，凭小票核对实付并退还差额。未买成可自动退款，送达后可签收放款。遇到争议先暂停结算，支持协商退款和独立裁决，每笔资金去向都能查清。

[打开作品](https://projects.wuduoyi.cn/t02/13/)　·　[展示视频](https://projects.wuduoyi.cn/t02-media/13.mp4)

`index.html` 和 `site.js` 是这个网站的入口和配置。`../topic.js` 组织页面，`../mono.css` 处理电脑和手机布局。数据经 `/t02/api/meal` 进入服务端，虚拟身份与授权按独立会话保存。互助只使用模拟积分。

[服务端入口](../../server.py)　·　[订单逻辑](../../meals.py)　·　[界面验证](../../tests/loop_sites.py)

[前后台截图及核验记录](../../materials/13/)　·　[分章节观看](https://projects.wuduoyi.cn/t02-media/13/)
