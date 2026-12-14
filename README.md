# 我们 · 只属于两个人的小世界

[![CI](https://github.com/useryfg/women/actions/workflows/ci.yml/badge.svg)](https://github.com/useryfg/women/actions/workflows/ci.yml)
[![Docker](https://github.com/useryfg/women/actions/workflows/docker.yml/badge.svg)](https://github.com/useryfg/women/actions/workflows/docker.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2f7d4f.svg)](LICENSE)

一个可以自己部署的 **情侣私密记录 + 生活协作** 应用。日记、照片、待办、愿望、账本和纪念日，都放在一个只有两个人能打开的地方。

- 零依赖 Node 服务端（不需要数据库、不需要 npm install）
- 内容在浏览器里加密后再上传，服务器只保存密文
- 手机浏览器可用，可以添加到主屏幕
- 两个人两端实时同步

![首页](screenshots/home.png)

## 功能

| 模块 | 能做什么 |
| --- | --- |
| 我们 · 首页 | 在一起第几天、两个人的今日心情、下一个纪念日、今天的待办、最近记录 |
| 时光 | 图文日记（标题 / 正文 / 心情 / 天气 / 地点 / 最多 9 张照片）、按日期倒序、心情筛选、回应表情、编辑和删除 |
| 相册 | 所有记录里的照片按月归档，点开大图可以左右翻 |
| 计划 · 待办 | 指派给「我 / TA / 一起」、截止日期、逾期提示、完成时间、已完成折叠 |
| 计划 · 愿望 | 想一起做的事，实现后自动盖章归档 |
| 计划 · 账本 | 本月总支出、两个人各花了多少、分类占比、按天流水 |
| 计划 · 纪念日 | 每年重复或只过一次，自动算下一次和倒计时 |
| 我的 | 昵称和头像、空间信息、邀请码（可换新）、应用锁、导出备份、退出 |
| 配对 | 创建空间拿邀请码；对方用邀请码加入；换设备时用邀请码「找回原来的身份」 |

![时光](screenshots/feed.png)
![相册](screenshots/album.png)
![计划](screenshots/plans.png)

手机端：

<img src="screenshots/mobile-home.png" width="280" alt="手机首页" /> <img src="screenshots/mobile-feed.png" width="280" alt="手机时光" /> <img src="screenshots/mobile-plans.png" width="280" alt="手机账本" />

## 快速开始

需要 Node.js >= 20。

```bash
npm start
```

打开终端里打印的地址（默认 <http://127.0.0.1:5180>）。

```
  我们 · 只属于两个人的小世界
  本机访问   http://127.0.0.1:5180
  同一WiFi   http://192.168.x.x:5180
```

第一次打开可以点「先看看示例空间」，会自动生成一对虚拟情侣（小满和阿林）和几周的记录，方便先逛一圈。

### 两个人怎么开始

1. 你在电脑或手机上点「创建我们的空间」，填昵称、选头像、选在一起的日期。
2. 建好后会得到一个 8 位邀请码（形如 `ABCD-EFGH`），发给 TA。
3. TA 打开同一个网址，点「用邀请码加入」，填昵称和邀请码，两个人就住进同一个空间了。
4. 之后任何一方写日记、改心情、勾待办、记一笔账，另一边都会在 1 秒内自动刷新。

> 邀请码同时也是解开内容的钥匙，请只发给对方，并留一份在安全的地方。

### 换手机 / 清了浏览器

在加入页面点「换设备了？找回原来的身份」，输入邀请码，选中自己再进去。原来的头像、昵称和全部内容都在。

### 添加到主屏幕

iPhone：Safari 分享 → 添加到主屏幕。  
Android：Chrome 菜单 → 安装应用 / 添加到主屏幕。

> 手机通过局域网 IP 访问时浏览器会禁用 Web Crypto，所以正式用之前请按下面的方式配 HTTPS。

## 加密设计

目标是：**服务器管理员、数据库备份、云主机快照，都看不到你们写了什么。**

```
邀请码（8 位，用户持有）
  └─ PBKDF2-SHA256 × 600,000 + 随机 salt
       └─ KEK（AES-GCM 256）──── 解开 ────► 空间密钥（32 字节随机）
                                              └─ HKDF-SHA256
                                                   └─ 内容密钥（AES-GCM 256）
                                                        ├─ 日记正文 / 标题 / 地点
                                                        ├─ 待办标题、愿望、备注
                                                        └─ 照片字节（先压缩再加密）
```

- 空间密钥在创建空间时由浏览器随机生成，用邀请码包一层后交给服务器保管（`keyWrap`）。服务器不保存邀请码，只保存它的 SHA-256 用来校验加入。
- 所有文字字段先加密成 `{ iv, ct }` 再提交；照片先压缩成 JPEG，再用 AES-GCM 加密，服务端拿到的是 `iv + ciphertext`。
- 加入方用邀请码解开 `keyWrap` 拿到同一把空间密钥，所以两台设备能互相解密。
- 换邀请码时，客户端用旧空间密钥重新包一层新的 `keyWrap`，内容不需要重新加密。

### 服务器能看到什么

| 数据 | 是否明文 |
| --- | --- |
| 昵称、头像 emoji、空间名 | 是 |
| 记录的日期、心情、天气、照片尺寸 | 是 |
| 待办的指派人、截止日；账本金额、分类、付款人；纪念日日期 | 是 |
| 日记标题 / 正文 / 地点、待办标题、愿望内容、备注、心情文字 | **否（密文）** |
| 照片 | **否（密文）** |
| 邀请码 | **否**（只存哈希） |

### 这个设计的边界

- 8 位邀请码来自 32 字符表，约 40 bit 熵。加上 60 万次 PBKDF2，离线爆破成本很高，但它不是强密码级别的方案。
- 服务器可以删数据、篡改密文、阻止访问；也可以做「给你一个新的空间」这类钓鱼。它不能在没有邀请码的情况下解密已有内容。
- 应用锁（4 位 PIN）只是本地遮挡，不是加密；它挡的是「别人顺手拿起你解锁了的手机」。
- 邀请码丢了，又没有设备保留着空间密钥，内容就真的打不开了。**请把邀请码当密码保存。**
- 这是给两个人用的产品，不是给一群人用的社交软件。

## 数据与备份

- 全部数据默认在 `data/` 下：`db.json` + `media/*.bin`（都是密文/元数据）。
- 每次启动会把上一份数据库复制成 `data/db.json.bak`，误删改时还有一次回退机会。
- 直接复制 `data/` 目录就是完整备份；换机器时一起带走即可。
- 「我的 → 导出备份」可以在浏览器里导出**解密后**的 JSON，适合自己存档或做迁移；导出文件是明文，注意保存位置。

## 部署

### Docker

```bash
docker build -t women .
docker run -d --name women -p 5180:5180 -v women-data:/data women
```

或者：

```bash
docker compose up -d
```

数据卷挂到 `/data`。

### GitHub Actions / 镜像

仓库自带两条流水线：

- **CI**：push / PR 时在 Node 22 上跑 `npm test`。
- **Docker**：push 到 `main`、推 `v*` 标签或手动触发时，构建镜像并推到 GitHub Container Registry：
  `ghcr.io/useryfg/women:latest`（以及分支、sha、tag 标签）。

本地用这个镜像：

```bash
docker pull ghcr.io/useryfg/women:latest
docker run -d --name women -p 5180:5180 -v women-data:/data ghcr.io/useryfg/women:latest
```

> GHCR 包默认是私有可见性；本仓库的镜像已设为 public。fork 后自行构建时，要么在 Packages 设置里改成 public，要么先 `docker login ghcr.io`（用带 `read:packages` 的 PAT）。

### 让朋友直接用（临时公网地址）

不想先买服务器或域名，可以用隧道把本机服务临时暴露到公网：

```bash
# 任选其一
cloudflared tunnel --url http://127.0.0.1:5180
npx tunnelmole 5180
```

终端会打印一个 `https://...` 地址，发给朋友就能打开。注意：

- 地址依赖这台电脑和隧道进程，关机或退出进程就失效；重新启动通常会换一个新 URL。
- 有些隧道会缓冲 SSE。应用在 6 秒内收不到实时事件时会自动退化成 5 秒轮询，功能不受影响，只是同步慢一点。
- 长期使用建议用命名隧道（Cloudflare / Tailscale / ngrok 的固定域名），或部署到带持久磁盘的云主机。

### 手机使用与 HTTPS（重要）

手机通过局域网 IP 打开时，浏览器会禁用 Web Crypto，应用会直接显示「这里需要 HTTPS」，不会偷偷降级成明文。三种办法，按省事程度排序：

#### 1. 内网自签证书（Windows，两条命令）

```bash
npm run cert
npm run start:https
```

会生成 `.cert/`：

| 文件 | 用途 |
| --- | --- |
| `women.pfx` | 服务器证书，自动包含本机所有 IPv4 |
| `root-ca.cer` / `root-ca.pem` | 本地根证书，装到手机上 |

手机安装根证书后访问 `https://<电脑IP>:5180`：

- **iPhone**：把 `root-ca.cer` 发到手机安装描述文件，再进「设置 → 通用 → 关于本机 → 证书信任设置」打开完全信任。
- **Android**：设置 → 安全 → 加密与凭据 → 安装证书 → CA 证书。

只想让这台电脑不再弹证书警告，可以用 `npm run cert -- -TrustHost`（把根证书装进当前 Windows 用户的信任存储，需要重开浏览器）。

> 电脑 IP 变了要重新跑一次 `npm run cert`，证书里带的是生成时的 IP。

#### 2. Caddy / Cloudflare Tunnel（推荐，真实证书）

有域名时最省心，不用碰证书信任：

```caddyfile
women.example.com {
    reverse_proxy 127.0.0.1:5180
}
```

或者 `cloudflared tunnel --url http://127.0.0.1:5180` 拿一个临时 HTTPS 地址。Tailscale / nginx + Let's Encrypt 同理。只要手机访问的是 `https://` 就行。

#### 3. mkcert（macOS / Linux）

```bash
mkcert -install
mkcert -key-file .cert/key.pem -cert-file .cert/cert.pem localhost 127.0.0.1 192.168.1.10
npm run start:https
```

`scripts/https.js` 会优先找 `.cert/women.pfx`，没有就找 `.cert/cert.pem` + `.cert/key.pem`。

### 直接运行（长期）

```bash
PORT=5180 HOST=127.0.0.1 node server.js
```

用 systemd / pm2 / Windows 计划任务把它拉起来即可。

### 配置项

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `PORT` | `5180` | 端口，被占用会自动往后找 |
| `HOST` | `0.0.0.0` | 监听地址；只给本机反代用可以设 `127.0.0.1` |
| `WOMEN_DATA` | `./data` | 数据目录（`db.json` 和 `media/`） |
| `WOMEN_TLS_PFX` | – | 直接指定 PFX 证书 |
| `WOMEN_TLS_PFX_PASSPHRASE` | – | PFX 密码 |
| `WOMEN_TLS_CERT` / `WOMEN_TLS_KEY` | – | 或直接指定 PEM 证书和私钥 |

## 目录结构

```
women/
├── server.js              # 零依赖 HTTP/HTTPS 服务：静态资源 + JSON API + SSE + 媒体
├── public/
│   ├── index.html
│   ├── styles.css         # 设计系统 + 全部页面样式
│   ├── icons/             # PNG 图标（主屏 / PWA / iOS）
│   └── js/
│       ├── app.js         # 启动、路由、实时连接、锁屏
│       ├── crypto.js      # PBKDF2 / HKDF / AES-GCM
│       ├── api.js         # 会话与请求
│       ├── store.js       # 状态、解密、媒体 URL
│       ├── ui.js          # 图标、时间、弹窗、toast
│       ├── forms.js       # 待办 / 愿望 / 账本 / 纪念日 / 心情表单
│       ├── composer.js    # 写记录（含图片压缩与加密上传）
│       ├── demo.js        # 示例空间（含程序生成的插画）
│       └── views/         # 首页 / 时光 / 相册 / 计划 / 我的 / 欢迎
├── scripts/
│   ├── make-cert.ps1      # 生成本地 CA + 服务器证书
│   └── https.js           # 用 .cert/ 启动 HTTPS
├── test/                  # node:test 接口测试 + 加密测试
├── Dockerfile
└── docker-compose.yml
```

## 测试

```bash
npm test
```

- `test/server.test.mjs`：起一个临时实例，验证创建空间、加入、邀请码错误、第三人被拒、鉴权隔离、媒体上传/下载/删除、跨空间越权、待办完成、删除权限、恢复身份、安全响应头。
- `test/crypto.test.mjs`：邀请码格式、密钥包裹与解开、换码、跨密钥解密失败、二进制往返。

界面侧也逐项实测过：UI 建号、邀请码加入、换设备找回、图片压缩/加密上传、编辑删图、灯箱、愿望/待办/账本/纪念日增删改、应用锁、导出、实时同步、服务重启后的数据持久化。Lighthouse（首页与欢迎页）Accessibility / Best Practices / SEO 均为 100。

## 设计取舍

- **零依赖**：服务端只用 Node 标准库，`git clone` 完就能跑，不需要 `npm install`，也不怕供应链问题。
- **服务端不碰明文**：代价是搜索、统计、服务端渲染都得放在浏览器做；数据量大时会慢，但情侣量级完全够用。
- **JSON 文件存储**：单文件、易备份、可读；不适合高并发，但对两个人来说足够。数据写入用了临时文件 + rename。
- **SSE 而不是 WebSocket**：只需要单向通知，浏览器自带断线重连。
- **照片解密后放在内存里**：刷新即释放；相册很大时会占内存，后面可以换成 OPFS 缓存。

## 已知限制与后续

- 只支持两个人，没有多空间 / 多人。
- 没有找回密码流程，身份完全靠邀请码。
- 还不能离线打开（内容必须从服务器取密文）。
- 计划中的：留言板 / 每日一问、旅行地图、回忆册 PDF 导出、深色模式、多语言。

## License

MIT
