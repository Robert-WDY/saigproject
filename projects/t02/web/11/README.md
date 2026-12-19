# T02-11　豚豚帮我找人带饭

豚豚互助让同学用一句话发起带饭或取件求助。双方的智能体通过 A2A 协议协商预算、偏好、替代方案和交接方式，谈妥后交给本人确认。双方可同步查看进度，事后还能从订单追溯每次协商和授权。

[打开作品](https://projects.wuduoyi.cn/t02/11/)　·　[展示视频](https://projects.wuduoyi.cn/t02-media/11.mp4)

`index.html` 和 `site.js` 是这个网站的入口和配置。`../topic.js` 组织页面，`../mono.css` 处理电脑和手机布局。数据经 `/t02/api/meal` 进入服务端，虚拟身份与授权按独立会话保存。互助只使用模拟积分。

[服务端入口](../../server.py)　·　[订单逻辑](../../meals.py)　·　[界面验证](../../tests/loop_sites.py)

[前后台截图及核验记录](../../materials/11/)　·　[分章节观看](https://projects.wuduoyi.cn/t02-media/11/)
