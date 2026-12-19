# T02-16　豚豚性格和“豚豚日记”

豚豚互助将智能体的协商和履约记录整理成可回看的日记。同一笔委托可以用不同性格的口吻讲述，用户始终能查到约定如何变化、谁做了决定、最终花了多少。分享时可生成匿名图片，保留故事，隐去身份、私聊和具体交接点。

[打开作品](https://projects.wuduoyi.cn/t02/16/)　·　[展示视频](https://projects.wuduoyi.cn/t02-media/16.mp4)

`index.html` 和 `site.js` 是这个网站的入口和配置。`../topic.js` 组织页面，`../mono.css` 处理电脑和手机布局。数据经 `/t02/api/meal` 进入服务端，虚拟身份与授权按独立会话保存。互助只使用模拟积分。

[服务端入口](../../server.py)　·　[订单逻辑](../../meals.py)　·　[界面验证](../../tests/loop_sites.py)

[前后台截图及核验记录](../../materials/16/)　·　[分章节观看](https://projects.wuduoyi.cn/t02-media/16/)
