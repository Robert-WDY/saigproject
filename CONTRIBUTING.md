# 如何维护这份作品集

## 提交标题

单题用「项目编号-题号 产品名：本次改动」。跨题整合用范围，作品集公共维护用 SAIG 和覆盖范围。已发布版本保留原标签。

## 改一个项目

请在本仓库的工作副本里改动对应目录。历史交付文件和现用整合版各自维护。比如陶仙居顾客页在 `projects/t03/`，第 17 题的独立版本在 `projects/saig17-live/`。共享对话逻辑的改动还需要复查引用它的项目。

```sh
git switch main
git pull --ff-only
git switch -c codex/t03-notifications
git add -- projects/t03
git diff --cached --stat
python tools/check_catalog.py
git commit -m "T03-21 老顾客复购助手：调整通知列表与退订状态"
git push -u origin HEAD
```

如从本机完整交付目录同步，只选需要的文件，先审查差异。私人转发器、密钥、顾客数据、浏览器缓存、录音、模型权重和交付包留在本机。公开版 `projects/t03/tools/qq_alert.py` 特意留空了私有发送适配器。分支可用后再合并到 main。

## 验证影响

在根目录运行下面的检查。目录检查以 Git 暂存区的文件清单为准，检查入口、归档覆盖和常见误提交路径。提交前还需人工查看暂存内容。

```sh
python tools/check_catalog.py
node test.mjs
node memory-test.mjs
```

在 `projects/` 目录中，安装对应项目依赖后可运行以下测试。浏览器用例还需要 Playwright、Chromium 和 zxing-cpp。

```sh
python -m unittest discover -s saig_core/tests
python -m unittest discover -s t03/tests
python t03/tests/inboxes12.py
```

## 加项目或发版本

1. 新项目用 `projects/项目名/`，将名称、题号和相对链接写入[目录](README.md)。补充启动方式、依赖和外部服务要求。
2. 将用户能看到的变化、已验证范围写入 [CHANGELOG.md](CHANGELOG.md)。批量收录用 `v年.月.日`，单个项目可用 `t03/v1.0.0` 这样的标签。已发布的标签保持不动。
3. 在主分支通过检查后建立附注标签，推送指定标签。用 `git log -- projects/t03` 查看单项目历史，用 `git diff v2026.12.19..HEAD -- projects/t03` 比较版本。需要恢复文件时先开分支并核对差异。
4. 根目录 `docs/` 是巴公房子 Pages 的发布目录。作品集说明放在根目录，其他项目的文档放在自己的项目中。
