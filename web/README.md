# BMS Access Console

BMS 后端的 Web 控制台，基于 **React 19 + Material UI 9 + React Router 7 + Vite 8 + TypeScript** 构建。
视觉基础参考 [DevFox UI](https://github.com/pbasiak/dev-fox-ui-mui-dashboard-theme)（MIT），按 BMS 的账号、会话与权限场景做了重新设计。

## 功能

- 点击登录页右上角或导航栏搜索框右侧的地球图标，从下拉菜单选择 **中文** 或 **English**。点击地球图标右侧的按钮可切换深色和浅色模式。浏览器会记住这两项偏好。
- 登录 / 注册：对接 `POST /v1/auth/login`、`POST /v1/auth/register`
- 静默续期：页面加载时通过 HttpOnly Cookie 自动恢复会话
- 自动刷新：access_token 到期前 60 秒自动刷新，并处理并发 single-flight
- 个人资料：读取与更新 `GET /v1/me`、`PUT /v1/me`
- 头像上传：点击头像打开操作菜单，选择图片并裁剪为最大 800×800 的 JPEG。上传成功后立即刷新个人资料
- 修改密码：`POST /v1/me`
- 会话安全：展示 JWT 的 `sub / jti / iat / exp` 与当前组织上下文，支持手动刷新与退出登录
- 退出登录：撤销当前会话、清除 Cookie
- 权限列表：查看服务端注册的 API 权限、接口与作用域，结果通过 TanStack Query 缓存
- 角色管理：分页查询角色（不含权限）、按 ID 查看权限 ID 集合、创建/编辑/删除角色、切换状态；
  在全局域中创建的角色归属全局组织
- 用户管理：分页查询用户（直接返回角色与组织摘要）、创建/编辑/删除用户、分配角色与切换状态；
  超级管理员可以在全局域中维护用户的跨组织成员关系
- 外观：四套主题与明暗模式
- API 状态：控制台调用的接口清单

## 交互与错误约定

- 界面默认使用简体中文。组件通过 `useTranslation()` 获取翻译函数，纯函数使用 `translate`，英文文案集中在 `src/i18n/en.ts`。动态内容通过具名参数传入，保留用户输入和第三方名称。
- 调用接口的按钮使用固定宽度与至少 1 秒防抖；加载状态只切换图标和文案，不改变按钮尺寸。
- 错误提示由前端按 HTTP status 与 `ProblemDetail.type` 映射，服务端 `detail` 仅用于调试，不直接渲染。
- 用户被禁用或删除后，服务端撤销其全部会话；旧令牌再次访问时会收到 401。

## 本地运行

先按[快速开始](../README_CN.md#快速开始)准备一张覆盖 Web、API 和 S3 三个域名的证书及对应私钥。从项目根目录执行 `make compose-up-all` 可以启动控制台和后端。打开 [本地控制台](https://web.127.0.0.1.nip.io:5173)，使用 `admin` 和 `example-server` 最近一次启动日志中的临时密码登录，随后修改密码。Docker 控制台使用 `https://api.127.0.0.1.nip.io:5173/v1` 调用 Go 服务，使用 `https://s3.127.0.0.1.nip.io:5173` 上传和展示图片。Web 域名下的 OIDC 公开协议端点代理至 Hydra。参见[单点登录配置](../docs/domains.md#openid-connect-单点登录)。

完整部署和本地调试都能直连 [RustFS 控制台](http://127.0.0.1:9001/rustfs/console/) 和 [OpenObserve](http://127.0.0.1:5080/)。启动时若检测到 Docker 网络 `proxy`，Makefile 会同时加载 [Traefik 配置](../README_CN.md#快速开始)，可通过 HTTPS 访问 [RustFS 控制台](https://rustfs-console.docker.localhost/) 和 [OpenObserve](https://openobserve-console.docker.localhost/)。S3 子域由 Web Nginx 或 Vite 反代，只转发存储请求，不提供控制台和管理接口。

在 WSL2 中执行 `make compose-up-dev`，再在 Windows 项目根目录执行 `make run`。使用 Node.js 24+ 和 [Bun](https://bun.sh/) 1.4+，另开一个 Windows 终端运行以下命令。

```bash
cd web
bun install --frozen-lockfile
bun run dev
```

访问 [本地控制台](https://web.127.0.0.1.nip.io:5173)。Vite 从 `DEV_TLS_DIR`（默认是项目根目录下的 `.local-tls/`）读取证书和私钥。请在 Windows 中信任自己生成的 `dev-server.crt`。通过 Web 域名访问可保持 Hydra 签发者、回调、Cookie 和上传地址与 Docker 环境一致。

从完整 Docker 环境切换到 Windows 调试时，WSL2 镜像网络可能暂时保留旧连接。若 Vite 提示 `Port 5173 is already in use`，先确认没有其他服务监听该端口，待旧连接释放后再运行 `bun run dev`。保持端口为 `5173`，以匹配现有签发者和上传签名。

要切换服务地址，在 `web/.env.local` 中覆盖下列默认值并重启 Vite。地址只包含协议、主机和端口。三个变量只供开发服务器使用。默认只通过本机回环地址用 HTTP 连接上游。自定义 HTTPS 上游使用 Node.js 的证书信任设置，如需私有 CA，可在启动 Vite 前设置 `NODE_EXTRA_CA_CERTS`。浏览器入口、S3 预签名地址和 OIDC 签发地址仍使用 HTTPS。

```dotenv
BACKEND_URL=http://127.0.0.1:8080
RUSTFS_API_URL=http://127.0.0.1:9000
HYDRA_PUBLIC_URL=http://127.0.0.1:4444
```

- `api.127.0.0.1.nip.io:5173` 和 Web 同源的 `/v1/` 转发到 Go。API 域名也支持 `/healthz`、`/metrics` 和 `/swagger/`。
- `s3.127.0.0.1.nip.io:5173` 转发到 RustFS 的 S3 API。Go 的 `S3_PRESIGN_ENDPOINT` 应指向该外部 HTTPS 地址，签名后必须保持 Host、路径和查询参数不变。
- Web 域名的 `/oauth2/`、发现文档、JWKS、`/userinfo` 和 `/credentials` 转发到 Hydra Public。`/oidc/*` 由 React 处理。Hydra Admin 仅供 Go 访问。

## 认证与会话设计

- **access_token 只保存在内存**，不写入 `localStorage` / `sessionStorage`；刷新页面后通过 `POST /v1/auth/refresh` 恢复。
- **refresh_token 由后端写入 HttpOnly Cookie**，前端永远无法读取；所有请求使用 `credentials: 'include'`。
- **自动刷新**：在 token 到期前 60 秒触发；页面重新可见时如果已进入刷新窗口，也会立即刷新。
- **single-flight**：`src/lib/api.ts` 用一个模块级 Promise 合并并发刷新，避免同一个 refresh_token 被提交两次触发服务端重放检测。
- **401 重试**：普通 API 返回 401 时会先尝试刷新一次，再重放原请求；刷新失败则清除内存会话并回到登录页。
- **组织请求头**：登录后 `/v1/me` 返回当前组织；之后每个登录态请求都会携带 `X-Organization-Id`
  （使用服务器返回的正整数 ID）。组织 ID 不写入 JWT，切换组织不会轮换令牌。组织选择保存在 `localStorage`；
  如果组织已被禁用或移除，`/v1/me` 会回退到服务端默认组织。
- **退出登录**：`POST /v1/auth/logout` 携带当前 access_token，后端撤销当前会话及其刷新令牌链；
  前端同时清空内存令牌与已保存的组织 ID。

> 新注册账号只填写用户名和密码，默认没有昵称、邮箱、角色和组织，但登录后仍可访问 `/v1/me/**`（概览与个人资料）。
> 系统用户、角色、权限等管理接口由 API 授权快照按角色授权，需要管理员分配角色后开放。

## 页面

| 路径 | 说明 | 使用接口 |
| --- | --- | --- |
| `/login` | 登录 | `POST /v1/auth/login`、`GET /v1/me` |
| `/register` | 注册（登录后可先使用概览与资料） | `POST /v1/auth/register` |
| `/` | 仪表盘：访客趋势、API 频次、Go 与 Redis 运行指标 | `GET /v1/monitor/overview`、`GET /v1/monitor/history`、`GET /v1/monitor/api-frequency` |
| `/profile` | 个人资料与修改密码 | `GET /v1/me`、`PUT /v1/me`、`POST /v1/me`、`POST /v1/me/avatar/presign`、`POST /v1/me/avatar/confirm`、`DELETE /v1/me/avatar` |
| `/organization` | 当前组织基本信息（名称、Logo、简介，按 `organization:modify` 展示编辑入口） | `GET /v1/me`、`PUT /v1/organization/{id}`、`POST /v1/organization/{id}/logo`、`POST /v1/organization/{id}/logo/confirm`、`DELETE /v1/organization/{id}/logo` |
| `/organizations` | 组织树结构、名称与启停状态 | `GET/POST /v1/organization`、`GET /v1/organization/tree`、`PUT /v1/organization/{id}`、`PATCH /v1/organization/{id}/status`、`DELETE /v1/organization` |
| `/permissions` | 权限列表与作用域 | `GET /v1/permission` |
| `/roles` | 角色分页、权限绑定与启用状态（组织角色/全局域角色） | `GET/POST /v1/role`、`GET/PUT /v1/role/{id}`、`DELETE /v1/role`、`GET /v1/role/permission-options` |
| `/users` | 用户分页、角色绑定、组织成员关系与启用状态 | `GET/POST /v1/user`、`PUT /v1/user/{id}`、`DELETE /v1/user` |
| `/appearance` | 主题与明暗模式 | 本地偏好 |
| `/login-logs` | 登录与刷新审计日志 | `GET/DELETE /v1/login-log` |
| `/api-status` | 控制台接入的接口清单 | 静态清单 |

权限清单由 Go 后端根据 REST 路由表生成，接口返回 `List<ApiPermissionResp>` 且不分页。
前端把结果缓存在 TanStack Query 的 `['permissions']` 键下；角色详情只返回 `permissionIds`，
对话框再从该缓存里取出权限名称渲染。角色分页响应不包含权限数据；用户分页响应直接携带
`roles: [{ id, name, code, organizationId }]` 与 `organizations` 用于渲染绑定关系。

角色没有父子继承关系，也不按权重分级：管理能力完全由 API 权限决定，后端始终做最终校验。
角色分为组织角色（归属当前组织）与全局域角色（归属全局组织）；全局域角色的权限在任意组织上下文中生效。

### 头像与组织 Logo

控制台将图片裁剪为 JPEG，单张最大 1 MiB。头像通过 `POST /v1/me/avatar/presign` 申请 5 分钟有效的上传凭证。具备 `organization:modify` 权限的用户可通过 `POST /v1/organization/{id}/logo` 申请 10 分钟有效的凭证。

浏览器向返回的 `uploadUrl` 直接发送 PUT 请求，原样携带 `Content-Type` 和 `If-None-Match`，由浏览器根据文件大小设置 `Content-Length`。直传成功后，将 `objectKey` 发送至 `/v1/me/avatar/confirm` 或 `/v1/organization/{id}/logo/confirm`。RustFS 允许持有对象地址的人读取图片。服务端确认后才会更新资料中的图片地址。

通过 `DELETE /v1/me/avatar` 或 `DELETE /v1/organization/{id}/logo` 移除图片。未确认的上传在预签名到期并经过宽限期后进入清理流程。部署到其他域名时需配置浏览器可访问的 `S3_PRESIGN_ENDPOINT`，并将控制台来源加入 `S3_CORS_ALLOWED_ORIGINS`。

## 目录

```text
src/
  app/          路由注册（routes.ts）、应用壳、侧边栏、页面搜索、鉴权守卫
  auth/         认证上下文（AuthContext / AuthProvider），独立于登录页特性包
  components/   共享 UI 组件（Logo、卡片、指标、状态标签等）
  features/     独立可移除的业务页面包（仅由 app/routes.ts 挂载）
    api-status/ 后端健康与接口清单
    appearance/ 主题设置
    auth/       登录与注册页
    login-logs/ 登录日志
    monitor/    仪表盘与运行监控
    organization-info/ 当前组织信息查看与编辑
    organizations/ 组织管理
    permissions/ 权限清单与查询
    profile/    个人资料与密码
    roles/      角色分页、角色/权限编辑与状态开关
    users/      用户分页、角色分配与状态开关
  hooks/        本地存储、倒计时、防抖
  lib/          API 客户端、Token/会话存储、JWT 解码、格式化、QueryClient
  theme/        主题预设、主题工厂、偏好上下文
```

## 检查

```bash
bun run typecheck
bun run lint
bun run test
bun run build
```

## 生产部署

- 将 `dist/` 部署为静态站点，并配置 SPA fallback 到 `index.html`。
- 推荐让前端与后端处于**同一站点**，由反向代理统一转发 `/v1/` 到后端。
- 刷新令牌 Cookie 固定使用 `Secure; SameSite=Strict; Path=/v1/auth`，浏览器通过同站 HTTPS 访问认证接口。跨源直连需额外配置 CORS `allowCredentials` 和明确的来源。
- `VITE_API_BASE_URL` 指定浏览器使用的 API 地址。开发时从 Web 子域打开默认使用 API 子域，显式设为空字符串可使用同源 `/v1/`。

## 设计来源与许可

- 主题、应用壳与共享组件的设计基础来自 **DevFox UI**，Copyright (c) 2024 pbasiak，MIT License。
- 本项目保留 [LICENSE](./LICENSE) 中的原始许可声明。
