[English](README.md)

# linux.do 主题

Tampermonkey 脚本。把 [linux.do](https://linux.do) 整个换成 old.reddit、lobste.rs 或 Hacker News 的界面，每种都有亮色和暗色。这不是换色：和 [NGA 伪装脚本](../nga-code-agent-disguise/README.md) 一样，它读取页面自己的数据，再按对应网站真实的布局、字体、密度、链接行和评论串重新画一个页面。

原版 linux.do 不会被移除，它仍在重建视图下面加载。重建视图没画到的东西，点一下（或按 `` ` `` 键）就能回到原版。

## 安装

1. 安装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)。
2. 打开 [linux-do-themes.user.js](https://raw.githubusercontent.com/aromaw/browser-scripts/main/linux-do-themes/linux-do-themes.user.js)。

`@updateURL` 和 `@downloadURL` 指向 `main` 上的这个文件。脚本只在 `linux.do` 上运行。如果同时装了 [Readable Theme](../readable-theme/README.zh-CN.md)，请在 linux.do 上把它保持为关闭。

## 重建了什么

数据来自 linux.do 自己的同源 JSON（`/latest.json`、`/c/…`、`/t/<id>.json`、`/search.json`、`/u/<name>.json` 等）。只发 GET 请求，每次间隔 300 毫秒，缓存一分钟，遇到 HTTP 429 会暂停。不做预取：你没打开或没滚到的内容不会去请求。

| 视图 | 路径 | 内容 |
|---|---|---|
| 话题列表 | `/latest` `/new` `/unread` `/top`（含 `?period=`）`/hot` 和 `/` | 带排名的帖子行（标题、类别、标签、作者、时间、回复数、浏览数、点赞、最后回复者），置顶标记，排序（各站原生样式的文字链接）和升降序，热门的时间段链接，**加载更多**（滚动时也可自动加载） |
| 类别列表 | `/categories` | 类别、简介、话题数和子类别 |
| 类别 | `/c/<slug>/<id>`、子类别、`/l/latest\|new\|top` | 类别标题、简介、子类别，同样的列表、筛选和翻页 |
| 标签 | `/tag/<名称>`（带不带标签 id 都行） | 标签标题和列表 |
| 话题 | `/t/<slug>/<id>[/<楼层>]` | 一楼作为主贴，回复按 `reply_to_post_number` 排成**评论树**，按层级缩进，可折叠，可跳到父楼，可跳转到指定楼层，长话题可**向前/向后加载** |
| 帖子内容 | | 保留 Discourse 的渲染 HTML：图片和灯箱、代码块（带复制按钮）、onebox 链接预览、引用、剧透、`<details>`、表情、@提及、表格 |
| 搜索 | `/search?q=` | 话题和帖子结果、高亮摘要、**更多结果** |
| 用户 | `/u/<名称>`、`/summary`、`/activity/topics`、`/activity/replies` | 资料头部、统计、热门话题、回复、类别和活动列表 |
| 通知 | 视图顶栏的铃铛 | 最近通知的下拉列表（只读） |

三种皮肤是布局不同，不只是颜色不同：old.reddit 有蓝色顶栏、投票箭头和分数列、缩略图和嵌套的方框评论；lobste.rs 有投票列、标签、"via" 署名和细的评论串线；Hacker News 有橙色顶栏、排名序号、`points by … | N comments` 小字和 40 px 的评论缩进。

![最新，old.reddit 亮色](docs/screenshots/disguise-list-reddit-light.png)

![最新，Hacker News 暗色](docs/screenshots/disguise-list-hn-dark.png)

![话题，lobste.rs 暗色](docs/screenshots/disguise-topic-lobsters-dark.png)

![话题，Hacker News 亮色](docs/screenshots/disguise-topic-hn-light.png)

![评论树，old.reddit 亮色](docs/screenshots/disguise-comments-reddit-light.png)

更多（每个主题的亮暗色，类别、类别页、搜索、用户页）在 [docs/screenshots](docs/screenshots/)。截图是在 meta.discourse.org 上拍的，它和 linux.do 用同一个 Discourse 软件，因为 linux.do 会拦截无头浏览器。

## 操作（需登录）

脚本自己从不发送写请求。每个操作都是去点 Discourse **自己的**控件，所以 linux.do 的回复框、草稿、频率限制、表情回应插件、权限和报错都和原版一模一样。操作只在你点击时才执行。

| 操作 | 做法 |
|---|---|
| 回复话题 / 回复某楼 | 点原版的回复按钮，原版回复框会浮在视图上面 |
| 引用 | 打开原版回复框并填入 `[quote="用户, post:N, topic:T"]`。先选中文字，就只引用选中的部分 |
| 点赞（表情回应） | 点原版的点赞按钮，之后从 `/posts/<id>.json` 重新读取计数 |
| 书签、编辑、举报 | 点原版的按钮或菜单项 |
| 新话题 | 点原版的"新建话题"按钮 |
| 登录 / 注册 | 点原版的按钮（弹窗，或在用整页登录的站点上进入 `/login`） |
| 分享、复制链接 | 由视图自己完成（复制帖子网址） |

如果该楼不在原版页面已加载的范围内，会先让原版页面跳到那一楼。找不到控件时，视图会提示，并给出回到原版的入口。

## 原版始终只差一步

- **原版视图**：视图顶栏的"native view"链接、`` ` ``（反引号）键、小标签里的"视图"分组，或脚本菜单。来回切换不用刷新。
- **没有重建的路径**会自动显示原版：`/admin`、`/u/<名称>/preferences`、私信、书签、通知页、`/tags` 总览、群组、徽章、审核、登录和注册页，以及视图不认识的任何网址。投票也在原版页面上操作。
- 如果重建视图 15 秒内没渲染出来，会自动交还原版页面，小标签显示"view failed"。
- 伪装后的网址**就是** Discourse 的网址，所以链接、书签和地址栏都不变。页面内路由切换、前进后退都会跟随。

## 切换和按键

- **小标签**（右下角）：主题（old.reddit、lobste.rs、Hacker News、关闭）、模式（自动、亮色、暗色）和视图（重建视图 / 原版页面）。
- `Alt+Shift+K` 按 old.reddit → lobste.rs → Hacker News → 关闭 循环。`Alt+Shift+N` 按 自动 → 亮色 → 暗色 循环。
- `` ` `` 切换原版页面。`/` 聚焦视图里的搜索框。`Esc` 关闭灯箱或通知。在输入框里打字时这些键都不会触发。
- **脚本菜单**：主题、模式、小标签、"显示原版页面"、"滚动时自动加载更多"。
- 保存的设置（`GM_setValue`）：`ldt_theme`、`ldt_mode`、`ldt_chip`、`ldt_on`（是否用重建视图，默认开）、`ldt_autopage`（默认开；也可在小标签的"滚动自动加载"或脚本菜单里切换）。

关闭主题会立刻恢复原版 linux.do。只关掉重建视图（`ldt_on` 为 false，或按 `` ` ``）时，脚本退回 0.1 版的换色，主题仍然生效。

## 它怎么盖住页面

视图是一个固定的全窗口图层，位于 Discourse 的回复框、弹窗、菜单和提示**下面**，所以它们仍会显示在视图上方。只有原版的顶栏和底部导航被隐藏。原版页面继续在下面渲染，视图才能复用它的按钮。

## 限制

- 用的是普通 DOM 渲染，不是 linux.do 自己的组件。linux.do 用插件加的功能，只要不是标准 Discourse 控件，就只能在原版页面使用。
- 原版页面也会在视图下面加载，所以数据会取两次。视图不发送阅读追踪，未读数和"已读"状态跟随原版页面的记录。
- 未实现：语法高亮、投票、引用展开、`j`/`k` 键、草稿列表，手机版布局只做了简单处理。
- 已用测试数据和 meta.discourse.org 实测。linux.do 会拦截测试用的无头浏览器，所以 linux.do 特有的行为（它的表情回应插件、需登录的搜索）需要手动检查。

## 开发

`npm test` 在 jsdom 里运行 `tests/linux-do-themes.test.js`（换色层，用保存的 Discourse 页面）和 `tests/linux-do-disguise.test.js`（重建视图：路由、三种皮肤、翻页、请求节流、回退到原版、操作、快捷键、路由竞争），数据是从 meta.discourse.org 抓下来放在 `tests/fixtures/linux-do/json/` 里的 JSON。

`npm run linuxdo-disguise-shots` 用真正的 Chrome 打开 meta.discourse.org 注入脚本，在 6 种主题/模式下只做未登录测试：列表、加载更多、话题、长话题、富内容帖子、灯箱、类别、标签、热门、搜索、用户页、原版切换、深链、登录跳转、`Alt+Shift+K` 和页面内路由切换，并生成 `docs/screenshots/disguise-*.png`。`npm run linuxdo-shots` 是旧的换色冒烟测试。
