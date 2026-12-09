# 上班鼓励器

做着玩的桌面宠物。

多啦A梦坐在桌面上，按你填的上下班时间陪着。走过的工时会换成金额，下班时告诉你今天够买哪几样。也可以让它鼓励一句、念一首短诗、猜拳，或者聊几句。

**本项目纯属做着玩。** 不是考勤软件，也不连接公司。角色是大家熟悉的那只蓝猫，这里没有官方授权，请不要拿去商用。

界面有四种语言：简体中文、繁体中文、英文、日文。在设置里切换。

当前版本：**1.0.1**。安装包在 [GitHub Releases](https://github.com/JeffyEvergarden/happy-work/releases)。版本号写在 `package.json` 的 `version`。

## 预览

下面两张是下午上班时的样子。工资是随便填的示例（月薪 10000），不是真实数字。

<p align="center">
  <img src="docs/preview/pet.png" width="240" alt="桌宠说：今天的你，已经很了不起了。">
  <img src="docs/preview/bill.png" width="280" alt="上班中的账单。再过一会儿，一次快乐下馆子就赚回来了。">
</p>

鼓励和念诗时，表情跟着这句话变。

<p align="center">
  <img src="docs/preview/faces.png" width="720" alt="心软、好笑、调皮、嘴馋、俏皮挥手、吃惊">
</p>

## 能做什么

- 透明桌宠。左键是互动，右键是总菜单，点金额打开账单。第一次打开时先问上班时间、下班时间和金额要不要露出来，窗口不跟着桌宠缩小。
- 按上班、午休、下班和休息日换场景。午休用买到东西时的那张笑脸。下班时说今天干了多久、赚了多少、够账单里的哪几样。
- 喝水、上厕所只在正在上班时提醒。夸夸早上、下午各一次。重启后还接着上次的时间，不会马上再夸一遍。可以选「今天少说话」。
- 周五下班会多一句「这周也过来了」。请过铜锣烧的话，第二天早上会提一句。
- 互动里有鼓励、念一首古诗、猜拳、在旁边、捏一捏、铜锣烧、抽一张签和帮我拿主意。签一天一支，再点会把今天那支再念一遍。拿主意会说清为什么选这边。捏一捏会先把脸凑过来，再点一下才被捏扁，捏多了会喊痛。猜拳和铜锣烧玩多了会催回去做事。鼓励、古诗、抽签和拿主意都是逐字出来。鬼畜先收着。
- 右键菜单和菜单栏里可以「看看更新」，有新版本就打开 Releases。
- 聊天记在本机，可以新开对话、改名字。没填 DeepSeek 钥匙时，打招呼和几句短的仍能接住。

工资、聊天和最近几天的记录只在这台电脑上，不上传。DeepSeek 钥匙在设置里填写，仓库和安装包里都不包含钥匙。

## 语言

设置里可以切换：**简体中文**、**繁體中文**、**English**、**日本語**。菜单、账单和桌宠说的话都会换成那一种。

换过语言之后，新开的聊天用新的口气。已经存下来的旧对话还是原来的说法。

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

打出来的文件在本地 `release/`，这个目录不提交。要公开给别人下，放到 [Releases](https://github.com/JeffyEvergarden/happy-work/releases)。

| 文件 | 系统 |
| --- | --- |
| `happy-work-<version>-mac-universal.dmg` | Mac，Intel 和 M 芯片通用 |
| `happy-work-<version>-win-x64.exe` | Windows 64 位 |
| `happy-work-<version>-linux-amd64.deb` | 银河麒麟等，x64 |
| `happy-work-<version>-linux-arm64.deb` | 银河麒麟等，arm64 |

麒麟安装包启动时带 `--no-sandbox`。手机上的麒麟或鸿蒙不能跑这个桌面程序。Mac 和 Windows 的包默认不签名。
