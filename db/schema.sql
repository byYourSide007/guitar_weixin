-- ============================================================
-- 弦谱 · 微信小程序 PostgreSQL Schema (v1)
-- 适用：PostgreSQL 14+（含 PGlite / 云数据库 PostgreSQL）
-- 说明：
--   1) 用户：users（openid + 偏好 settings）
--   2) 曲谱：songs / score_sections / score_lines / score_pages / tags
--   3) 和弦：chord_qualities / chords / chord_voicings / song_chords
--   4) 个人数据：favorite_folders / favorites / shelves / shelf_items / practice_logs
--   5) 社区：score_requests / bean_ledger
--   6) 界面配置（CMS）：banners / home_sections / home_section_items / hot_searches / app_config
-- 所有时间使用 timestamptz；枚举值用 CHECK 约束 + 应用层常量，便于后续平滑扩展。
-- ============================================================

-- ---------- 迁移记录 ----------
CREATE TABLE IF NOT EXISTS schema_migrations (
  version    text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- 1. 用户
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  id          uuid PRIMARY KEY,                         -- 应用层生成 crypto.randomUUID()
  openid      text UNIQUE,                              -- 微信 openid
  unionid     text,
  nickname    text NOT NULL DEFAULT '琴友',
  avatar_url  text,
  bio         text NOT NULL DEFAULT '',
  beans       integer NOT NULL DEFAULT 300 CHECK (beans >= 0),   -- 谱豆余额（求谱悬赏用）
  settings    jsonb NOT NULL DEFAULT '{}'::jsonb,        -- 界面偏好：{ preview:{fontScale,scrollSpeed,showChords,eyeCare,keepAwake}, transKey, ... }
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- 2. 曲谱（含用户上传的私人谱：source_type != 'official' 且 owner_id 非空）
-- ============================================================
CREATE TABLE IF NOT EXISTS songs (
  id              serial PRIMARY KEY,
  title           text NOT NULL,
  artist          text NOT NULL DEFAULT '未知歌手',
  album           text,
  type            text NOT NULL DEFAULT '弹唱谱' CHECK (type IN ('弹唱谱','指弹谱','独奏谱','前奏谱')),
  key_name        text NOT NULL DEFAULT 'C',             -- 原调：C / G / D ...
  capo            smallint NOT NULL DEFAULT 0 CHECK (capo BETWEEN 0 AND 12),
  difficulty      smallint NOT NULL DEFAULT 1 CHECK (difficulty BETWEEN 1 AND 3),  -- 1 初级 2 中级 3 高级
  bpm             smallint,
  time_signature  text NOT NULL DEFAULT '4/4',
  page_count      smallint NOT NULL DEFAULT 1,
  cover_key       text NOT NULL DEFAULT 'qt',            -- 封面配色 key（qt/cd/pf/dx/ql/kn/tc/xx/rv/ai/yq/gs）
  cover_char      text,                                  -- 封面大字，默认取歌名首字
  rating          numeric(2,1) NOT NULL DEFAULT 4.8,
  favorited_count integer NOT NULL DEFAULT 0,            -- 收藏人数（去重用户数；种子数据为热度基数）
  description     text NOT NULL DEFAULT '',
  source_type     text NOT NULL DEFAULT 'official' CHECK (source_type IN ('official','image','file','manual')),
  owner_id        uuid REFERENCES users(id) ON DELETE CASCADE,   -- 官方谱为 NULL
  status          text NOT NULL DEFAULT 'published' CHECK (status IN ('published','draft')),
  source_url      text,                                  -- 外部来源链接（如授权谱库）
  source_note     text,                                  -- 数据 / 版权备注
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_songs_owner      ON songs(owner_id);
CREATE INDEX IF NOT EXISTS idx_songs_type       ON songs(type);
CREATE INDEX IF NOT EXISTS idx_songs_hot        ON songs(favorited_count DESC);
CREATE INDEX IF NOT EXISTS idx_songs_created    ON songs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_songs_title_low  ON songs(lower(title));
CREATE INDEX IF NOT EXISTS idx_songs_artist_low ON songs(lower(artist));
-- 官方谱按 (歌名, 歌手) 唯一，方便重复执行种子
CREATE UNIQUE INDEX IF NOT EXISTS uq_songs_official ON songs(title, artist) WHERE source_type = 'official' AND owner_id IS NULL;

-- 标签（风格 / 场景 / 水平）
CREATE TABLE IF NOT EXISTS tags (
  id    serial PRIMARY KEY,
  kind  text NOT NULL DEFAULT 'style',                   -- style 风格 / level 水平 / scene 场景
  name  text NOT NULL,
  sort  integer NOT NULL DEFAULT 0,
  UNIQUE (kind, name)
);
CREATE TABLE IF NOT EXISTS song_tags (
  song_id integer NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  tag_id  integer NOT NULL REFERENCES tags(id)  ON DELETE CASCADE,
  PRIMARY KEY (song_id, tag_id)
);

-- 曲谱段落（主歌 A / 副歌 B ...）
CREATE TABLE IF NOT EXISTS score_sections (
  id        serial PRIMARY KEY,
  song_id   integer NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  ordinal   integer NOT NULL DEFAULT 0,
  name      text NOT NULL DEFAULT '主歌 A',
  kind      text NOT NULL DEFAULT 'verse' CHECK (kind IN ('intro','verse','chorus','bridge','outro')),
  highlight boolean NOT NULL DEFAULT false,             -- 预览页是否用浅红底高亮
  chord_row text[] NOT NULL DEFAULT '{}',               -- 段落顶部指法图行，如 {C,G,Am,F}
  UNIQUE (song_id, ordinal)
);

-- 段落下每一行：歌词行（data = [{chord,text}]）或六线谱行（data = [{s,f}]，s: 0=最细弦）
CREATE TABLE IF NOT EXISTS score_lines (
  id         serial PRIMARY KEY,
  section_id integer NOT NULL REFERENCES score_sections(id) ON DELETE CASCADE,
  song_id    integer NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  ordinal    integer NOT NULL DEFAULT 0,
  line_type  text NOT NULL DEFAULT 'lyric' CHECK (line_type IN ('lyric','tab')),
  content    text NOT NULL DEFAULT '',                  -- 歌词纯文本（便于检索 / 复制）
  data       jsonb NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE (section_id, ordinal)
);
CREATE INDEX IF NOT EXISTS idx_score_lines_song ON score_lines(song_id);

-- 用户上传的图片 / 文件谱页（OCR 状态供后续接入识别服务）
CREATE TABLE IF NOT EXISTS score_pages (
  id         serial PRIMARY KEY,
  song_id    integer NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  page_no    smallint NOT NULL DEFAULT 1,
  image_url  text NOT NULL,
  width      integer,
  height     integer,
  ocr_status text NOT NULL DEFAULT 'pending' CHECK (ocr_status IN ('pending','processing','done','failed')),
  ocr_text   text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (song_id, page_no)
);

-- ============================================================
-- 3. 和弦库
-- ============================================================
CREATE TABLE IF NOT EXISTS chord_qualities (
  code  text PRIMARY KEY,                               -- major / minor / 7 / maj7 / m7 / sus4 / sus2 / add9 / 6 ...
  label text NOT NULL,                                  -- 大三 / 小三 / 属七 ...
  sort  integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS chords (
  id          serial PRIMARY KEY,
  name        text NOT NULL UNIQUE,                     -- C / Am / Cadd9 ...
  root        text NOT NULL,                            -- C / C# / D ...
  root_pc     smallint NOT NULL CHECK (root_pc BETWEEN 0 AND 11),  -- 音级，移调计算用
  quality     text NOT NULL REFERENCES chord_qualities(code),
  notes       text[] NOT NULL DEFAULT '{}',             -- 构成音，如 {C,E,G,D}
  alias       text,                                     -- C(add9) · C 加九和弦
  description text NOT NULL DEFAULT '',
  sort        integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_chords_root ON chords(root, sort);

-- 指法把位：frets 为 6 个整数（6 弦→1 弦；-1 不弹，0 空弦）；barre 记录横按 {from,to,fret}
CREATE TABLE IF NOT EXISTS chord_voicings (
  id         serial PRIMARY KEY,
  chord_id   integer NOT NULL REFERENCES chords(id) ON DELETE CASCADE,
  name       text NOT NULL DEFAULT '开放把位',
  base_fret  smallint NOT NULL DEFAULT 1 CHECK (base_fret BETWEEN 1 AND 15),
  frets      smallint[] NOT NULL CHECK (array_length(frets, 1) = 6),
  barre      jsonb,                                     -- {"from":0,"to":5,"fret":1}
  fingers    jsonb NOT NULL DEFAULT '[]'::jsonb,        -- [{finger:'食指', text:'1–2 弦 3 品', hint:'小横按'}]
  note       text NOT NULL DEFAULT '',
  is_default boolean NOT NULL DEFAULT false,
  sort       integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_voicings_chord ON chord_voicings(chord_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_voicings_default ON chord_voicings(chord_id) WHERE is_default;

-- 曲谱引用了哪些和弦（用于「含 Cadd9 的曲谱」与曲谱级和弦筛选）
CREATE TABLE IF NOT EXISTS song_chords (
  song_id      integer NOT NULL REFERENCES songs(id)  ON DELETE CASCADE,
  chord_id     integer NOT NULL REFERENCES chords(id) ON DELETE CASCADE,
  section_name text NOT NULL DEFAULT '',
  position     integer NOT NULL DEFAULT 0,
  PRIMARY KEY (song_id, chord_id, section_name, position)
);
CREATE INDEX IF NOT EXISTS idx_song_chords_chord ON song_chords(chord_id);

-- ============================================================
-- 4. 个人数据：收藏夹 / 谱夹 / 练习
-- ============================================================
CREATE TABLE IF NOT EXISTS favorite_folders (
  id         serial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,            -- 每人一个默认收藏夹（快捷收藏落点）
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_favfolder_default ON favorite_folders(user_id) WHERE is_default;

-- 同一首歌可被放进同一用户的多个收藏夹（按收藏夹存行，「全部收藏」= 去重聚合）
CREATE TABLE IF NOT EXISTS favorites (
  folder_id  integer NOT NULL REFERENCES favorite_folders(id) ON DELETE CASCADE,
  song_id    integer NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (folder_id, song_id)
);
CREATE INDEX IF NOT EXISTS idx_favorites_song ON favorites(song_id);

-- 我的谱夹（长期存储：官方谱 + 自己导入的谱）
CREATE TABLE IF NOT EXISTS shelves (
  id          serial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  sort_order  integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);
CREATE TABLE IF NOT EXISTS shelf_items (
  shelf_id integer NOT NULL REFERENCES shelves(id) ON DELETE CASCADE,
  song_id  integer NOT NULL REFERENCES songs(id)   ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (shelf_id, song_id)
);
CREATE INDEX IF NOT EXISTS idx_shelf_items_song ON shelf_items(song_id);

-- 练琴打卡（按天聚合；S15 本周柱状图 / 连续天数）
CREATE TABLE IF NOT EXISTS practice_logs (
  id           serial PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  practiced_on date NOT NULL DEFAULT CURRENT_DATE,
  minutes      integer NOT NULL DEFAULT 0 CHECK (minutes BETWEEN 0 AND 600),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, practiced_on)
);

-- ============================================================
-- 5. 求谱墙
-- ============================================================
CREATE TABLE IF NOT EXISTS score_requests (
  id            serial PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,   -- 求谱人
  title         text NOT NULL,
  artist        text NOT NULL DEFAULT '',
  type          text NOT NULL DEFAULT '弹唱谱',
  key_name      text,
  capo          smallint,
  deadline_days smallint NOT NULL DEFAULT 3,
  reward_beans  integer NOT NULL DEFAULT 100 CHECK (reward_beans >= 0),
  note          text NOT NULL DEFAULT '',
  tags          text[] NOT NULL DEFAULT '{}',
  status        text NOT NULL DEFAULT 'wait' CHECK (status IN ('wait','doing','done')),
  accepted_by   uuid REFERENCES users(id) ON DELETE SET NULL,          -- 接谱人
  accepted_at   timestamptz,
  completed_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_requests_status ON score_requests(status, created_at DESC);

-- 谱豆流水（悬赏扣减 / 完成入账，后续可接充值、提现、兑换）
CREATE TABLE IF NOT EXISTS bean_ledger (
  id         serial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta      integer NOT NULL,
  reason     text NOT NULL,
  ref_type   text,
  ref_id     integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bean_ledger_user ON bean_ledger(user_id, created_at DESC);

-- ============================================================
-- 6. 界面配置（CMS 化，新增内容无需改代码）
-- ============================================================
-- 首页大卡 / 任意页面顶部 banner（page_key: home / library / chords ...）
CREATE TABLE IF NOT EXISTS banners (
  id         serial PRIMARY KEY,
  page_key   text NOT NULL DEFAULT 'home',
  title      text NOT NULL,
  subtitle   text NOT NULL DEFAULT '',
  tag        text NOT NULL DEFAULT '',
  cover_key  text NOT NULL DEFAULT 'qt',
  link_type  text NOT NULL DEFAULT 'song' CHECK (link_type IN ('song','chord','request','search','none')),
  link_value text NOT NULL DEFAULT '',
  position   integer NOT NULL DEFAULT 0,
  is_active  boolean NOT NULL DEFAULT true,
  start_at   timestamptz,
  end_at     timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 首页模块：hero（本周热门弹唱）/ song_list（为你推荐）/ chord_quick（和弦速查）/ request_strip（求谱墙引导）
CREATE TABLE IF NOT EXISTS home_sections (
  id           serial PRIMARY KEY,
  title        text NOT NULL,
  subtitle     text NOT NULL DEFAULT '',
  section_type text NOT NULL CHECK (section_type IN ('hero','song_list','chord_quick','request_strip')),
  position     integer NOT NULL DEFAULT 0,
  config       jsonb NOT NULL DEFAULT '{}'::jsonb,      -- 如 {"limit":2,"actionText":"换一批","icon":"music"}
  is_active    boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS home_section_items (
  id         serial PRIMARY KEY,
  section_id integer NOT NULL REFERENCES home_sections(id) ON DELETE CASCADE,
  ref_type   text NOT NULL CHECK (ref_type IN ('song','chord')),
  ref_id     integer NOT NULL,
  sort       integer NOT NULL DEFAULT 0
);

-- 热搜榜词条（S04）
CREATE TABLE IF NOT EXISTS hot_searches (
  id          serial PRIMARY KEY,
  keyword     text NOT NULL,
  target_type text NOT NULL DEFAULT 'all' CHECK (target_type IN ('all','song','chord')),
  badge       text NOT NULL DEFAULT '' CHECK (badge IN ('','热','新','升')),
  heat        integer NOT NULL DEFAULT 0,               -- 热度，展示为 12.4 万
  position    integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true
);

-- 全局配置（键值）：搜索发现词、导入说明、协议文案、预览默认设置等
CREATE TABLE IF NOT EXISTS app_config (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
