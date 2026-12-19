# SAIG 作品集

这里按赛题收录 28 道题的实现，覆盖 02、06 和 09–34。想体验一个完整流程，可以先试陶仙居。想找某一道题的原始实现，可以直接查下方目录。

[陶仙居双手机演示](https://projects.wuduoyi.cn/t03/try.html) · [陶仙居店主工作台](https://projects.wuduoyi.cn/t03/) · [巴公房子中英文住客助手](https://robert-wdy.github.io/saigproject/) · [版本记录](CHANGELOG.md) · [维护说明](CONTRIBUTING.md)

## 陶仙居实机演示

[五题连播与章节导航](https://projects.wuduoyi.cn/t03-video/) · [在线操作双手机与店主端](https://projects.wuduoyi.cn/t03/try.html)

| 题号 | 视频 | 操作重点 |
| --- | --- | --- |
| 17 | [扫码点单智能体](https://projects.wuduoyi.cn/t03-video/#17) | 扫码和手动选桌进入同一张餐单。两人修改份数、合并支付，后厨收到一张带备注的单。原单加菜只计新增金额。 |
| 18 | [店主语音记账与备料建议](https://projects.wuduoyi.cn/t03-video/#18) | 先核对自动入账的 18 元，再用测试录音一次补记售面与进货。对照收支图、配方克重和库存，复核次日采购量。 |
| 19 | [外卖评价回复助手](https://projects.wuduoyi.cn/t03-video/#19) | 在模拟美团提交五星漏汤投诉，查看店主提醒、修改回复并发回来源平台。再看近七天归因以及撤评同步。 |
| 20 | [门店海报与图文](https://projects.wuduoyi.cn/t03-video/#20) | 对照已生成的门头海报和实拍参考，检查标题与提示词。单独生成小红书和大众点评文案，发布到模拟账号，核对点赞和周分析。 |
| 21 | [老顾客复购助手](https://projects.wuduoyi.cn/t03-video/#21) | 五碗面上桌后核对奖励券。故意写入与券面冲突的文案，检查审核拦截、修订预览、单次发送和顾客退订。 |

## 整合版

| 题号 | 项目 | 可以体验的流程 |
| --- | --- | --- |
| 10 | [T01 江岸值守台](projects/t01/) | 建立演练，记录现场情况，生成值守报告 |
| 11–16 | [T02 豚豚互助](projects/t02/) | 提出需求、授权、匹配、履约，查看互助记录 |
| 17–21 | [T03 陶仙居](projects/t03/) | 从扫码点餐到后厨出餐、记账备料、评价回复、推广和熟客回访 |
| 26–29 | [T05 场记](projects/t05/) | 导入清单，按现场点位制作报价、设计稿与验收记录 |

## 单题与独立版本

| 题号 | 作品 | 相关版本 |
| --- | --- | --- |
| 02、06 | [见微 · 离线图像复核](projects/saig0206/) | 现场图像与时序演练 |
| 09 | [寻帧 · 口述找图与轨迹](projects/saig09/) | |
| 11–13 | [豚豚带饭](projects/saig11/) · [授权与隐私](projects/saig12/) · [托管账房](projects/SAIG1218/13/) | T02 |
| 14–16 | [互助任务](projects/saig14/) · [需求匹配](projects/saig15/) · [豚豚日记](projects/saig16/) | T02 |
| 17–19 | [扫码点单](projects/saig17-live/) · [语音账本](projects/saig18/) · [外卖评价](projects/saig19/) | T03 |
| 20–21 | [海报工作室](projects/saig20/) · [熟客复购](projects/saig21/) | T03 |
| 22 | [沿街散步 · 老街文创](projects/saig22/) | [演示视频](https://projects.wuduoyi.cn/saig22/film/) · [在线版源码](projects/deploy/public-projects/saig22/) · [开发版](projects/saig22-dev/) · [演示版](projects/saig22-live/) |
| 23–25 | [听见江岸](projects/saig23/) · [沿江会客厅](projects/saig24/) · [墨检 · 标识自查](projects/SAIG1218/25/作品/) | |
| 26–27 | [场地提案](projects/saig26/) · [核价台](projects/saig27/) | [场地演示版](projects/saig26-live/) · T05 |
| 28–29 | [蜂鸟搭建](projects/SAIG1218/28/作品/) · [江岸印务](projects/SAIG1218/29/saig29/) | T05 |
| 30–31 | [巷口开张](projects/saig30/)（[演示视频](projects/saig30/demo/demo.mp4)） · [问策](projects/saig31/) | |
| 32 | [巴公房子 · 独立版](projects/saig32/) | [原站说明](BAGONG.md) · [Pages 前端](docs/) · [Worker](worker/) |
| 33–34 | [Mark印 · 十年后的信](projects/saig33/) · [一席咖啡 · 无障碍排班](projects/saig34/) | |

[分题档案](projects/SAIG1218/) 保留 12–34 题的早期交付结构。[网页适配](projects/deploy/public-projects/) 保存独立的前端版本。[对话内核](projects/saig_core/) 由多个项目共用。克隆时请保留同级目录，以便各模块互相引用。

## 本机试用陶仙居

在仓库根目录使用 Python 3.11 或更高版本，建议先建立虚拟环境。

```sh
python -m pip install -r projects/t03/requirements.txt -r projects/saig_core/requirements.txt
cd projects/t03
python launch.py local
```

浏览器打开后，进入「体验各端」，用两个模拟顾客分别点餐。店主发出通知后，顾客在「我的」里直接读消息。结束时在同一目录运行 `python launch.py stop`。

公开演示请使用虚构数据。支付和第三方平台为模拟环境。公开源码可以使用站内通知，私人 QQ 转发需另行配置。联网推理需要相应模型服务和环境变量，详见[陶仙居说明](projects/t03/README.md)。

## 收录范围

本仓库按源码管理，保留必要的示例数据与页面素材。各项目原说明中提到的便携运行时、完整评测图库、离线模型、实测录屏、交付压缩包和私人部署配置需另备。历史版本的启动脚本可能依赖交付包目录。根目录的 `docs/` 继续服务于第 32 题，其他项目在 `projects/` 下独立维护。
