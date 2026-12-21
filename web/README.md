# BMS Access Console

BMS 后端的 Web 控制台，基于 **React 19 + Material UI 9 + React Router 7 + Vite 8 + TypeScript** 构建。
视觉基础参考 [DevFox UI](https://github.com/pbasiak/dev-fox-ui-mui-dashboard-theme)（MIT），按 BMS 的账号、会话与权限场景做了重新设计。

## 功能

- 登录 / 注册：对接 `POST /v1/auth/login`、`POST /v1/auth/register`
- 静默续期：页面加载时通过 HttpOnly Cookie 自动恢复会话
- 自动刷新：access_token 到期前 60 秒自动刷新，并处理并发 single-flight
- 个人资料：读取与更新 `GET /v1/me`、`PUT /v1/me`
- 头像上传：点击头像打开操作菜单，选择图片并裁剪为最大 800×800 的 JPEG。上传成功后立即刷新个人资料
- 修改密码：`POST /v1/me`
- 会话安全：展示 JWT 的 `sub / jti / iat / exp` 与当前组织上下文，支持手动刷新与退出登录
- 退出登录：撤销当前会话、清除 Cookie
- 权限管理：查看服务端注册的 API 权限、接口与作用域，结果通过 TanStack Query 缓存
- 角色管理：分页查询角色（不含权限）、按 ID 查看权限 ID 集合、创建/编辑/删除角色、切换状态；
  在全局域中创建的角色归属全局组织
- 用户管理：分页查询用户（直接返回角色与组织摘要）、创建/编辑/删除用户、分配角色与切换状态；
  超级管理员可以在全局域中维护用户的跨组织成员关系
- 外观：四套主题与明暗模式
- API 状态：控制台调用的接口清单

## 交互与错误约定

- 调用接口的按钮使用固定宽度与至少 1 秒防抖；加载状态只切换图标和文案，不改变按钮尺寸。
- 错误提示由前端按 HTTP status 与 `ProblemDetail.type` 映射，服务端 `detail` 仅用于调试，不直接渲染。
- 用户被禁用或删除后，服务端撤销其全部会话；旧令牌再次访问时会收到 401。

## 本地运行

从项目根目录执行 `make compose-up-all` 可以启动控制台和后端。打开 [本地控制台](https://web.127.0.0.1.nip.io:5173)，使用 `admin` 和 app 首次启动日志中的临时密码登录，随后修改密码。Docker 控制台使用 `https://api.127.0.0.1.nip.io:5173/v1` 调用 Go 服务，使用 `https://s3.127.0.0.1.nip.io:5173` 上传和展示图片。Web 域名下的 OIDC 公开协议端点代理至 Hydra。请在本机开发环境信任首次启动生成的 `.local-tls/dev-ca.crt`。参见[单点登录配置](../README_CN.md#openid-connect-单点登录)。

单独启动开发服务器时需要满足以下条件。

- 后端已在 `http://127.0.0.1:8080` 运行
- Node.js 24+，推荐使用 [Bun](https://bun.sh/) 1.4+

```bash
cd web
bun install
bun run dev
```

默认打开 `http://localhost:5173`。如果根目录存在 `.local-tls/dev-server.crt` 与 `.local-tls/dev-server.key`，开发服务器会使用 HTTPS。

单独运行 Vite 时默认使用同源开发代理。续期 Cookie 的路径为 `/v1/auth`。

```ts
'/v1/' -> http://127.0.0.1:8080
```

后端业务控制器统一挂载在 `/v1` 前缀下，带尾部斜杠的 `/v1/` 代理规则可彻底避免与 `/api-status`、`/monitor`、`/users`、`/roles`、`/permissions` 等前端 SPA 路由冲突。

如需修改后端地址，编辑 [vite.config.ts](./vite.config.ts) 中的 `backend`。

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
| `/permissions` | 权限清单与作用域 | `GET /v1/permission` |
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
- Docker 构建通过 `VITE_API_BASE_URL` 指定 API 子域。单独运行 Vite 时留空走同源代理。

## 设计来源与许可

- 主题、应用壳与共享组件的设计基础来自 **DevFox UI**，Copyright (c) 2024 pbasiak，MIT License。
- 本项目保留 [LICENSE](./LICENSE) 中的原始许可声明。
