# 弦谱 · 吉他谱微信小程序

> 随身的吉他谱夹：存谱、看谱、查和弦、收藏每一首想弹的歌。
> 代码严格按 `design/xianpu-ui-design.html` 的 16 屏设计稿实现（375×812 → rpx），后端使用 **PostgreSQL** 存储用户、曲谱与各界面配置数据。

```
吉他谱/
├─ design/                     # 高保真设计图纸（HTML + 长图 PNG）
├─ db/schema.sql               # PostgreSQL 表结构（v1，全部 CREATE IF NOT EXISTS）
├─ server/                     # Node.js + Express + PostgreSQL 后端
│  ├─ src/                     # app、db、auth、services、routes/*、seed-data.js
│  ├─ scripts/                 # migrate / reset / seed / smoke（84 项冒烟断言）
│  ├─ uploads/                 # 本地上传目录（生产建议换对象存储）
│  └─ .data/pg/                # PGlite 数据目录（未配置 DATABASE_URL 时的零安装模式）
├─ miniprogram/                # 原生微信小程序（自定义导航栏 + 自定义 tabBar）
│  ├─ app.js / app.json / app.wxss / config.js
│  ├─ utils/                   # request、auth、format、chords（本地指法库 + 移调）
│  ├─ components/              # nav-bar、xp-icon（线性图标，避开内置 icon）、brand-logo、chord-diagram（纯 WXML 指法图）、song-card
│  ├─ custom-tab-bar/          # 首页 / 曲库 / 和弦 / 我的
│  ├─ pages/                   # 15 个页面（见下表）
│  └─ assets/icons/            # 由 tools/gen-icons.js 生成的 SVG 线性图标
└─ tools/gen-icons.js          # 图标生成脚本（node tools/gen-icons.js）
```

---

## 一、快速开始

### 1. 启动后端

```bash
cd server
npm install
npm run migrate     # 建表
npm run seed        # 写入示例数据（12 首曲谱、37 个和弦（38 个把位）、演示用户「阿弦」等）
npm start           # http://127.0.0.1:3000  健康检查 /api/health
```

- **零安装模式（默认）**：不配置 `DATABASE_URL` 时，后端用 [PGlite](https://github.com/electric-sql/pglite)（真实 PostgreSQL 16 的 WASM 版，数据在 `server/.data/pg`）运行，SQL / JSONB / 事务与线上 PG 完全一致，**无需安装 PostgreSQL**。
- **连接真实 PostgreSQL**：`cp .env.example .env`，设置
  `DATABASE_URL=postgres://user:pass@host:5432/xianpu`（云数据库可加 `PGSSL=1`），再执行 `npm run migrate && npm run seed && npm start`。
- 其他脚本：`npm run reset`（清空重建，仅开发）、`npm run seed -- --force`（清空业务表后重写种子）、`npm run smoke`（84 项接口冒烟测试，覆盖登录、首页、曲库筛选、详情、谱面、搜索、和弦、收藏夹多选/新建/移除、谱夹、练习打卡、求谱悬赏与谱豆结算、上传导入、手动录入解析等，测试数据自动清理）。

### 2. 打开小程序

1. 微信开发者工具 → 导入项目，两种方式都可以：
   - **直接选项目根目录 `吉他谱/`**（推荐）：根目录 `project.config.json` 已配置 `"miniprogramRoot": "miniprogram/"`，并保留了你本机 DevTools 写入的 AppID；小程序代码在 `miniprogram/` 子目录，`db/`、`server/`、`design/` 不会被编译。
   - 或选 **`miniprogram/`** 子目录（该目录也有完整的 `project.config.json`）。
   > 若之前用根目录打开过、页面还停在「app.json 未找到」：保存后点一次工具栏「编译」（或关闭项目重新打开）即可。
2. 详情 → 本地设置：确认勾选 **「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」**（根目录 `project.config.json` 与 `project.private.config.json` 已把 `urlCheck` 设为 `false`，若 DevTools 仍拦截，手动勾选一次即可）。
3. 后端启动可用终端 `cd server && npm start`，也可直接双击根目录 **`start-backend.bat`**（等价于 `cd server && npm start`）；看到 `API ready on http://127.0.0.1:3000` 即成功。
4. `miniprogram/config.js` 已做**自动区分**：微信开发者工具模拟器自动用 `http://127.0.0.1:3000`；**真机调试**自动用 `LAN_IP`（当前配置为 `192.168.0.108`，即本机 Wi-Fi 的 IPv4）。手机与电脑需连同一个 Wi-Fi；如电脑 IP 变化，cmd 执行 `ipconfig` 更新 `LAN_IP` 即可。真机若仍提示「连不上服务」，多半是 Windows 防火墙未放行：首次启动后端弹窗点「允许访问」，或以管理员身份在 cmd 执行一次：
   ```
   netsh advfirewall firewall add rule name="xianpu-3000" dir=in action=allow protocol=TCP localport=3000
   ```
   另外「预览」二维码的正式版/体验版会强制校验 HTTPS 合法域名，本机 http 调试请用工具栏的「真机调试」；若路由器开启了 AP 隔离，可让电脑连手机热点后按新 IP 更新 `LAN_IP`。
5. 编译后进入登录页：
   - 点「**微信一键登录**」：未配置 `WECHAT_APPID/SECRET` 时会自动回退为**体验登录**，进入演示账号「**阿弦**」（已带 4 个收藏夹、3 个谱夹、连续 7 天练习记录、2 首自传谱）；
   - 点「**先随便看看**」：游客态浏览首页 / 曲库 / 搜索 / 和弦，点收藏、加谱夹时再弹窗一键登录。
   - 后端若要接入真实微信登录：在 `server/.env` 填 `WECHAT_APPID` / `WECHAT_SECRET`，前端会自动优先走 `wx.login → /api/auth/wechat`。

> 说明：设计稿中的导航栏与胶囊按钮由小程序原生实现（`navigationStyle: custom` + 右上角原生胶囊，页面自绘标题/返回/品牌区）；底部 Tab 为自定义 `custom-tab-bar`。

---

## 二、页面 ↔ 设计稿对照

| 设计稿 | 小程序页面 | 说明 |
|---|---|---|
| S01 启动与登录 | `pages/login/login` | 叠放曲谱纸（实时和弦指法图）、微信一键登录（自动回退体验登录）、游客浏览 |
| S02 首页 | `pages/index/index`（Tab 1） | 全部由 `/api/home` 的 `home_sections` 配置驱动：hero 大卡、为你推荐（换一批）、和弦速查、求谱墙条 |
| S03 曲库 | `pages/library/library`（Tab 2） | 分类 + 难度/调式/变调夹/排序筛选、分页加载、♥ 快捷收藏、求谱墙入口 |
| S04 搜索 | `pages/search/search` | 防抖联想、本地历史（10 条）、热搜榜（热/新/升标签）、猜你想搜、曲谱 + 和弦双结果 |
| S05 曲谱详情 | `pages/song/detail` | 元信息六宫格、和弦进行、谱面预览、★ 收藏弹层、加谱夹弹层 |
| S06 曲谱预览 | `pages/song/preview` | 谱面纸、和弦图 + 歌词上和弦名 + 六线谱行；副歌浅红高亮；A−/A+ 字号；变调；自动滚动；护眼；图片/PDF 谱翻页与缩放 |
| S07 预览设置弹层 | `pages/song/preview` 内弹层 | 移调 12 选调、变调夹 0–7/原谱、字号与滚动速度滑杆、三个开关、重置；设置保存到 `users.settings` |
| S08 我的谱夹 | `pages/shelf/shelf` | 谱夹卡片、云端同步条、最近添加、新建/重命名/删除、底部导入按钮 |
| S09 导入曲谱 | `pages/shelf/import` | 拍照/相册、文件（PDF/图片，`wx.chooseMessageFile`）、手动录入（实时解析歌词+和弦）；选归属谱夹或新建 |
| S10 和弦库 | `pages/chords/chords`（Tab 3） | 根音圆钮横滑、类型页签、和弦搜索、指法图宫格 |
| S11 和弦详情 | `pages/chords/detail` | 大号指法图、构成音、试听（占位）、按弦手指说明、多把位切换、含该和弦的曲谱 |
| S12 我的收藏夹 | `pages/favorites/favorites` | 全部收藏聚合卡、四宫格封面收藏夹、新建/重命名/删除、说明卡 |
| S13 收藏夹详情 | `pages/favorites/detail` | 倒序列表、红心取消收藏/移出、从第一首开始练习 |
| S14 收藏到收藏夹弹层 | 详情页 / 预览页 / 我的谱夹弹层 | 多选收藏夹、同名已添加标记、现场输入新建并自动勾选；全部取消 = 取消收藏 |
| S15 我的 | `pages/mine/mine`（Tab 4） | 资料卡、三项数据、本周练习柱状图（+10 分钟打卡）、功能菜单、编辑昵称/清缓存/退出 |
| S16 求谱墙 | `pages/requests/requests` | 筛选（全部/待接谱/进行中/已完成/高价悬赏）、接谱、交付结算、发布求谱（冻结谱豆） |
| （补充页） | `pages/shelf/detail` | 点开某个谱夹查看曲谱、移出、继续导入（支撑 S08 的完整闭环） |

---

## 三、数据库设计（`db/schema.sql`）

按「用户 / 曲谱 / 和弦 / 个人数据 / 社区 / 界面配置」六组拆分，所有时间 `timestamptz`，枚举以 `CHECK` 约束 + 应用层常量表达，便于后续扩展。

| 分组 | 表 | 关键字段 / 用途 |
|---|---|---|
| 用户 | `users` | `id uuid`（应用生成）、`openid`、`nickname`、`avatar_url`、`beans` 谱豆、`settings jsonb`（界面偏好：移调、字号、滚动速度、护眼、常亮…） |
| 曲谱 | `songs` | 标题、歌手、类型（弹唱谱/指弹谱/独奏谱/前奏谱）、原调、变调夹、难度、BPM、拍号、页数、封面配色/大字、评分、收藏数、来源（`official/image/file/manual`）、`owner_id`（用户私有谱）、`source_note` |
| 曲谱 | `score_sections` | 段落：主歌/副歌/前奏…，`highlight` 是否高亮，`chord_row text[]` 顶部指法图行 |
| 曲谱 | `score_lines` | 行：`lyric` 时 `data=[{chord,text}]`；`tab` 时 `data=[{s,f}]`（弦 0–5、品） |
| 曲谱 | `score_pages` | 图片/文件谱页：`image_url`、`ocr_status`、`ocr_text`（预留给 OCR 服务回填） |
| 曲谱 | `tags` / `song_tags` | 风格、场景、水平标签 |
| 和弦 | `chord_qualities` / `chords` / `chord_voicings` | 质量（major/minor/7/maj7/m7/sus4/sus2/add9/6）、根音与音级 `root_pc`、构成音；把位：`frets[6]`（-1 不弹 / 0 空弦）、`base_fret`、`barre`、`fingers`、`is_default` |
| 和弦 | `song_chords` | 曲谱-和弦引用（段落、位置），用于「含 Cadd9 的曲谱」与搜索 |
| 个人 | `favorite_folders` / `favorites` | 每人一个 `is_default` 默认收藏夹「我的收藏」；`favorites(folder_id, song_id)` 按收藏夹存行 → 一首歌可进多个收藏夹，「全部收藏」按 `song_id` 去重 |
| 个人 | `shelves` / `shelf_items` | 我的谱夹（长期存谱），含官方谱与用户导入谱 |
| 个人 | `practice_logs` | 按天记录的练琴分钟数（本周柱状图 / 连续天数 / 累计时长） |
| 社区 | `score_requests` | 求谱：曲名、类型、调式、变调夹、期限、悬赏谱豆、状态（wait/doing/done）、接谱人、时间戳 |
| 社区 | `bean_ledger` | 谱豆流水（发布悬赏扣减、交付入账） |
| 界面配置 | `home_sections` / `home_section_items` | 首页模块与条目：`hero` / `song_list` / `chord_quick` / `request_strip`，运营改表即可换首页内容 |
| 界面配置 | `banners` | 任意页面（`page_key`）顶部运营卡（预留，可随时投放） |
| 界面配置 | `hot_searches` | 热搜词、类型（歌曲/和弦）、徽标（热/新/升）、热度 |
| 界面配置 | `app_config` | `search_guesses`、`import_tips`、`preview_defaults`、`agreements`、`notices` 等键值 JSON |

关系要点：
- 收藏数 `songs.favorited_count` 为展示热度（种子为基数），在「用户首次收藏 / 最后取消收藏」时由接口 ±1 维护；
- 用户上传的谱 `owner_id = 当前用户` 且 `status='published'`，仅本人可见；官方谱 `owner_id IS NULL`；
- `favorite_folders` 每人最多 20 个、名称唯一（默认收藏夹不可重命名/删除）；`shelves` 同理。

---

## 四、API 一览（前缀 `/api`，返回 `{code:0,data}`，错误 `{code,message}`）

| 模块 | 方法与路径 | 说明 |
|---|---|---|
| 基础 | `GET /health`、`GET /config` | 健康检查（db 类型）；公开配置 + 登录能力开关 |
| 鉴权 | `POST /auth/wechat {code}`、`POST /auth/dev` | 微信 `code2session`；体验登录（演示账号「阿弦」）；均返回 JWT（30 天） |
| 首页 | `GET /home` | 按 `home_sections` 聚合返回各模块（hero 带和弦图、推荐曲谱、速查和弦、求谱条） |
| 曲谱 | `GET /songs` | 参数：`category/type/difficulty/keyName/capo/q/tag/sort(hot,new,fav,rating)/page/pageSize`；带 `isFavorited` |
| 曲谱 | `GET /songs/:id` | 详情：歌曲、首段预览、和弦进行（含指法）、`state{folderIds,shelfIds,isFavorited}` |
| 曲谱 | `GET /songs/:id/score` | 完整谱面：全部段落 + 行 + 图片/PDF 页 |
| 搜索 | `GET /search?q=`、`GET /search/hot` | 曲谱（歌名/歌手/专辑/和弦名）+ 和弦；热搜与猜你想搜 |
| 和弦 | `GET /chords/meta`、`GET /chords?root=&quality=&q=`、`GET /chords/:id` | 根音/类型筛选、默认指法；详情含全部把位、手指说明、含该和弦曲谱与总数 |
| 收藏夹 | `GET /favorites`、`POST /favorites` 相关：`POST /folders`、`PATCH /folders/:id`、`DELETE /folders/:id`、`POST /toggle`、`POST /quick`、`GET /folders/:id/songs`（`all`=全部）、`DELETE /folders/:folderId/songs/:songId`、`DELETE /songs/:songId` | `toggle` 为 S14 提交逻辑：`{songId, folderIds[], newFolderName?}`，可多选/新建/清空即取消收藏 |
| 谱夹 | `GET /shelves`、`POST /shelves`、`PATCH /shelves/:id`、`DELETE /shelves/:id`、`GET /shelves/:id`、`POST /shelves/:id/items`、`DELETE /shelves/:id/items/:songId` | 总览带最近添加（来源与时间） |
| 上传/导入 | `POST /uploads`（multipart `file`）、`POST /imports` | 上传图片/PDF 返回 `/uploads/xxx`；`mode=image/file/manual` 创建私有谱 + 谱页/解析段落 + 自动归入谱夹（默认「我的谱夹」） |
| 练习 | `POST /practice {minutes}`、`GET /practice/summary` | 按天累加（上限 600）；周柱状图、连续天数、累计时长 |
| 求谱墙 | `GET /requests?status=`、`POST /requests`、`POST /requests/:id/accept`、`POST /requests/:id/complete` | 发布即冻结谱豆并入流水；接单 → 进行中；交付 → 完成并把悬赏转给接谱人 |
| 我的 | `GET /me`、`PATCH /me` | 资料 + 统计 + 练习汇总 + 合并后的界面偏好；`settings` 仅允许白名单键 |

手动录入格式（`mode=manual` 的 `scoreText`）：
```
[主歌 A]
C 晚风吹过旧琴房 G 我把灯点亮
Am 指尖落在第六弦 F 慢慢哼唱

[副歌 B]
F 如果你也听见 G 就轻轻跟着唱
C 这一段旋律 写给明天的太阳
```
`[段落名]` 开启新段落（含「副歌」自动高亮）；每行的和弦写在歌词前，用空格分隔；段落内出现的和弦去重后成为顶部指法图行，并与 `chords` 表关联（未收录的和弦只显示名称）。

---

## 五、示例数据与「抓取 yopu.co」的说明

任务里提到「抓取上述网站的一些吉他谱做示例存储」，实际核查结果如下：

- `https://yopu.co/` 与 `/search`、`/song` 等均为**登录态 SPA**，服务端只返回 `<title>有谱么-登录 / 搜索 / 歌曲详情</title>` 与通用描述，页面数据由登录后的前端接口渲染；未登录状态拿不到曲谱列表或谱面正文；抓取正文还需要绕过登录，且曲谱编配与歌词属于受版权保护的内容，不适合直接复制进示例库。
- 因此示例库没有抓取 yopu 的曲谱正文，而是：
  1. **公开曲目元数据**：歌名、歌手、调式、变调夹、难度等事实信息（12 首，与设计稿一致：晴天、成都、平凡之路、稻香、七里香、起风了、夜曲、搁浅、卡农（指弹版）、天空之城（指弹），以及演示用户自传的「小星星（入门版）」「River Flows in You」）；
  2. **原创占位歌词 / 自动生成的示例六线谱**（和弦进行为常见公开进行，如 C–G–Am–F）；每首 `songs.source_note` 都写了来源说明；
  3. **演示用户与社区数据**：阿弦的 4 个收藏夹（弹唱练习 6 / 指弹曲目 4 / 想学的歌 2 / 演出曲目 5，去重 12 首）、3 个谱夹、7 天练习记录、4 条求谱墙数据（接单/进行中/已完成，含一条由阿弦接单的求谱）、6 条热搜、首页配置。
- 如需换成真实曲谱：`POST /api/imports`（手动录入或授权文本）或直接把授权谱面写入 `score_sections/score_lines` 即可，前端无需改动；`songs.source_url` 预留给来源链接。

---

## 六、需要你确认 / 后续可继续完善的内容

1. **微信侧凭证**：正式 AppID、`WECHAT_APPID`、`WECHAT_SECRET`；上线前把 `ALLOW_DEV_LOGIN=0`、更换 `JWT_SECRET`。
2. **部署与域名**：HTTPS API 域名（配置到小程序后台 `request` / `uploadFile` 合法域名）；`DATABASE_URL` 指向你的云 PostgreSQL；`uploads/` 改对象存储 + CDN（返回 URL 字段保持 `/uploads` 或绝对地址都能兼容）。
3. **曲谱 OCR**：`score_pages.ocr_status / ocr_text` 已预留，接入识别服务后回填 `score_sections/score_lines` 即可让图片谱变成可移调电子谱（当前图片/文件谱在预览页按页翻看 + 双指缩放）。
4. **和弦试听音色**：目前是占位提示（`app_config.notices.listen`），需要提供扫弦/分解示范音频素材或接入合成方案。
5. **求谱交付成品**：状态流转与谱豆结算已完成；「已完成 → 看谱」目前为提示，后续可给 `score_requests` 加 `song_id` 关联成品谱。
6. **内容合规**：上线前需替换为你拥有授权的曲谱/歌词；小程序涉及用户上传内容，需要补充内容安全审核（`msgSecCheck` / `mediaCheckAsync`）。
7. **可按需扩展但本次未做**：谱面收藏夹排序拖拽（接口已支持收藏时间倒序）、banner 运营位（表已建，未放数据）、微信支付购买谱豆（`bean_ledger` 已预留）。

---

## 七、已验证项

- `npm run migrate && npm run seed` 在 PGlite 上成功；`npm run smoke` **84 项全部通过**（含收藏夹多选/新建/移除、重复收藏计数、谱夹、练习、求谱接单/交付与谱豆结算、图片上传与手动录入解析、权限 401/404/409 校验）。
- 小程序 60+ 个 JS 文件 `node --check` 通过、JSON 全部合法、WXML 标签配平检查通过、静态图标引用全部存在、事件处理函数均有定义。
- 说明：本机未安装微信开发者工具，未做真机/模拟器运行截图；首次在开发者工具打开如遇样式细节问题（如 `slider` 宽度、`image` 加载 SVG 图标的兼容性），按报错微调即可，接口层已实测。

---

## 八、部署到 GitHub + 腾讯云服务器（Docker Compose + Caddy + PostgreSQL）

```
GitHub 私有仓库 ──(git push/pull)──▶ 腾讯云服务器 /opt/xianpu
                                        └─ docker compose（deploy/docker-compose.yml）
                                             ├─ caddy  :80 / :443   反向代理，有域名自动 HTTPS
                                             ├─ api    Node 22 :3000（启动自动 migrate + 首次 seed）
                                             └─ db     postgres:16-alpine（仅内网，数据卷 pgdata）
                                             上传文件卷 uploads；上传/数据库均不随容器重建丢失
```

仓库已内置的部署文件：

| 文件 | 作用 |
|---|---|
| `deploy/Dockerfile.api` | API 镜像（node:22-alpine，非 root，启动即建表 + 首次写种子 + 启动服务） |
| `deploy/docker-compose.yml` | `db` + `api` + `caddy` 三个服务，含健康检查、数据卷、`restart: unless-stopped` |
| `deploy/Caddyfile` | `{$SITE_ADDR}` 反向代理到 `api:3000`（`:80` 纯 HTTP / 域名自动 Let's Encrypt） |
| `deploy/.env.example` | 部署变量模板（数据库密码、JWT_SECRET、`SITE_ADDR`、微信 AppID/Secret、`ALLOW_DEV_LOGIN`） |
| `deploy/setup-server.sh` | 新服务器装 Docker + Compose 插件（Ubuntu/Debian 走腾讯云镜像源） |
| `deploy/deploy.sh` | 服务器端一键部署：`git reset --hard origin/main` → `docker compose up -d --build` → 健康检查 |
| `deploy/github-actions-deploy.example.yml` | 可选：push 后自动 SSH 部署的 GitHub Actions 模板（复制到 `.github/workflows/` 并配 Secrets 后启用） |
| `.github/workflows/ci.yml` | push / PR 自动跑 `migrate + seed + smoke`（84 项断言，用 PGlite，无需外部数据库） |

### 步骤

1. **GitHub 仓库**：在 GitHub 新建**空**仓库（不要勾选 README / .gitignore / LICENSE，建议 Private），本机已配置 `byYourSide007` 的 SSH key：
   ```bash
   git remote add origin git@github.com:byYourSide007/<仓库名>.git
   git push -u origin main
   ```
2. **服务器端口**：腾讯云控制台 → 防火墙 / 安全组，入站放行 **TCP 22、80、443**（用 IP 直连调试时，Caddy 也在 80 上，无需额外开 3000）。
3. **服务器初始化与部署**（Ubuntu 22.04/24.04 最省事）：
   ```bash
   ssh root@<服务器公网IP>
   # 私有仓库：把服务器公钥加到 GitHub 仓库 Settings → Deploy keys（只读）后再 clone
   git clone git@github.com:byYourSide007/<仓库名>.git /opt/xianpu
   cd /opt/xianpu
   bash deploy/setup-server.sh          # 装 docker + compose 插件
   cp deploy/.env.example deploy/.env   # 修改 POSTGRES_PASSWORD、JWT_SECRET；先保持 ALLOW_DEV_LOGIN=1
   bash deploy/deploy.sh                # 构建启动 + 自动健康检查
   curl http://127.0.0.1/api/health     # {"code":0,"data":{"ok":true,"db":"pg",...}}
   ```
4. **两种访问形态**：
   - **暂无域名**：`deploy/.env` 里 `SITE_ADDR=:80`，用 `http://<公网IP>/api/health` 验证；`miniprogram/config.js` 设 `SERVER_BASE = 'http://<公网IP>'`，用「真机调试」联调（发布版必须 HTTPS 域名）。
   - **有域名（大陆服务器需 ICP 备案）**：域名 A 记录解析到公网 IP → `SITE_ADDR=xianpu.example.com` → `bash deploy/deploy.sh`，Caddy 自动申请续期 HTTPS 证书；`curl https://xianpu.example.com/api/health` 正常后把 `SERVER_BASE` 改成该域名。
5. **更新发布**：本地 `git push` → 服务器 `cd /opt/xianpu && bash deploy/deploy.sh`；或复制 `deploy/github-actions-deploy.example.yml` 到 `.github/workflows/deploy.yml` 并配置 `SERVER_HOST / SERVER_USER / SERVER_PORT / SERVER_SSH_KEY / APP_DIR` 后自动部署。
6. **上线前**：`deploy/.env` 填 `WECHAT_APPID`、`WECHAT_SECRET`，`ALLOW_DEV_LOGIN=0`，重跑 `deploy.sh`；微信公众平台「开发管理 → 开发设置 → 服务器域名」配置 `https://你的域名` 到 request / uploadFile / downloadFile；`miniprogram/config.js` 改正式 `SERVER_BASE` 并去掉 `project.private.config` 里的关闭校验。
7. **运维备忘**：`cd /opt/xianpu/deploy && docker compose ps | logs -f api | restart api`；数据库备份 `docker compose exec db pg_dump -U xianpu xianpu | gzip > backup.sql.gz`；升级 PostgreSQL 主版本前先备份 `pgdata` 卷。

> 说明：`deploy/.env`、`server/.env`、`server/.data/`、`server/uploads/`、`*.log`、`.workbuddy/`、`project.private.config.json` 已写入 `.gitignore`，不会上传到 GitHub。

## 九、常见问题

- **「app.json 未找到」/ 模拟器启动失败**：说明导入的是仓库根目录但未配置 `miniprogramRoot`。已在根目录 `project.config.json` 增加 `"miniprogramRoot": "miniprogram/"`（`app.json` 在 `miniprogram/` 内）；保存后点「编译」或重新打开项目。
- **自定义图标组件为什么叫 `xp-icon`**：微信内置了 `<icon>` 组件，自定义组件同名会冲突，因此统一改名为 `<xp-icon>`（目录仍在 `components/icon/`）。
- **提示「连不上服务，请确认后端已启动」**：① 后端未启动（终端 `cd server && npm start`，或双击 `start-backend.bat`）；② 手机真机调试访问的是 `127.0.0.1`（手机自己的回环地址）——`config.js` 已改为真机自动用 `LAN_IP=192.168.0.108`，需重新编译后再点「真机调试」；③ 手机与电脑不在同一 Wi-Fi / 路由器开 AP 隔离 / Windows 防火墙拦截 Node.js（见上文放行 3000 端口）。
- **WXSS 报 `unexpected token` / `unexpected @`**：WXSS 选择器不支持中文标识符（如 `.ht-新`）。项目里热搜徽标已改为 `badgeCls`（`hot/new/up`）映射，避免在 `.wxss` 中写中文类名；后续加样式时类名请保持英文、数字、`-`、`_`。
