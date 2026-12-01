# billion-plugin · 众生图鉴

TRSS-Yunzai 插件：从人类历史上出生过的一千多亿人里开包，随机抽出一个人。
兼容 OneBot v11（SnowLuma 等）和 QQ 官方机器人（QQBot-Plugin），全部为文字/图片消息，不依赖合并转发。

## 安装

```bash
cd Yunzai
git clone https://github.com/Tomato-0914/Billion-Plugin.git ./plugins/Billion-Plugin
```

重启 Yunzai。无额外依赖，出图用 Yunzai 自带的 puppeteer；渲染失败时自动改发文字。

## 指令

| 指令 | 说明 |
| --- | --- |
| `#开包` | 开一包（默认每人每天 3 包） |
| `#卡册` | 看收集情况，`#卡册2` 翻页 |
| `#卡片 编号` | 查看自己的某张卡 |
| `#开包帮助` | 帮助 |
| `#开包更新` | 主人：拉取更新，PM2 运行时自动重启 |
| `#开包强制更新` | 主人：放弃本地对代码的改动后更新（`config.yaml` 不受影响） |

## 设置

复制 `config/default.yaml` 为 `config/config.yaml` 后修改，改完即生效：

- `dailyLimit`：每人每天包数
- `masterNoLimit`：主人不限次数（调试用）

## 说明

- 出生年代按历史出生人数加权（PRB 公开估算），只抽 1930 年前出生、2024 年前已经去世的人；人物全部由程序生成，并非真实记录。
- 同一编号永远生成同一个人，Redis 里只存编号和稀有度（`Yz:billion:cards:用户`）。
- 自测：`node tests/sim.js`
