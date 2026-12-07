[English](README.md)

# linux.do 主题

Tampermonkey 脚本。把 [linux.do](https://linux.do) 显示成 old.reddit、lobste.rs 或 Hacker News 的样子，每种都有亮色和暗色。它只是给 linux.do 自己的 Discourse 页面换皮，不重建页面，也不隐藏、不删除任何东西，所以论坛的功能都还在。

## 安装

1. 安装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)。
2. 打开 [linux-do-themes.user.js](https://raw.githubusercontent.com/aromaw/browser-scripts/main/linux-do-themes/linux-do-themes.user.js)。

`@updateURL` 和 `@downloadURL` 指向 `main` 上的这个文件。脚本只在 `linux.do` 上运行。

如果同时装了 [Readable Theme](../readable-theme/README.zh-CN.md)，请在 linux.do 上把它保持为关闭，免得两个脚本一起改颜色。

## 切换

- **右下角的小标签**：点一下就能选 old.reddit、lobste.rs、Hacker News 或关闭，以及自动、亮色或暗色。平时是半透明的，鼠标移上去才完全显示。可以在脚本菜单里隐藏它。
- **快捷键**：`Alt+Shift+K` 按 old.reddit → lobste.rs → Hacker News → 关闭 循环切换。`Alt+Shift+N` 按 自动 → 亮色 → 暗色 循环。在回复框、搜索框或其他输入框里打字时（包括输入法输入）不会触发，其他按键照常交给 linux.do 自己的快捷键。
- **脚本菜单**：每个主题、每种模式各一项，还有显示或隐藏小标签。当前选中的项前面有 ✓。

选择会保存下来，在 linux.do 的所有页面都生效。**关闭**会立刻恢复原版 linux.do，不用刷新。**自动**跟随 linux.do 当前显示的亮色或暗色（它自己的设置或系统设置）。

## 各主题改了什么

三个主题都通过 Discourse 自己的颜色变量换色，所以顶栏、侧边栏、各种菜单、回复框、用户卡片、弹窗、话题时间线、投票、代码块和管理页面都会跟着变。

| | old.reddit | lobste.rs | Hacker News |
|---|---|---|---|
| 颜色 | `#cee3f8` 顶栏，`#369` 强调色，标题是蓝色，读过变紫色，点赞是橙红色。暗色是 reddit 夜间模式 | lobste.rs 自己的亮色和暗色配色（红色强调，`#1c59d1` 链接） | `#ff6600` 顶栏，`#f6f6ef` 底色，标题是黑色，读过变灰色。暗色保留橙色顶栏 |
| 字体 | Verdana | Helvetica Neue | Verdana |
| 话题列表 | 排名序号，标签页样式的 最新/新/未读/热门 筛选，灰色小字信息行，flair 样式的标签 | 纯文字筛选链接，黄色标签，行距宽松 | 排名序号，用 `\|` 分隔的筛选链接，灰色小字，纯文字标签 |
| 话题页 | 一楼用 reddit 自帖的框，用户名蓝色加粗，回复串用虚线 | 灰色小字署名，细的回复串线 | 灰色署名，链接带下划线，浅色回复串线 |

中文字体依次用 PingFang SC、Hiragino Sans GB、Noto Sans SC、Microsoft YaHei。字号都是相对于你在 linux.do 里设置的文字大小，帖子正文保持原大小。

排名序号用的是 CSS 计数器，无限滚动加载更多话题时会接着往下数。只在桌面版布局显示。

![最新，old.reddit 亮色](docs/screenshots/latest-reddit-light.png)

![最新，lobste.rs 亮色](docs/screenshots/latest-lobsters-light.png)

![最新，Hacker News 亮色](docs/screenshots/latest-hn-light.png)

![话题，old.reddit 亮色](docs/screenshots/topic-reddit-light.png)

更多截图（暗色和话题页）在 [docs/screenshots](docs/screenshots/)。截图是在 meta.discourse.org 上拍的，它和 linux.do 用的是同一个 Discourse 软件，因为 linux.do 会拦截无头浏览器。

## 不会少功能

- 脚本只给 `<html>` 加三个 class，加一个 `<style>`，再在 `<body>` 末尾加一个切换用的小标签。它从不删除、移动或重新渲染 linux.do 的元素，也不拦截 linux.do 的点击和按键。
- 样式表里没有 `display:none`、`visibility:hidden`、`opacity:0`、`pointer-events:none`、零尺寸或溢出裁剪，有测试专门检查这一点。
- 所有主题规则都写在 `html.ldt-on` 下面，所以关闭后就是原版 linux.do。
- Discourse 是单页应用。它在切换页面或切换配色时会重写 `<html>` 的 class 或替换样式表，脚本会把自己的 class 加回去。

搜索、通知和用户菜单、侧边栏、类别和标签、最新/新/未读/热门 筛选、按列排序、无限滚动、回复框、点赞和表情回应、书签、分享/举报/编辑菜单、选中文字引用、话题时间线、投票、代码块、图片灯箱、@提及、表情、用户卡片、私信、管理页面和键盘快捷键，都是在原地换样式。

故意保持原样的：

- 页面布局和尺寸：顶栏高度、侧边栏宽度、时间线位置、回复框大小，以及手机版布局（手机版只换颜色和字体）。
- 类别颜色和徽章、头像、表情和图片。
- 网站 logo。它的暗色版本仍然跟随系统配色，不跟随主题的亮暗模式。

## 开发

在仓库根目录运行 `npm test`，会和其他测试一起跑 `tests/linux-do-themes.test.js`。它加载从 meta.discourse.org 保存的 Discourse 渲染页面（最新、类别、类别列表、话题、投票、搜索、搜索菜单和用户页），外加一个手写页面，里面有回复框、回复串、引用按钮、用户菜单、举报弹窗、灯箱和管理表格。对每个主题和模式，它检查 DOM 没有变化，并检查每个控件（以及它的所有上级元素）的 display 和 visibility 都没变。它还检查样式表、对比度、保存设置、关闭、自动模式和快捷键。

`npm run linuxdo-shots` 用真正的 Chrome 打开 meta.discourse.org 并注入脚本。它会测试搜索、排序、筛选、无限滚动、键盘快捷键、侧边栏开关、进入话题的页面切换、时间线、用户卡片、帖子菜单、选中引用和灯箱，先测原版，再测每个主题。只要某个主题弄坏了原版能用的功能，就会失败。它还会重新生成截图。参数里可以传别的 Discourse 网址，在别的站上跑。
