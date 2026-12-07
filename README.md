# 上班鼓励器

多啦A梦桌宠。它坐在桌面上，按你的上下班时间陪着，把已经走过的工时算成金额，也可以聊天、鼓励、念一首短诗。

当前版本：**0.1.3**。版本号写在 `package.json` 的 `version`。打包时安装包文件名会带上这个号。

安装包发布在 [GitHub Releases](https://github.com/JeffyEvergarden/happy-work/releases)。本地 `release/` 只是打包输出，不提交进仓库。

## 能做什么

- 透明桌宠。左键是互动，右键是总菜单，点金额打开账单。
- 按上班、午休、下班和休息日换场景。下班时说今天干了多久、赚了多少、够账单里的哪几样。
- 喝水、上厕所只在正在上班时提醒。夸夸早上、下午各一次。可以选「今天少说话」。
- 互动里有鼓励、念一首古诗、猜拳、陪一下、铜锣烧和鬼畜。
- 聊天记在本机，可以新开对话、改名字。没填 DeepSeek 钥匙时，打招呼和几句短的仍能接住。
- 界面语言：简体中文、繁体中文、英文、日文。

工资、聊天和最近几天的记录只在这台电脑上，不上传。DeepSeek 钥匙在设置里填写，仓库里不包含钥匙。

## 本地运行

需要 Node.js 20.19 或更高。

```bash
npm install
npm start
```

```bash
npm test
npm run typecheck
```

## 打包

```bash
npm run build && npx electron-builder --mac --win --linux
```

安装包在 `release/`，这个目录不提交。

| 文件 | 系统 |
| --- | --- |
| `happy-work-<version>-mac-universal.dmg` | Mac，Intel 和 M 芯片通用 |
| `happy-work-<version>-win-x64.exe` | Windows 64 位 |
| `happy-work-<version>-linux-amd64.deb` | 银河麒麟等，x64 |
| `happy-work-<version>-linux-arm64.deb` | 银河麒麟等，arm64 |

麒麟安装包启动时带 `--no-sandbox`。手机上的麒麟或鸿蒙不能跑这个桌面程序。Mac 和 Windows 的包默认不签名。
