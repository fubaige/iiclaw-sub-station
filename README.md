# iiclaw-sub-station · 分站独立版

[![Node](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)](./Dockerfile)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

一个**独立、精简、可自行部署的分站（中转站）服务**：自带用户注册登录、余额与充值、API Key、本地日志与流水、加价计费、精简管理后台，并把 `/v1/*` 请求通过站密钥转发到主站。

下载后可直接部署到云服务器 / 云空间（Docker、Railway、Render、Zeabur、宝塔、1Panel、PM2 等），对外提供 OpenAI 兼容的中转站服务。

- 仓库地址：<https://github.com/fubaige/iiclaw-sub-station>
- 问题反馈：<https://github.com/fubaige/iiclaw-sub-station/issues>
- 分站演示：<https://sub.iiclaw.cn>

<img width="900" height="430" alt="Snipaste_12-20_13-02-33" src="https://github.com/user-attachments/assets/b300019a-dac9-462d-9d0d-aba9651b1bdd" />

<img width="900" height="430" alt="Snipaste_12-20_13-02-11" src="https://github.com/user-attachments/assets/59ead8df-c23a-46fd-8a64-6d6be17398be" />

<img width="900" height="430" alt="Snipaste_12-20_13-04-01" src="https://github.com/user-attachments/assets/40612574-6ae7-4322-804b-ba3cca647ffe" />

> 本项目只包含分站功能，不包含任何上游渠道适配器、主站管理、主站数据库或上游 Key。

---

## 功能特性

- **用户前台**：注册 / 登录 / 邮箱验证码 / 余额 / 充值 / API Key 管理 / 消费日志 / 余额预警
- **OpenAI 兼容接口**：`GET /v1/models`、`POST /v1/chat/completions` 等全部 `/v1/*` 请求由分站鉴权后转发主站
- **中转与结算**：使用主站签发的分站密钥转发请求，本地记账、按主站成本 + 分站加价扣费
- **精简后台**：用户管理、余额调整、日志、流水、模型加价、站点配置、主站对接、同步管理
- **自动同步**：定时同步主站模型目录、用量结算、接口文档、在线体验
- **可配置上游**：主站地址由部署方在 `.env` 或后台单独配置，不在源码/仓库中写死；支持后台一键自助申请分站密钥
- **开箱部署**：内置 `Dockerfile`、`docker-compose.yml`、PM2 配置和一键安装脚本

**分站源码中不包含：**

- 任何上游渠道适配器源码
- 主站 `admin.js`、主站数据库结构、迁移脚本
- 上游 Base URL / API Key 配置项与渠道菜单
- 创建分站、管理分站、批发价等主站能力

---

## 目录结构

```
.
├── server.js              # 服务入口
├── db.js                  # 本地 SQLite（用户 / Key / 日志 / 流水 / 配置 / 加价）
├── auth-routes.js         # 用户注册登录、Key、充值、预警
├── admin.js               # 精简后台 API
├── proxy.js               # /v1 转发
├── sync.js                # 用量 / 模型 / 文档同步
├── master-client.js       # 主站对接与自助申请密钥
├── models.js              # 模型列表与价格展示
├── mailer.js              # SMTP 邮件
├── wechatpay.js           # 微信支付（可选）
├── playground-routes.js   # 在线体验
├── lib/                   # env / key-crypto / user-session
├── public/                # 用户前台 + 精简后台 + 文档
├── scripts/               # 依赖安装 / 打包脚本
├── data/                  # 运行时数据（SQLite、密钥文件，不提交）
├── Dockerfile
├── docker-compose.yml
└── .env.example
```

---

## 快速部署

### 方式一：Docker Compose（推荐）

```bash
git clone https://github.com/fubaige/iiclaw-sub-station.git
cd iiclaw-sub-station
cp .env.example .env
# 编辑 .env：至少修改 BASE_URL、ADMIN_PASSWORD、MASTER_BASE_URL
docker compose up -d --build
```

启动后访问：

- 用户前台：`http://服务器IP:3552/`
- 管理后台：`http://服务器IP:3552/admin/`

数据持久化在 `./data` 目录。

### 方式二：Docker 命令

```bash
cp .env.example .env
# 编辑 .env
docker build -t iiclaw-sub-station .
docker run -d --name sub-station --restart unless-stopped \
  -p 3552:3552 \
  --env-file .env \
  -v "$(pwd)/data:/app/data" \
  iiclaw-sub-station
```

### 方式三：云空间 / PaaS 平台（Railway、Render、Zeabur、Koyeb、Fly.io 等）

1. Fork 或导入本仓库，平台会自动识别根目录的 `Dockerfile`。
2. 配置环境变量（在平台控制台填写）：
   - `BASE_URL`：平台分配给你的公网域名，如 `https://your-app.up.railway.app`
   - `ADMIN_USERNAME` / `ADMIN_PASSWORD`：后台管理员账号密码（务必设置强密码）
   - `MASTER_BASE_URL`：你的上游接入地址（由服务提供方提供，例如 `https://api.example.com`）
   - 其余可按需填写，见下方环境变量表
3. 挂载持久化卷（Volume），挂载路径填 **`/app/data`**（SQLite 数据库和密钥都在这里）。
4. 部署完成后打开 `https://你的域名/admin/` 登录后台。
5. 云平台通常会自动注入 `PORT`，服务已兼容 `PORT` 与 `NODE_PORT`，无需额外改端口。

### 方式四：Node.js 直接运行 / PM2（宝塔、1Panel、VPS）

```bash
# 需要 Node.js 18+（推荐 Node 22）
git clone https://github.com/fubaige/iiclaw-sub-station.git
cd iiclaw-sub-station
sh scripts/install-deps.sh
cp .env.example .env
# 编辑 .env
pm2 start ecosystem.config.js
pm2 save
```

或者不用 PM2：

```bash
npm install --omit=dev --no-audit --no-fund
node server.js
```

> `sqlite3` 是原生模块。若服务器无法下载预编译二进制且源码编译失败，可安装
> `build-essential python3` 后执行 `npm rebuild sqlite3 --build-from-source`，或通过
> `SQLITE3_BINDING=/path/to/node_sqlite3.node sh scripts/install-deps.sh` 指定原生绑定。

---

## 首次初始化

1. **设置管理员密码**：在 `.env` 中填写 `ADMIN_USERNAME` 与 `ADMIN_PASSWORD`。  
   若不填写 `ADMIN_PASSWORD`，首次启动会生成随机密码并写入 `data/admin_password.txt`（权限 0600）。
2. **登录后台**：打开 `https://你的域名/admin/`。
3. **获取主站密钥**（二选一）：
   - **后台自助申请（推荐）**：进入后台「创建 API 密钥」页，点击「创建新密钥」，系统会向已配置的 `MASTER_BASE_URL` 自助申请一个分站密钥并自动保存、同步模型。
   - **手动填写**：在主站后台创建分站，把 `MASTER_BASE_URL`、`STATION_ID`、`STATION_KEY` 写入 `.env`，或在后台「系统配置 → 主站对接」中填写。
4. **配置站点**：在后台修改站点名称、品牌名、充值联系方式、SMTP 邮件、微信支付（可选）等。
5. **开启注册**：用户注册默认需要邮箱验证码，请在后台配置 SMTP；如果是私有部署不想配邮件，可在 `.env` 设置 `ALLOW_REGISTER_WITHOUT_CODE=true`。

首次启动会在 `data/` 生成：

- `gateway.db`（SQLite 数据库）
- `.api_key_secret`、`.user_session_secret`（权限 0600，需随数据库一起备份）
- 未设置 `ADMIN_PASSWORD` 时的 `admin_password.txt`（权限 0600）

---

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `NODE_PORT` / `PORT` | `3552` | 服务监听端口，云平台自动注入 `PORT` 时可直接使用 |
| `BASE_URL` | — | 站点对外访问地址，如 `https://sub.example.com` |
| `DB_FILE` | `./data/gateway.db` | SQLite 数据库文件路径 |
| `MASTER_BASE_URL` | 空（需自行配置） | 主站/上游地址（后台保存的值优先，仓库不写死真实域名） |
| `STATION_ID` | — | 主站分配的分站 ID（可留空，后台申请后自动写入） |
| `STATION_KEY` | — | 主站签发的分站密钥（可留空，后台申请后自动写入） |
| `ADMIN_USERNAME` | `admin` | 首次启动创建的管理员账号 |
| `ADMIN_PASSWORD` | 随机生成 | 首次启动创建的管理员密码 |
| `API_KEY_ENC_SECRET` | 自动生成 | 用户 API Key 加密密钥（留空则写入 `data/.api_key_secret`） |
| `USER_SESSION_SECRET` | 自动生成 | 用户会话签名密钥（留空则写入 `data/.user_session_secret`） |
| `USER_SESSION_TTL_MS` | `604800000` | 用户会话有效期（毫秒） |
| `STATION_SYNC_INTERVAL_MS` | `5000` | 用量同步间隔（毫秒） |
| `API_RATE_LIMIT` | `120` | `/v1/*` 每分钟请求上限 |
| `JSON_BODY_LIMIT` | `20mb` | 本地 API JSON 请求体大小上限 |
| `ALLOW_REGISTER_WITHOUT_CODE` | `false` | 无 SMTP 时是否允许免验证码注册（仅私有部署使用） |

---

## 反向代理（Nginx 示例）

分站会转发流式响应（SSE），反代时请关闭缓冲并放大超时与上传大小：

```nginx
server {
    listen 443 ssl http2;
    server_name sub.example.com;

    # ssl_certificate / ssl_certificate_key ...

    client_max_body_size 50m;

    location / {
        proxy_pass http://127.0.0.1:3552;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }
}
```

---

## 计费模型

- 基础价、计费方式、预扣成本由主站 catalog 同步，分站在「模型计费」页**只读**。
- 分站唯一可编辑的是「加价」`fixedCost`，按计费单位叠加：
  - `per_token`：加价 × 输出 tokens / 1,000,000
  - `per_second`：加价 × 实际秒数
  - `per_minute`：加价 × 向上取整分钟
  - `per_hour`：加价 × 小时
  - 其他（按次 / 按张 / 按千页 / 按万字）：每次加价
- 用户实扣 = 主站批发成本 + 分站加价。
- **预扣校验（与主站一致）**：提交请求前按 `lib/station-prepaid-calc.js` 计算余额门槛，不足直接返回 403 `INSUFFICIENT_BALANCE`，不转发主站：
  - 文本对话 token 模型（无按分辨率/分档/生图定价）与画质增强 `eh-*`：沿用主站同步的固定预扣成本 `prepaidCost`；
  - `sd-*` / `rd-*` 按 token 计费的视频模型：「火山引擎价格 / 字节跳动AI价格」各分辨率预扣金额（元/秒，已含主站加价）+ 分站加价换算（元/秒）× 预扣估算秒数；
    - **全能参考生视频上传参考视频时**：预扣估算秒数 = 参考视频总秒数 + 生成视频秒数（主站按请求 `referenceVideos[].duration` 求和）；无参考视频时 = 生成视频秒数；
    - 主站实扣：计费 tokens 直接采用上游任务响应 `usage.completion_tokens`（平台不另行计算），单价取对应分辨率「含视频参考单价」（无参考视频取普通单价）；加价按分辨率（元/秒）× **生成视频时长**（参考视频时长不计入加价）；仅当上游未返回 usage 时才按「(参考视频总秒数 + 生成视频秒数) × 对应分辨率每秒 tokens」兜底估算；任务失败自动退费（退费流水类型 `refund`「任务失败退费」）；
  - `happywan*` / `pixverse-video-v7-y`（默认 480p）：无参考视频 = (所选分辨率输出单价 + 分站加价) × 输出秒数；有参考视频 = (含视频参考每秒价 + 分站加价) × 参考视频实测秒数（分站按请求内 `duration` 求和，未带时以输出秒数兜底；不再叠加输出秒数 × 输出单价）；
  - `wan3.0-video*`：只按 输出秒数 × 分辨率每秒价，参考视频不额外计费；
  - Seedream / 即梦 5.0 Pro：所选分辨率每张最终价（基础价 + 分站加价）× 张数（+ 计费输入图）；
  - 可灵-Omni：所选时长/模式档位总价（+ 分站加价）；
  - 按秒 / 按分钟 / 按小时 / 按次模型：`(基础价 + 分站加价) × 本次计费数量`；
  - 用户级加价豁免（`pricingExempt=1`）跳过预扣与加价。

## 同步机制

- **用量**：默认每 5 秒拉取主站 `/station/v1/usage`，结算本地占位日志并扣减本地余额。
- **模型目录**：每 5 分钟拉取 `/station/v1/catalog`，新增模型自动出现，已有模型保留本地加价。
- **文档**：每 6 小时拉取主站 `public/docs`，文档中的 `{{BASE_HOST}}` 在浏览器运行时替换为当前域名。

后台「概览」页提供手动同步按钮（同步模型、同步文档、同步用量）。

## 常用接口

用户端（需会话 Token）：

- `POST /api/register`、`POST /api/login`
- `GET /api/user/info`
- `GET /api/user/dashboard-stats?range=month`
- `GET /api/user/logs`
- `GET /api/user/billing-paginated`
- `POST /api/user/keys`、`DELETE /api/user/keys`
- `GET/POST/DELETE /api/balance-alert`

OpenAI 兼容：

- `GET /v1/models`
- `POST /v1/chat/completions` 等全部 `/v1/*` 由分站鉴权后转发主站

后台（请求头 `x-admin-token`）：

- `POST /admin/login`
- `GET /admin/overview`
- `GET /admin/users`、`POST /admin/users/:id/adjust-balance`
- `GET /admin/logs`、`GET /admin/billing`
- `GET/POST /admin/model-pricing`
- `GET/POST /admin/configs`
- `POST /admin/master/apply-key`
- `POST /admin/station/sync-catalog|sync-docs|sync-usage`

健康检查：`GET /api/health`

---

## 从旧分站迁移

新库结构与旧分站 SQLite 兼容（表名、字段一致）。可直接复制旧库：

```bash
pm2 stop sub-station
cp /path/to/old/data/gateway.db ./data/gateway.db
cp /path/to/old/data/.api_key_secret ./data/.api_key_secret
cp /path/to/old/data/.user_session_secret ./data/.user_session_secret
pm2 start sub-station
```

如果旧库的 `users.password` 是 bcrypt 哈希可直接使用；明文密码会在首次登录成功后自动重哈希。

---

## 安全与备份

- `.env`、`data/`、SQLite 文件请设置 `600/700` 权限，切勿提交到 Git。
- `data/.api_key_secret` 丢失会导致已保存的用户 API Key 无法解密，请与数据库一起备份。
- 站密钥泄露时，立即在主站删除/轮换该分站，并在分站后台清除或轮换密钥。
- 生产环境请使用 HTTPS，并设置强随机 `ADMIN_PASSWORD`。
- 请遵守所在地区法律法规以及上游服务条款，不得用于违法违规用途。

## 交流微信号：
<img width="300" height="379" alt="微信图片_20261220125911_743_164" src="https://github.com/user-attachments/assets/b6fbd70f-d9cd-40a0-aa9a-4272128a6e35" />


## 许可证

[MIT](./LICENSE) © 2026 fubaige
