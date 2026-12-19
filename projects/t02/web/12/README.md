# T02-12　主人授权和隐私边界

豚豚互助把隐私保护贯穿询价、成交和交接。智能体只接触当前任务所需的信息，服务端按订单进度逐步开放交接位置。涉及花费、见面或位置披露的请求需核对本人授权，用户也可一键切换隐私档位、限制来信或拉黑对方。

[打开作品](https://projects.wuduoyi.cn/t02/12/)　·　[展示视频](https://projects.wuduoyi.cn/t02-media/12.mp4)

`index.html` 和 `site.js` 是这个网站的入口和配置。`../topic.js` 组织页面，`../mono.css` 处理电脑和手机布局。数据经 `/t02/api/meal` 进入服务端，虚拟身份与授权按独立会话保存。互助只使用模拟积分。

[服务端入口](../../server.py)　·　[订单逻辑](../../meals.py)　·　[界面验证](../../tests/loop_sites.py)

[前后台截图及核验记录](../../materials/12/)　·　[分章节观看](https://projects.wuduoyi.cn/t02-media/12/)
