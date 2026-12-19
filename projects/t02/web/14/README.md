# T02-14　互评与信用规则

豚豚互助用准时率、取消率、响应速度和履约记录帮助同学判断合作对象是否可靠。双方独立评价，提交后暂时封存，减少人情压力。用户可逐单复算信用变化，异常记录先隔离再复核，信用仅用于校园互助。

[打开作品](https://projects.wuduoyi.cn/t02/14/)　·　[展示视频](https://projects.wuduoyi.cn/t02-media/14.mp4)

`index.html` 和 `site.js` 是这个网站的入口和配置。`../topic.js` 组织页面，`../mono.css` 处理电脑和手机布局。数据经 `/t02/api/meal` 进入服务端，虚拟身份与授权按独立会话保存。互助只使用模拟积分。

[服务端入口](../../server.py)　·　[订单逻辑](../../meals.py)　·　[界面验证](../../tests/loop_sites.py)

[前后台截图及核验记录](../../materials/14/)　·　[分章节观看](https://projects.wuduoyi.cn/t02-media/14/)

## 使用方法

从评分权重进入扫描。点击分类条形图筛选，再点单号复算。完成新委托可比较本次履约。 从同一个标签页打开[后台记录](https://projects.wuduoyi.cn/t02/14/#activity)核对变化。首次打开只显示当前新会话，录像中的订单不会复制到你的账户。
