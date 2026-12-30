# 栖声 QISHENG

> 把世界，调成你喜欢的音量。

一个可直接部署的原创音声 / 声景作品收藏与播放网站。公开端支持发现、搜索、图鉴、作品详情、多音轨目录与沉浸式播放器；注册用户可收藏、续听与保存进度；**只有管理员可以创建、上传、编辑与发布作品**。

> 当前线上地址：<https://qisheng-audio-library.onrender.com>（Render + Filebase `qisheng-media` + Turso `qisheng`，2026-12-30 已部署并完成真实上传 / 播放 / 清理验收）

![首页预览](docs/screenshots/home.jpg)

<p align="center"><sub>首页：原创视觉、编辑精选、新近上架与心情标签</sub></p>

| 作品详情与播放器 | 管理员工作台 |
| --- | --- |
| ![作品详情与播放器](docs/screenshots/detail.jpg) | ![管理员工作台](docs/screenshots/admin.jpg) |

---

## 1. 先说结论：Render + Filebase 能不能做注册登录？

**只用这两样，不能可靠地做。** 原因不是前端写不出来，而是没有地方持久化：

| 平台 | 它实际负责什么 | 免费层的关键限制 |
| --- | --- | --- |
| **Render Web Service** | 运行 Next.js 网站 | 免费实例休眠后本地磁盘会清空；重新部署也会丢本地文件。实例空闲约 15 分钟会休眠，首次访问需要约 1 分钟唤醒。 |
| **Filebase** | S3 兼容的对象存储（存封面、音频） | 免费层 5 GB 存储、10 GB 流量 / 计费周期、1 个 Bucket；超额后读写被拦截，不会自动扣费，也没有账户、会话或数据库事务能力。 |
| **Turso（libSQL）** | 保存用户、会话、作品元数据、收藏、收听进度、配额和设置 | 免费层无需信用卡；以 [Turso 定价页](https://turso.tech/pricing) 当前显示为准。 |

所以这个项目采用：

```text
浏览器 ──页面/API──▶ Render (Next.js)
   │                     │
   │                     ├──▶ Turso libSQL：账号、作品目录、收藏、进度、额度
   │                     │
   └──管理员直传素材──▶ Filebase ◀──限时签名 URL── 浏览器播放音频
```

- **上传**：管理员拿到短时预签名 URL，浏览器把封面 / 音频直接上传到 Filebase，不经过 Render 转发。
- **播放**：通过校验后，服务器签发 Filebase 的限时 GET URL，由浏览器直连读取音频。Render 免费实例不承担音频带宽。
- **账号**：自建邮箱 + 密码注册登录（`scrypt` 哈希、HttpOnly 会话 Cookie、服务端会话校验），不是 Firebase Auth，也不依赖第三方登录。
- **权限**：管理员由服务端角色决定，所有 `/admin` 页面和 `/api/admin/*` 接口都逐个重新校验；普通用户访问后台会被带到 403 页面，调用后台 API 会收到 403。

> 如果你暂时不想接 Turso，也可以只用本地 `data/qisheng.db` 预览，但 **Render 免费实例一旦休眠或重新部署，本地 SQLite 数据就会丢失**。这只适合临时验收，不适合正式使用。部署前请在 Render 配置 Turso。

---

## 2. 参考站观察与原创边界

我通过电脑操作查看了你打开的 `asmr.one`（Kikoeru 前端）首页、作品列表、作品详情与播放流程，参考的是它的**信息架构和交互逻辑**：

- 固定左侧栏 + 顶部搜索的全站框架；
- 首页“热门作品”推荐区 + 高密度作品卡片；
- 卡片同时展示封面、编号、标签、创作者 / 参演者、时长、热度与收藏；
- 详情页“封面 + 作品信息 + 标签 + 操作区”；
- 类似文件浏览器的音轨目录（面包屑路径、逐行标题、时长、播放按钮）；
- 底部常驻播放器，切页不断播；
- 收藏、最近收听、播放进度与播放列表等听众侧功能。

**没有复制**参考站的商标、文案、图片、音频、成人内容或前端代码。本站的品牌“栖声 QISHENG”、配色、排版、卡片样式、图标组合、界面 SVG、8 部演示作品文案及 16 首合成试听样带均为本项目原创生成。参考站中常见的多语言、厂牌 / 声优索引与分级内容，本站以“语言、创作者、参演 / 拟音、标签、18+ 年龄确认”做了自己的实现。

---

## 3. 已实现功能

### 公开端

- 首页：主视觉 + 搜索、编辑精选、新近上架、标签墙、收听排行；
- 作品库：关键词搜索、标签 / 创作者 / 参演者筛选、最新 / 最热 / 收藏 / 时长排序、分页；
- 作品详情：封面、编号、创作者、参演者、标签、简介、统计、声音档案；
- 音轨目录：文件浏览器风格、逐轨时长、已听进度、当前音轨高亮；
- 播放器：播放全部、单曲 / 列表循环、随机、上一首 / 下一首、倍速（0.75x–2x）、音量、静音、睡眠定时（15 / 30 / 60 分钟）、播放队列、切页不断播、媒体键 / Media Session；
- 声音图鉴：按标签、创作者 / 社团、参演 / 拟音浏览；
- 可选 18+ 分级：勾选后会先显示年龄确认；未确认时列表隐藏、详情不加载简介和音轨。

### 听众账号

- 邮箱 + 密码注册、登录、退出；
- 修改昵称、修改密码（会注销其他设备会话）；
- 收藏 / 取消收藏；
- 每 15 秒以及暂停、切歌、离开页面时同步收听进度；
- 最近收听列表，一键从断点续听；
- 个人中心显示今日额度、站点本月流量预留、收藏与记录数量。

> 没有做邮箱验证码和“忘记密码”自助邮件，因为 Render 免费实例禁止 SMTP 端口且那需要额外邮件服务。找回密码可由管理员用下面的 `admin:create` 脚本重置。

### 管理员后台

- 概览：作品 / 用户 / 音轨数量、外部素材占用、本月流量预留、今日会话、最近编辑、收听排行、运行环境提醒；
- 作品管理：新建草稿、封面与多音轨上传（带进度、失败重试）、标题编辑、排序、删除音轨；
- 发布检查：封面、至少 1 首音轨、全部上传完成；草稿不公开，发布后可见；
- 支持撤回为草稿；删除作品会同步清理 Filebase 上的封面与音轨对象；
- 用户管理：搜索、提升 / 降级管理员、暂停 / 恢复账号（暂停会立即注销其所有会话）；
- 额度与设置：每人每日分钟数、同时播放会话数、站点月度流量预算、公开注册开关；
- 所有管理类操作都有独立频率限制；不能在用户管理里修改自己，至少保留一名可用管理员；
- 发布后可在详情页直接点“编辑作品”返回后台。

### 防异常流量

- 账号级每日收听时长，按音轨完整时长在开始前预留；
- 账号级同时播放会话上限（默认 2），切歌自动释放旧会话；
- 站点级月度流量预算（默认 7.5 GB），按音频文件大小在签发播放链接前预留；
- 同一账号反复播放同一首且旧会话未过期时不重复扣额度；
- 登录、注册、收藏、进度、播放、上传、后台设置等逐接口限流；
- 全站按 IP 的页面 / API 限流（600 次/分钟、15000 次/小时；Next.js 自动预取请求不重复计数）；
- 目录素材总量预算（默认 4.5 GB，给 Filebase 的 5 GB 留余量）；
- 音频默认单文件上限 100 MB，封面 5 MB，单部作品 60 首音轨上限；
- 所有上传只接受图片（JPG / PNG / WEBP）或音频（MP3 / WAV / M4A / OGG / WEBM / FLAC），存储键在服务端生成，拒绝路径穿越。

---

## 4. 本地运行

环境要求：**Node.js 20.9 或更高**（推荐 22 LTS / 24）、npm。无需 Docker、无需外部数据库即可预览。

```powershell
cd E:\asmr
npm ci
npm run dev
```

打开 <http://localhost:3000>。当前工作区已经有本地验收用的 `.env.local`（已被 Git 忽略）：

```text
管理员邮箱：admin@qisheng.test
管理员密码：QishengAdmin2026!
```

> 这只是**本地测试账号**，请勿用于线上。正式部署时使用你自己的强密码与真实邮箱。

`.env.local` 默认使用本地 SQLite（`data/qisheng.db`）与本地文件存储（`storage/`），并预置 8 部原创演示作品。你可以直接进后台“作品”删除演示作品，或把新作品创建出来。

常用脚本：

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 本地开发服务器 |
| `npm run build` | 生产构建 |
| `npm run start` | 启动生产服务器（绑定 `0.0.0.0:$PORT`，默认 3000） |
| `npm run typecheck` | TypeScript 检查 |
| `npm test` | 核心单测 / 集成测试（密码、校验、签名、权限规则、收藏、发布、配额等） |
| `npm run test:e2e` | Playwright 浏览器验收（需要先启动本机 3000 端口） |
| `npm run generate:demo` | 重新生成 8 张 SVG 封面、16 首 MP3 与 `lib/demo-manifest.json` |
| `npm run admin:create -- email password "昵称"` | 本地创建管理员，或把已有账号提升为管理员并重置密码 |

---

## 5. 手把手部署：Render + Filebase + Turso

下面以 **Render Blueprint** 为主路径，同时在表格里给出手动创建 Web Service 的等价选项。整个流程只需要浏览器 + Git；涉及命令的地方会标明是在 Windows PowerShell 还是 AWS CLI。

### 5.0 准备

1. 一个 GitHub 账号，把本项目推到一个仓库（见 5.1）；
2. 一个 Render 账号：<https://dashboard.render.com/register>；
3. 一个 Filebase 账号：<https://console.filebase.com>；
4. 一个 Turso 账号：<https://turso.tech/app>。

> 免费层的额度和界面会调整。下文涉及额度的数字来自各平台文档，操作时请以控制台当前显示为准。

### 5.1 把项目推到 GitHub

如果本地还没有远程仓库：

```powershell
cd E:\asmr
git init
git add .
git commit -m "Initial deployable version of Qisheng"
git branch -M main
git remote add origin https://github.com/YOUR_NAME/qisheng.git
git push -u origin main
```

把 `YOUR_NAME` 换成你的 GitHub 用户名，并先在 GitHub 建好空仓库。`.env.local`、数据库和本地上传目录都在 `.gitignore` 里，**不会被推上去**。

### 5.2 Filebase：创建私有 Bucket、密钥与 CORS

1. 登录 <https://console.filebase.com>，进入 **Buckets → Create Bucket**。
2. 填一个名字，例如 `qisheng-media-你的名字`。**保持 Private（私有）**，不要开 Public。选择 S3 兼容存储桶；不要选 IPFS 桶。免费层只能有 1 个 Bucket。
3. 进入 **Access Keys**（或 API Keys）创建一个 Access Key，复制 **Access Key ID** 和 **Secret Access Key**。Secret 通常只显示一次，先存到密码管理器。
4. 配置 CORS。因为上传是浏览器直传，Filebase 必须允许来自你站点的跨域 `PUT`。当前线上 Bucket `qisheng-media` 已配置为下面这条规则（[filebase-cors.json](filebase-cors.json) 也已写入真实域名）：
   ```json
   [
     {
       "AllowedOrigins": [
         "https://qisheng-audio-library.onrender.com",
         "http://localhost:3000"
       ],
       "AllowedMethods": ["PUT", "GET", "HEAD"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3000
     }
   ]
   ```
5. 应用 CORS：
   - **方式 A（本次实际使用，Windows 无需装任何工具）**：打开 Filebase 控制台 → **Buckets** → 点你的 Bucket（如 `qisheng-media`）→ 顶部 **CORS** 标签 → **Configuration** 下拉选 **Custom** → 在 **Rules** 框粘贴上面的**数组**（不要带 `"CORSRules"` 外壳）→ 点 **Save changes**。看到 `CORS saved` 即成功。如果以后换自定义域名，把新域名追加到 `AllowedOrigins`。
   - **方式 B（命令行 / 自动化）**：安装 [AWS CLI v2](https://aws.amazon.com/cli/)，在 PowerShell 执行 `aws configure`，依次填 `Access Key ID`、`Secret Access Key`、region `auto`、output `json`；然后在本项目根目录执行（此方式读取的 [filebase-cors.json](filebase-cors.json) 带 `"CORSRules"` 外壳，不要和方式 A 的数组混用）：
     ```powershell
     aws --endpoint https://s3.filebase.io s3api put-bucket-cors `
       --bucket YOUR_BUCKET `
       --cors-configuration file://filebase-cors.json
     ```
     检查：
      ```powershell
      aws --endpoint https://s3.filebase.io s3api get-bucket-cors --bucket YOUR_BUCKET
      ```
6. 记下 3 个值，稍后填到 Render：
   - `FILEBASE_BUCKET`：Bucket 名称
   - `FILEBASE_KEY`：Access Key ID
   - `FILEBASE_SECRET`：Secret Access Key

**免费层额度（官方文档，2026 年查询）**：5 GB 存储、10 GB 带宽 / 计费周期、100K Class A 操作、1M Class B 操作、1 个 Bucket。超额不自动扣费，而是拒绝写入或下载；如果还要放别的项目，请保持 Bucket 专属。**Filebase 的计费周期从注册日开始，而本站的月度流量预算按自然月重置，两者边界不会完全重合**，所以请保留余量并偶尔查看 Filebase 控制台。

### 5.3 Turso：创建 libSQL 数据库并拿连接串

推荐用浏览器控制台（Windows 不需要装 WSL）：

1. 登录 <https://turso.tech/app>，新建数据库，名字例如 `qisheng`。
2. 引擎选择 **libSQL**（默认引擎；**不要选 Turso Database beta / `turso://`**）。如果界面有位置 / Group 选项，选择离 Render 区域近的地方，例如 Render 用 Singapore 时可选新加坡 / 东京。
3. 在数据库的连接信息或 “Connect” 面板里复制 **Database URL**，它必须是 `libsql://...` 开头。
4. 在同一面板创建 / 复制一个 **Database Token**（只给这一个数据库用的 auth token，不要用账号级 API token 代替）。

如果控制台界面找不到对应按钮，或者你是 macOS / Linux / WSL，也可以用 Turso Cloud CLI：

```bash
curl -sSfL https://get.tur.so/install.sh | bash
turso auth login
turso db create qisheng
turso db show qisheng --url
turso db tokens create qisheng
```

> 注意：`turso db create qisheng` **不要加 `--tursodb`**，这样创建的是 libSQL，`turso db show --url` 会给你 `libsql://` 地址。本项目使用 `@libsql/client`，只接受 `libsql://`（或 `file:` 本地）；如果填成 `turso://`，应用会明确报错提示你改用 libSQL。

记下：

- `TURSO_DATABASE_URL`：`libsql://...`
- `TURSO_AUTH_TOKEN`：数据库 Token

数据库表结构、演示数据与管理员账号会在网站首次启动时自动初始化，不需要手动执行 SQL。

### 5.4 Render：一键 Blueprint 或手动创建 Web Service

#### 方式 A：Blueprint（推荐，仓库里已有 [render.yaml](render.yaml)）

1. Render Dashboard → **New → Blueprint**。
2. 连接 GitHub，选择刚才的仓库。Render 会读取根目录的 `render.yaml`。
3. 填下面表格里标为 `sync: false` 的环境变量（Blueprint 会逐个弹出输入框），点 **Apply / Deploy**。
4. 等待构建完成。构建命令是 `npm ci && npm run build`，启动命令是 `npm run start`，健康检查是 `/api/health`。
5. 部署完成后，打开 Render 页面上的服务地址（形如 `https://qisheng-audio-library-xxxx.onrender.com`）。把它填回 `APP_URL` 环境变量并保存（Render 会自动重新部署）。

#### 方式 B：手动 Web Service

Render Dashboard → **New → Web Service** → 连接 GitHub 仓库，按下面填：

| 字段 | 值 |
| --- | --- |
| Name | 任意，例如 `qisheng-audio-library` |
| Region | 离你的 Turso / 用户近的区域，例如 Singapore |
| Branch | `main` |
| Root Directory | 留空 |
| Runtime / Language | Node |
| Build Command | `npm ci && npm run build` |
| Start Command | `npm run start` |
| Instance Type | **Free** |
| Health Check Path | `/api/health` |

然后在 **Environment** 里添加下面的变量。

#### Render 环境变量清单

| 变量 | 是否必需 | 填什么 / 说明 |
| --- | --- | --- |
| `NODE_VERSION` | 推荐 | `22.16.0`（`render.yaml` 已写入；本项目要求 ≥ 20.9） |
| `APP_URL` | 必需 | 最终站点地址，例如 `https://qisheng-demo.onrender.com`，**不要带结尾斜杠**。首次部署前可以先填一个占位，拿到地址后再改 |
| `STORAGE_DRIVER` | 必需 | `s3`（Blueprint 已设；本地开发是 `local`） |
| `FILEBASE_BUCKET` | 必需 | 5.2 的 Bucket 名称 |
| `FILEBASE_KEY` | 必需 | Access Key ID |
| `FILEBASE_SECRET` | 必需 | Secret Access Key |
| `FILEBASE_ENDPOINT` | 可选 | 默认就是 `https://s3.filebase.io`，无需填 |
| `FILEBASE_REGION` | 可选 | 默认就是 `auto`，无需填 |
| `TURSO_DATABASE_URL` | 必需 | `libsql://...` |
| `TURSO_AUTH_TOKEN` | 必需 | Turso Database Token |
| `BOOTSTRAP_ADMIN_EMAIL` | 首次需要 | 你的管理员邮箱 |
| `BOOTSTRAP_ADMIN_PASSWORD` | 首次需要 | **至少 10 位的强密码**；只在数据库里还没有管理员时用于创建首个管理员 |
| `BOOTSTRAP_ADMIN_NAME` | 可选 | 后台与侧栏显示的名字，例如“栖声站长” |
| `SEED_DEMO` | 可选 | `true` = 首次启动写入 8 部演示作品；想从空站开始就先设为 `false`（只影响首次初始化） |
| `ALLOW_REGISTRATION` | 可选 | 默认 `true`；后续可在后台“额度与访问策略”里切换 |
| `COOKIE_SECURE` | 可选 | Render 是 https，保持 `true`（或设 `true`） |
| `DEFAULT_DAILY_MINUTES` | 可选 | 默认 `90` 分钟 / 人 / 天 |
| `DEFAULT_MAX_CONCURRENT_STREAMS` | 可选 | 默认 `2` |
| `DEFAULT_MONTHLY_TRAFFIC_GB` | 可选 | 默认 `7.5` GB（给 Filebase 10 GB 免费流量留余量） |
| `MAX_STORAGE_GB` | 可选 | 默认 `4.5` GB（给 5 GB 免费存储留余量） |
| `MAX_AUDIO_MB` | 可选 | 默认 `100` MB / 文件。更大文件建议先改成分片上传方案 |

> **不要**把 `.env.local` 提交到 GitHub。Render 上只认 Dashboard 里的环境变量。若忘记配置 Turso 或 Filebase，站点仍能启动，但后台顶部会出现显眼的“临时本地存储 / 数据可能丢失”警告。

### 5.5 首次上线：管理员与 CORS 收尾

1. 打开 `https://你的服务地址/api/health`，期望看到：
   ```json
   {"ok":true,"database":"turso-libsql","storage":"s3","s3Configured":true,"warnings":[]}
   ```
2. 用 `BOOTSTRAP_ADMIN_EMAIL` 和 `BOOTSTRAP_ADMIN_PASSWORD` 登录，确认能进入 `/admin`。
3. **回到 Render → Environment，删除 `BOOTSTRAP_ADMIN_PASSWORD`**（邮箱和昵称可留可删），保存并等待重新部署。密码之后在“个人中心”修改即可，留在环境变量里没有好处。
4. 回到 Filebase 的 CORS 配置，确认 `AllowedOrigins` 里是你**最终的 `APP_URL`**（包括自定义域名，如有），然后重新执行 `put-bucket-cors` / 保存。
5. 在 Render 打开日志，确认首次启动出现 `[qisheng] 已初始化管理员账号：...`，没有持续报错。
6. 在后台“额度与访问策略”里按你的运营方式调整：
   - 建议新手先用：**60–90 分钟 / 人 / 天**、**2 个同时播放会话**、**7–8 GB / 月**、开放注册；
   - 如果只是小圈子试用，可把注册关掉，手动创建账号后再开放；
   - 站点月流量预算对包括管理员在内的所有人生效。

### 5.6 上线验收清单

- [ ] `/api/health` 全部正常，`warnings` 为空；
- [ ] 无痕窗口能浏览首页、作品库、详情页（未登录点播放应跳到登录）；
- [ ] 注册一个普通听众：能播放、暂停、续听、收藏、切歌、倍速、睡眠定时，能修改昵称与密码；
- [ ] 普通听众访问 `/admin` 显示 403 页面；直接请求 `POST /api/admin/works` 返回 403；
- [ ] 管理员在后台新建作品：上传封面和 1 首 MP3 → 保存草稿并上传 → 发布；
- [ ] Filebase 控制台能同时看到 `covers/QS-xxxxxx/...` 和 `audio/QS-xxxxxx/...` 对象；
- [ ] 公开页能播放新作品（跨域播放走的是浏览器直连 Filebase，不经过 Render 音频代理）；
- [ ] 后台撤回为草稿后公开页 404；删除作品后 Filebase 对象也被清理；
- [ ] 在 Filebase 控制台确认没有把 Bucket 设成公开，额度使用正常。

---

## 6. 日常管理

### 6.1 发布一部作品

1. 管理员登录 → 右上角盾牌或侧栏“管理后台” → 作品 → **新建作品**。
2. 填标题、创作者 / 社团、简介、标签、参演 / 拟音、语言、内容分级；需要推荐到首页就打开“编辑推荐”。
3. 选一张 3:2 横版封面（JPG / PNG / WEBP，≤ 5 MB），再选一个或多个音频文件（每个 ≤ 100 MB，可一次多选）。
4. 点击 **保存草稿并上传**。页面会创建草稿、上传素材、登记音轨，完成后自动跳到编辑页。
5. 检查“发布前检查”四项全部打勾，点击 **发布作品**。
6. 需要下架时点 **撤回为草稿**；想彻底删除用右下“危险区域”的 **删除**（同时清理收藏、进度与 Filebase 对象）。

> 建议上传 MP3（96–160 kbps）、M4A 或 OGG，避免超大无损文件。长音频会按完整文件大小预留月度流量，也会按完整时长预留用户当日额度。

### 6.2 管理用户与限制异常账号

后台 → 用户：可按昵称 / 邮箱搜索。  
- **设为管理员 / 降为听众**：立即改变服务端角色；已是管理员的人也要在每次请求时重新查库，因此不会继续保留后台权限。  
- **暂停账号 / 恢复账号**：暂停会立即删除该用户的全部登录会话，并阻止继续登录、播放和同步进度。  
- 不能在这里修改自己的角色或状态；管理员至少保留一名。请用右上角头像 → 个人中心修改自己的昵称与密码。

### 6.3 忘记管理员密码 / 增加管理员

管理员账号保存在 Turso 中。如果无法登录但能拿到 Turso 凭据，可在**你自己的电脑上**指向云端数据库运行脚本重置（不需要 Render Shell）：

```powershell
cd E:\asmr
$env:TURSO_DATABASE_URL = "libsql://你的数据库地址.turso.io"
$env:TURSO_AUTH_TOKEN = "你的 Turso Token"
npm run admin:create -- you@example.com "新的强密码至少10位" "站长"
```

脚本会：

- 该邮箱不存在：创建新的管理员；
- 已存在：设为管理员、启用账号、重置密码，并**注销该用户的全部旧会话**。

本地开发直接执行 `npm run admin:create -- admin@qisheng.test "新的强密码" "站长"` 即可，不用设置环境变量。

---

## 7. 免费额度与安全边界（请读完）

这些是“免费层能上线”必须知道的真实限制，而不是隐藏的坑：

### 7.1 账号与权限

- **密码**：`scrypt`（N=16384, r=8, p=1、每用户随机盐、64 字节输出）；数据库只存哈希。密码长度 10–128，必须同时包含字母与数字。  
- **会话**：32 字节随机 Token，仅以 SHA-256 摘要存库；Cookie 为 `HttpOnly + SameSite=Lax + Secure`，默认 30 天；每个用户最多保留 8 个有效登录会话。  
- **注册**：没有邮箱验证；任何人可以用你的管理员邮箱尝试注册普通账号，所以**首个管理员应在部署后立刻通过 BOOTSTRAP 创建**（首次初始化时若该邮箱不存在会直接建成管理员）。  
- **管理员发布是服务端硬限制**：所有创建作品、签发上传、挂载封面、添加 / 编辑 / 排序 / 删除音轨、删除作品、用户管理、额度修改的 API 都执行 `requireAdmin()`。普通用户即使在浏览器里伪造请求、改前端状态也只会得到 403。  
- **管理后台的下一层保护**：`/admin` 布局与每个后台页面都单独执行管理员检查，避免只依赖前端隐藏或父布局缓存。  
- **没有做的**：邮箱验证码、忘记密码自助邮件、第三方 OAuth。需要这些请再加邮件服务或托管 Auth 服务。

### 7.2 播放、额度与流量

- **必须登录才能播放**；未登录只可浏览作品信息与音轨目录。  
- **按预留额度而非实际字节计费**：开始新音轨前，按 `duration_seconds` 扣减当日秒数，按 `size_bytes` 扣减全站月度流量预算。额度不足会直接拒发签名 URL。  
- **为什么不做真实流量统计**：生产环境音频由浏览器直连 Filebase，Render 不代理音频字节，所以无法在应用内精确统计实际 egress；这种“保守预留”可保证正常使用不会超过预算。  
- **签名 URL 是 Bearer 凭证**：同一账号的有效播放链接有效期至少 1 小时，长音轨为“时长 + 30 分钟”，上限 6 小时。把链接复制给别人，对方在这段时间内也能听；因此请勿公开分享播放链接。应用没有下载按钮，但任何浏览器可播放的音频都无法从技术上阻止录屏或抓包，**这不是 DRM**。  
- **月度预算**按北京时间自然月重置；**Filebase 免费带宽按你的 Filebase 计费周期重置**，两者边界可能错开，请留余量并看 Filebase 控制台。  
- **并发会话**：默认 2。暂停不释放（便于继续播放），切歌 / 退出 / 关闭标签会释放；过期或异常残留会话会阻塞到过期时间（至少 1 小时），此时点击同一首可复用旧会话，或等它过期。  
- **管理员也被额度约束**，只有站点月预算对所有账号统一生效，避免管理员账号被盗后成为无底洞。  
- **演示作品**：8 部演示作品是随应用打包的原创合成 MP3，生产环境由 `/api/playback/stream` 从 Render 本地提供并同样计入预留额度；它们不在 Filebase 上。正式运营时可以在后台删除演示作品，并上传自己的内容。

### 7.3 请求限流（单机内存）

- 全站：同一 IP 每分钟 600 次文档 / API 请求、每小时 15000 次；Next.js 视口自动预取请求不计入，避免正常点链接触发误伤。  
- 登录：每 IP 10 分钟 20 次，同一邮箱 10 分钟 8 次（成功后重置邮箱计数）；注册：每 IP 每小时 5 次、每天 20 次；  
- 播放开始：用户每分钟 40 次、IP 每分钟 120 次；释放 / 进度同步 / 收藏 / 修改资料 / 上传 / 后台操作也各有独立窗口。  
- **限制**：这些计数保存在 Node 进程内存里。Render 免费实例是单实例，所以能工作；重启 / 冷启动后会清零。如果将来升级为多实例横向扩容，需要把限流迁移到共享 Redis / 数据库。账号配额、会话、月度预算和设置都在 Turso 中，**不会**随 Render 休眠丢失。

### 7.4 存储与上传

- Filebase Bucket 必须保持**私有**；密钥只存在 Render 服务端环境变量里，绝不下发给浏览器。管理员浏览器只拿 10 分钟有效的、绑定单个 `key + Content-Type` 的上传签名 URL。  
- 封面 / 音轨键由服务端生成：`covers/<作品ID>/<uuid>.<ext>`、`audio/<作品ID>/<uuid>.<ext>`；登记时会调用 HeadObject 验证对象确实存在，并只接受属于该作品的前缀。  
- 单部作品最多 60 首、单音频默认 ≤ 100 MB（单次 PUT；更大文件请改用 Filebase 官方分片上传示例）。Filebase 建议单次 PUT 不超过约 100 MB，所以默认值设为 100 MB 而不是 1 GB。  
- 外部素材总预算默认 4.5 GB（`MAX_STORAGE_GB`）；如果 Bucket 里还放了非本站文件，实际占用可能更高，应用无法自动感知。  
- 中断或失败的上传可能在 Filebase 留下未被数据库引用的对象（例如 PUT 成功但登记前断网）。定期用 Filebase 控制台检查并删除明显孤立对象；删除正常作品或音轨会自动清理对应对象。内置演示素材不参与删除外部对象。  
- 18+ 年龄确认只是写入一个 180 天的同站 Cookie，用于内容分级提示，**不是实名或年龄验证**。

### 7.5 Render 免费层注意

- 空闲约 15 分钟后休眠，下一次访问需要约 1 分钟唤醒；期间 `/robots.txt` 会被 Render 自动返回 Disallow all。  
- 每月 750 免费实例小时；免费实例不支持持久磁盘、SSH / Shell、横向扩容；本地文件在休眠、重启、重部署后丢失。  
- Render 文档还表明：免费服务**主动向外部发起异常高流量**（包括访问外部数据库与对象存储）可能被暂停。本项目特意让**音频由浏览器直连 Filebase**，Render 只做少量数据库查询、签名和删除，避免免费实例转发音频；封面生成签名 URL 也只是本地计算，不下载图片。  
- 免费实例只有约 0.5 GB 内存 / 很低的 CPU；不要同时在后台一次选几十个大文件并发上传（编辑器是逐首顺序上传），也不要把这里当高并发下载站。  

---

## 8. 常见故障排查

| 现象 | 最可能原因 | 解决 |
| --- | --- | --- |
| 后台上传报“上传连接中断：请检查网络，并确认 Filebase 已允许当前站点域名跨域上传” | Filebase CORS 未配置 / 没换成真实域名 / 少了 `PUT` 或 `Content-Type` | 把最终 `APP_URL`（含自定义域名）加入 `AllowedOrigins`，`AllowedMethods` 包含 `PUT`、`GET`、`HEAD`，`AllowedHeaders: ["*"]`，重新 `put-bucket-cors`；用 `get-bucket-cors` 核对 |
| 上传时返回 403（不是 500）/ SignatureDoesNotMatch | CORS 正确但密钥 / Bucket 名错；或把密钥贴反了；或改了 `Content-Type` | 核对 `FILEBASE_BUCKET / KEY / SECRET`；在 Render 更新后重新部署；Secret 只显示一次，丢了就重新生成一对 Key |
| 后台提示 `STORAGE_UNAVAILABLE` | `STORAGE_DRIVER=s3` 但环境变量缺项，或 Filebase 暂不可用 | 查看 Render Logs 的 `[presign] storage unavailable`；核对三个必填变量与 Bucket |
| `/api/health` 报 `storage:s3` 但 `s3Configured:false` | 环境变量没填全或没保存 | 补全 3 个 Filebase 变量并等待重新部署 |
| 登录后重启就掉登录 / 数据回到演示状态 | 没有配置 Turso，Render 正在用临时本地 SQLite | 配置 `TURSO_DATABASE_URL`（`libsql://...`）和 `TURSO_AUTH_TOKEN`，重新部署后重新创建管理员与作品 |
| 服务启动报错：请填写 `libsql://` 开头的 `TURSO_DATABASE_URL` | 用了新引擎的 `turso://` 连接串 | 重新创建 / 获取默认 libSQL 数据库连接串（不要 `--tursodb`），本项目只支持 `libsql://` |
| 播放开始失败，提示“本月站点流量预算已用完” | 全站预留字节达到后台设置的月预算，或用户太多 | 登录管理员在“额度与访问策略”调整每日分钟 / 月预算；先确认 Filebase 控制台没有真的超 10 GB，否则升级套餐或等下个周期 |
| 播放提示“同时播放的音轨已达上限” | 多个标签页 / 设备未释放会话，或上次异常退出 | 关掉旧标签页；重新点同一首可复用未过期会话；等旧会话到期；管理员可提高并发上限（1–4） |
| 播放提示“今日还可听…不足以播放这首…” | 用户今日额度不够当前音轨全长 | 等北京时间次日 00:00 重置，或管理员调高每日额度 |
| 页面首次打开转圈约 1 分钟 | Render 免费实例从休眠唤醒 | 正常现象；需要常驻可升级 Render 付费实例。切勿为此把数据库或上传文件存到本地磁盘 |
| 忘记了管理员密码 | 没有邮箱找回功能 | 在自己电脑上用 Turso 凭据运行 `npm run admin:create -- 邮箱 "新强密码" "站长"`（见 6.3） |
| 普通用户访问 `/admin` 出现 403 页面 | 预期行为 | 普通听众只能使用公开端、收藏、历史；发布与管理权限仅管理员有 |

---

## 9. 项目结构

```text
app/
  page.tsx                 首页
  works/                   作品库 + 详情
  discover/                声音图鉴
  favorites/ history/      听众收藏与最近收听
  account/                 个人中心
  login/ register/         登录注册
  admin/                   后台概览、作品、编辑器、用户、额度
  api/                     auth / account / favorites / progress / playback / admin
  globals.css              全站样式（响应式、播放器、后台）
components/                播放器、卡片、表单、播放器队列、编辑器等
lib/
  db.ts                    libSQL 客户端、建表、首次演示与管理员初始化
  auth.ts                  会话、密码、注册登录、当前用户
  catalog.ts               公开作品查询、搜索、收藏
  admin.ts                 作品 / 音轨 / 封面管理与后台统计
  playback.ts              播放凭证预留、并发、进度、额度
  storage.ts               本地 / Filebase S3 上传签名与读取
  settings.ts              每日额度、并发、月度预算、注册开关
  validation.ts            输入校验
scripts/
  generate-demo-audio.mjs  原创演示音频与封面生成
  create-admin.ts          管理员创建 / 密码恢复
  start.mjs                生产启动脚本（绑定 0.0.0.0:$PORT）
public/demo/               8 张原创 SVG 封面 + 16 首原创 MP3
tests/                     核心测试、S3 签名测试、Playwright 端到端测试
render.yaml                Render Blueprint
filebase-cors.json         Filebase CORS 模板（记得替换域名）
.env.example               环境变量模板
```

---

## 10. 验证记录与未验证范围

本地已经执行并通过：

- `npx tsc --noEmit`：无类型错误；
- `npm run build`：Next.js 16.5.3 生产构建通过；
- `npm test`：15 项核心单测 / 集成测试通过（含密码哈希、输入校验、收藏、管理员作品发布 / 删除、音轨保护、配额预留 / 复用 / 并发 / 日额度 / 月预算、用户管理保护、Filebase S3 预签名 URL 生成与 Content-Type）；
- `npm run test:e2e`：3 个 Playwright 场景通过：
  1. 游客浏览、未登录播放拦截、未登录后台 API 401；
  2. 普通用户注册、收藏、播放与切歌、播放器倍速 / 队列、进度与历史续听、个人中心、退出，以及访问管理页被挡到 403、调用管理 API 得到 403；
  3. 管理员登录、真实上传 PNG 封面与 MP3 音轨（本地存储驱动）、草稿、发布、公开页访问、撤回、删除，并检查用户列表与设置页；
- 桌面（1440×1000）与手机（390×844）主要页面截图巡检：无横向溢出、无浏览器控制台错误。

**云端实际验收记录**：

- 本文最初交付时尚未连接真实云服务；后续已实际操作你的已登录浏览器完成云端验收：
  - Render 上 Blueprint 构建成功，`/api/health` 返回 `database: turso-libsql`、`storage: s3`、`s3Configured: true`、`warnings: []`；
  - 管理员 `admin@qisheng.site` 由 Turso 首次初始化创建，`BOOTSTRAP_ADMIN_PASSWORD` 已从 Render 环境变量删除并重新部署生效；
  - 在线上后台上传了真实 PNG 封面与 MP3 音轨，Filebase 私有 Bucket 出现 `covers/` 与 `audio/` 共 2 个对象（423 KB）；
  - 发布后公开详情页正常显示，点击播放后进度从 0 前进到 6 秒，确认浏览器成功从 Filebase 签名地址串流；
  - 随后删除了临时测试作品，公开页返回 404，Filebase Bucket 恢复为 0 objects / 0 Bytes。
- 记录的测试账号与上传文件已清理；其他行为（忘记密码、额度调参、后续更换域名）请按本文对应章节操作。

---

## 11. 官方文档与参考链接

- [Filebase 免费额度与计费](https://filebase.com/docs/account/pricing)
- [Filebase：浏览器预签名上传配方](https://filebase.com/docs/recipes/browser-uploads-with-presigned-urls)
- [Filebase：AWS CLI 配置与 CORS](https://filebase.com/docs/tools/cli/aws-cli)
- [Turso Quickstart](https://docs.turso.tech/quickstart)
- [Turso 定价](https://turso.tech/pricing)
- [Render：Deploy for Free](https://render.com/docs/free)
- [Render：Node 版本设置](https://render.com/docs/node-version)

> 最后：演示音频是程序化合成的原创声景样带，仅用于展示；请只上传你拥有著作权或已获得明确授权的声音、封面与文案。
