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

## 八、部署到腾讯云服务器（Git + Docker Compose + Caddy + PostgreSQL）

> **可以，直接使用 Git 部署即可**：本地 `git push` 到 GitHub，全新 Ubuntu 服务器只需先 `git clone` 一次，之后每次发布执行 `bash deploy/deploy.sh` 自动拉取最新代码并重建容器。数据库与上传文件保存在固定的外部 Docker 卷（`xianpu_pgdata` / `xianpu_uploads`），重复部署不丢数据；`deploy/.env`（随机密钥、域名、微信配置）不入库、不会被覆盖。

```
本机 --git push--> GitHub 私有仓库 --git pull--> 腾讯云服务器 /opt/xianpu
                                                   └─ docker compose（deploy/docker-compose.yml）
                                                        ├─ caddy  :80 / :443   反向代理，有域名自动 HTTPS
                                                        ├─ api    Node 22 :3000（启动自动 migrate + 首次 seed）
                                                        └─ db     postgres:16-alpine（仅本机 127.0.0.1:5432 映射，数据卷 xianpu_pgdata）
                                                        上传文件卷 xianpu_uploads；外部卷不随重建 / down -v 删除
```

仓库已内置的部署文件：

| 文件 | 作用 |
|---|---|
| `deploy/Dockerfile.api` | API 镜像（node:22-alpine，非 root，启动即建表 + 首次写种子 + 启动服务；npm 默认走国内镜像，可用 `NPM_REGISTRY` 覆盖） |
| `deploy/docker-compose.yml` | `db` + `api` + `caddy` 三个服务，含健康检查、数据卷、`restart: unless-stopped`；`db` 仅映射 `127.0.0.1:${DB_HOST_PORT:-5432}` 供本机 / SSH 隧道访问 |
| `deploy/Caddyfile` | `{$SITE_ADDR}` 反向代理到 `api:3000`（`:80` 纯 HTTP / 域名自动 Let's Encrypt） |
| `deploy/.env.example` | 部署变量模板（数据库密码、JWT_SECRET、`SITE_ADDR`、`DB_HOST_PORT`、微信 AppID/Secret、`ALLOW_DEV_LOGIN`、`SKIP_SEED`） |
| `deploy/setup-server.sh` | 新服务器初始化：补装 git / curl → 装 Docker + Compose 插件（腾讯云镜像源）→ 写 `/etc/docker/daemon.json` 启用腾讯云 Docker 镜像加速与日志轮转 → 当前用户加入 docker 组 |
| `deploy/deploy.sh` | 服务器端 git 部署：`git fetch + reset --hard origin/main` → 首次自动生成 `.env`（随机密码/密钥）→ 确保外部数据卷存在 → `docker compose up -d --build` → 健康检查（支持非 root 自动 sudo） |
| `deploy/backup.sh` | 备份脚本：导出 PostgreSQL（`.sql.gz`）+ 上传文件（`.tar.gz`）到 `~/xianpu-backups`，自动清理过期备份 |
| `deploy/github-actions-deploy.example.yml` | 可选：push 后自动 SSH 部署的 GitHub Actions 模板（复制到 `.github/workflows/` 并配 Secrets 后启用） |
| `deploy/deploy-to-tencent.sh` | 可选：不走 GitHub 的本机直传部署脚本（Windows 可双击根目录 `deploy-to-tencent.bat`） |
| `.github/workflows/ci.yml` | push / PR 自动跑 `migrate + seed + smoke`（84 项断言，用 PGlite，无需外部数据库） |

### 全新 Ubuntu 服务器部署步骤

**0. 前置准备**

- 腾讯云 CVM / 轻量服务器，系统 Ubuntu 22.04 或 24.04，记下**公网 IP** 和登录方式。
- 腾讯云控制台 → 安全组 / 防火墙：入站放行 **TCP 22、80、443**（80/443 给 Caddy；Caddy 已同时监听，无需开放 3000）。
- 本机代码已推送到 GitHub 仓库 `byYourSide007/guitar_weixin` 的 `main` 分支（仓库建议 Private）。
- 若系统启用了 `ufw`：`sudo ufw allow 22,80,443/tcp`。

**1. 在服务器上生成部署公钥，并加到 GitHub（只读）**

```bash
ssh root@<服务器公网IP>        # 若腾讯云默认用户是 ubuntu：ssh ubuntu@<服务器公网IP>
ssh-keygen -t ed25519 -C "xianpu-deploy" -f ~/.ssh/id_ed25519_xianpu -N ""
cat ~/.ssh/id_ed25519_xianpu.pub
```

复制输出的整行 `ssh-ed25519 ...` → GitHub 仓库 `Settings → Deploy keys → Add deploy key`，粘贴并保存（**不需要**勾选 Write access）。

然后让服务器的 git 走 GitHub 的 443 端口（国内服务器直连 github.com:22 经常慢或超时）：

```bash
mkdir -p ~/.ssh && chmod 700 ~/.ssh
cat >> ~/.ssh/config <<'EOF'
Host github.com
  HostName ssh.github.com
  Port 443
  User git
  IdentityFile ~/.ssh/id_ed25519_xianpu
  IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config
ssh -T git@github.com
# 首次会询问 fingerprint，输入 yes；看到 "Hi byYourSide007/... You've successfully authenticated" 即成功
```

> 备选：不用公钥也可以用 HTTPS + GitHub Personal Access Token 克隆（`git clone https://<token>@github.com/byYourSide007/guitar_weixin.git /opt/xianpu`），但 token 会留在 remote URL 中，不如 Deploy Key 干净。

**2. 克隆代码到 `/opt/xianpu`**

```bash
sudo mkdir -p /opt/xianpu && sudo chown -R "$USER":"$USER" /opt/xianpu
git clone git@github.com:byYourSide007/guitar_weixin.git /opt/xianpu
cd /opt/xianpu
```

> 用当前普通用户克隆（不要 `sudo git clone`），否则之后普通用户执行 `deploy.sh` 内 git 会报 `dubious ownership`。若已用 root 克隆，后续也用 root 执行即可。

**3. 安装 Docker 与 Compose 插件**

```bash
bash deploy/setup-server.sh        # 普通用户会自动 sudo；顺带补装 git
```

看到 `docker --version` 和 `docker compose version` 输出版本号即成功。脚本会写入 `/etc/docker/daemon.json` 使用腾讯云内网镜像加速（`mirror.ccs.tencentyun.com`），把当前用户加入 docker 组（重新登录后免 sudo）。

**4. 首次部署**

```bash
bash deploy/deploy.sh
```

- 首次运行若没有 `deploy/.env`，会自动复制模板并把 `POSTGRES_PASSWORD`、`JWT_SECRET` 替换为**随机值**（文件权限 600）；之后再次部署不会覆盖这两个密钥（数据库数据卷依赖它）。
- 会先确保外部数据卷 `xianpu_pgdata`（PostgreSQL 数据）、`xianpu_uploads`（上传文件）存在——只创建，不删除；之后数据库端口仅映射到服务器本机 `127.0.0.1:5432`（不暴露公网）。
- 接着执行 `docker compose up -d --build --remove-orphans`：首次约 2~5 分钟（拉取 `node:22-alpine`、`postgres:16-alpine`、`caddy:2-alpine` 镜像 + `npm ci` + 建表 + 空库写入示例数据）。
- 最后自动做本机健康检查，成功会输出 `[deploy] 部署成功 ✅` 与容器状态。

验证：

```bash
curl http://127.0.0.1/api/health                  # 服务器上执行，返回 {"code":0,"data":{"ok":true,"db":"pg",...}}
curl http://<服务器公网IP>/api/health              # 在自己电脑执行（需安全组已放行 80）
```

> **数据库如何初始化**：`api` 容器启动时依次执行 `node scripts/migrate.js`（运行 `db/schema.sql`，全部 `IF NOT EXISTS`，可重复执行）和 `node scripts/seed.js`（仅空库写入示例数据，已有数据自动跳过）。数据保存在外部卷 `xianpu_pgdata`（上传文件在 `xianpu_uploads`），重建容器 / 重复部署不会丢；因为卷声明为 `external`，**即使误执行 `docker compose down -v` 也不会删除**（真要清空必须显式 `docker volume rm xianpu_pgdata xianpu_uploads`）。**只建表、不写演示数据**（正式上线用自有内容时）：在 `deploy/.env` 设 `SKIP_SEED=1` 后 `bash deploy/deploy.sh`；之后想手动补种：`docker compose exec api node scripts/seed.js`。
> **体验登录与生产开关**：显式 `ALLOW_DEV_LOGIN=1/0` 优先；未设置时开发默认开启、`NODE_ENV=production` 默认关闭。验收期可保持 `ALLOW_DEV_LOGIN=1`，**正式上线必须填好 `WECHAT_APPID/WECHAT_SECRET` 后再改 `0`**，否则小程序端没有任何登录方式（一键登录会返回 403/503）。

**5. 后续更新发布**

```bash
# 本机：提交并推送
git add -A && git commit -m "feat: ..." && git push

# 服务器：拉取最新代码 → 重建启动 → 健康检查（一条命令）
cd /opt/xianpu && bash deploy/deploy.sh
```

- 默认部署 `main` 分支，可 `DEPLOY_BRANCH=master bash deploy/deploy.sh` 覆盖；`SKIP_PULL=1 bash deploy/deploy.sh` 可跳过 git 拉取，仅用服务器当前代码重建。
- 想 push 后自动部署：复制 `deploy/github-actions-deploy.example.yml` 到 `.github/workflows/deploy.yml`，在仓库 Secrets 配置 `SERVER_HOST / SERVER_USER / SERVER_PORT / SERVER_SSH_KEY / APP_DIR`。
- `deploy/.env` 已在 `.gitignore` 中，`git reset --hard` 不会删除它，也不会覆盖它。

**6. 两种访问形态**

- **暂无域名**：`deploy/.env` 保持 `SITE_ADDR=:80`，用 `http://<公网IP>/api/health` 验证；`miniprogram/config.js` 设 `SERVER_BASE = 'http://<公网IP>'`，用「真机调试」联调（发布版必须 HTTPS 域名）。
- **有域名（大陆服务器需 ICP 备案）**：域名 A 记录解析到公网 IP → 改 `deploy/.env` 的 `SITE_ADDR=xianpu.example.com` → `bash deploy/deploy.sh`，Caddy 自动申请/续期 HTTPS 证书；`curl https://xianpu.example.com/api/health` 正常后把 `SERVER_BASE` 改成该域名。

**7. 正式上线前**

- `deploy/.env` 填 `WECHAT_APPID`、`WECHAT_SECRET`，`ALLOW_DEV_LOGIN=0`，重跑 `deploy.sh`；不需要演示内容时设 `SKIP_SEED=1`（仅空库生效），测试期已写入演示数据的可清理演示用户「阿弦」（`openid='dev_default'`）及其收藏夹/谱夹/求谱，或确认无用后彻底重建数据（⚠️ **会清空数据库和上传文件，不可恢复**）：`cd deploy && docker compose down && docker volume rm xianpu_pgdata xianpu_uploads && cd .. && bash deploy/deploy.sh`。
- 微信公众平台「开发管理 → 开发设置 → 服务器域名」配置 `https://你的域名` 到 request / uploadFile / downloadFile。
- `miniprogram/config.js` 改正式 `SERVER_BASE`，去掉本机关闭域名校验的调试设置。

**8. 数据持久化、数据库连接与备份（运维备忘）**

- **数据卷**：`xianpu_pgdata`（PostgreSQL，容器内 `/var/lib/postgresql/data`）与 `xianpu_uploads`（上传文件）是**外部卷**，`deploy.sh` 只 `docker volume create` 或复用、从不删除；重复部署、重建容器、甚至 `docker compose down -v` 都不会丢数据。只有显式 `docker volume rm`、手动删卷、或整机 / 云盘损坏才会丢。
- **数据库连接**：`db` 只映射到服务器本机 **`127.0.0.1:5432`**（可在 `deploy/.env` 用 `DB_HOST_PORT` 改端口），公网访问不到；账号密码在服务器的 `deploy/.env`（默认用户/库 `xianpu`、`POSTGRES_PASSWORD` 为首次生成的随机值）。

```bash
cd /opt/xianpu/deploy             # 换成你的实际目录，如 ~/project/guitar_weixin/deploy
docker compose ps                  # 容器状态
docker compose logs -f api         # API 日志（Ctrl+C 退出）
docker compose restart api         # 重启 API
docker compose exec db psql -U xianpu -d xianpu    # 进数据库命令行（\dt 看表，\q 退出）
grep -E '^(POSTGRES_DB|POSTGRES_USER|POSTGRES_PASSWORD)=' .env   # 查看账号密码（勿外传）

# 本地图形客户端（DBeaver / DataGrip 等）：先在自己电脑开 SSH 隧道，保持窗口不关
#   ssh -N -L 15432:127.0.0.1:5432 ubuntu@101.43.103.176
# 再连 127.0.0.1:15432，数据库 xianpu，用户 xianpu，密码取 .env 里的 POSTGRES_PASSWORD

# 备份（PostgreSQL + 上传文件）：存 ~/xianpu-backups，保留 14 天（可传参改天数）
cd /opt/xianpu && bash deploy/backup.sh 14

# 每日 03:30 自动备份（crontab；把 /opt/xianpu 换成你的实际目录，如 ~/project/guitar_weixin；当前用户需 docker ps 免 sudo）
(crontab -l 2>/dev/null; echo "30 3 * * * cd /opt/xianpu && /bin/bash deploy/backup.sh 14 >> $HOME/xianpu-backup.log 2>&1") | crontab -

# 恢复数据库：gunzip -c ~/xianpu-backups/xianpu-db-<时间>.sql.gz | docker compose exec -T db psql -U xianpu -d xianpu
# 恢复上传文件：docker compose exec -T api tar xzf - -C /app/server/uploads < ~/xianpu-backups/xianpu-uploads-<时间>.tar.gz
# 升级 / 排障：改 deploy/.env 后 cd /opt/xianpu && bash deploy/deploy.sh
```

> 想更稳妥可同时开启腾讯云云硬盘快照（控制台 → 云硬盘 → 快照策略，每日自动），备份脚本 + 快照双保险。

**Git 部署常见失败对照**

| 现象 | 原因 / 解决 |
|---|---|
| `git fetch` 报 `Permission denied (publickey)` | Deploy Key 未加到该仓库，或 `~/.ssh/config` 的 `IdentityFile` 路径/权限（`600`）不对；`ssh -T git@github.com` 自测 |
| `Connection timed out` / 22 端口不通 | 按步骤 1 配 `HostName ssh.github.com / Port 443` 走 443 |
| `detected dubious ownership` | 克隆和运行 `deploy.sh` 的不是同一用户：换同一用户执行，或 `git config --global --add safe.directory /opt/xianpu` |
| `docker compose up` 报端口占用 | 80/443 被 nginx/apache 等占用：`ss -lntp \| grep -E ':80 \|:443 '`，停掉旧服务或改 `.env` 的 `HTTP_PORT / HTTPS_PORT`（改后访问地址带端口） |
| `docker compose up` 报 5432 端口占用 | 服务器本机已有 PostgreSQL 等占用 5432：在 `deploy/.env` 设 `DB_HOST_PORT=15432`（或其它端口）后重跑 `deploy.sh`，SSH 隧道 / 客户端连接时相应改用该端口 |
| 容器起来了但健康检查失败 | `cd /opt/xianpu/deploy && docker compose logs --tail=100 api`；首次建库失败多为数据库还没就绪，重跑 `deploy.sh` 或等 10 秒 |
| 拉镜像很慢 / 超时 | 确认 `/etc/docker/daemon.json` 已写入腾讯云镜像源并 `systemctl restart docker`（仅腾讯云 CVM 内网可用）；npm 构建走 npmmirror |

> 说明：`deploy/.env`、`deploy/deploy.local.env`、`server/.env`、`server/.data/`、`server/uploads/`、`*.log`、`.workbuddy/`、`project.private.config.json` 已写入 `.gitignore`，不会上传到 GitHub。

### 附：不走 GitHub 的本机直传方式（可选）

如果服务器访问 GitHub 不稳定，也可以用本机直接上传：在项目根目录运行 `bash deploy/deploy-to-tencent.sh`（Windows 可双击 `deploy-to-tencent.bat`），首次按提示填服务器 IP / SSH 用户等并保存到 `deploy/deploy.local.env`，之后每次本地改完直接重跑即可；服务器端仍用同一套 `docker-compose.yml` 与 Caddy。详见脚本 `--help`。

## 九、常见问题

- **数据库现在到底有没有用？「体验登录」是不是假登录？**：全部业务数据（用户、曲谱、和弦、收藏夹、谱夹、练习、求谱、界面配置）都落 PostgreSQL：本机默认用内嵌 PGlite（数据在 `server/.data/pg`），生产用 Compose 里的 `postgres:16`，接口层同一套 SQL。体验登录只是鉴权方式之一——未配置微信凭证时用演示账号「阿弦」签发真实 JWT，写入照常进库；配置 `WECHAT_APPID/SECRET` 后小程序自动改用 `wx.login → /api/auth/wechat`。看 `/api/health` 返回的 `db`（`pglite` / `pg`）即可确认当前数据库。
- **如何初始化 / 重置本地数据库**：`cd server && npm run migrate`（建表，幂等）→ `npm run seed`（空库写入示例数据）→ `npm start`；重置用 `npm run reset && npm run seed`（仅开发环境有效，`NODE_ENV=production` 会被拒绝）。连接真实 PostgreSQL：`cp .env.example .env` 填 `DATABASE_URL`（云库加 `PGSSL=1`），再执行同样三条命令。
- **「app.json 未找到」/ 模拟器启动失败**：说明导入的是仓库根目录但未配置 `miniprogramRoot`。已在根目录 `project.config.json` 增加 `"miniprogramRoot": "miniprogram/"`（`app.json` 在 `miniprogram/` 内）；保存后点「编译」或重新打开项目。
- **自定义图标组件为什么叫 `xp-icon`**：微信内置了 `<icon>` 组件，自定义组件同名会冲突，因此统一改名为 `<xp-icon>`（目录仍在 `components/icon/`）。
- **提示「连不上服务，请确认后端已启动」**：① 后端未启动（终端 `cd server && npm start`，或双击 `start-backend.bat`）；② 手机真机调试访问的是 `127.0.0.1`（手机自己的回环地址）——`config.js` 已改为真机自动用 `LAN_IP=192.168.0.108`，需重新编译后再点「真机调试」；③ 手机与电脑不在同一 Wi-Fi / 路由器开 AP 隔离 / Windows 防火墙拦截 Node.js（见上文放行 3000 端口）。
- **WXSS 报 `unexpected token` / `unexpected @`**：WXSS 选择器不支持中文标识符（如 `.ht-新`）。项目里热搜徽标已改为 `badgeCls`（`hot/new/up`）映射，避免在 `.wxss` 中写中文类名；后续加样式时类名请保持英文、数字、`-`、`_`。
