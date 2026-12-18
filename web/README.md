# BMS Access Console

BMS 后端的 Web 控制台，基于 **React 19 + Material UI 9 + React Router 7 + Vite 8 + TypeScript** 构建。
视觉基础参考 [DevFox UI](https://github.com/pbasiak/dev-fox-ui-mui-dashboard-theme)（MIT），按 BMS 的账号、会话与权限场景做了重新设计。

## 功能

- 登录 / 注册：对接 `POST /api/auth/login`、`POST /api/auth/register`
- 静默续期：页面加载时通过 HttpOnly Cookie 自动恢复会话
- 自动刷新：access_token 到期前 60 秒自动刷新，并处理并发 single-flight
- 个人资料：读取与更新 `GET /api/me`、`PUT /api/me`
- 头像上传：点击头像打开操作菜单，选择图片并裁剪为最大 800×800 的 JPEG。上传成功后立即刷新个人资料
- 修改密码：`POST /api/me`
- 会话安全：展示 JWT 的 `sub / jti / iat / exp` 与当前组织上下文，支持手动刷新与退出登录
- 退出登录：黑名单当前 access_token、删除 refresh_token、清除 Cookie
- 权限管理：查询服务端生成的 API 权限并切换 `EnableStatus`，结果通过 TanStack Query 缓存
- 角色管理：分页查询角色（不含权限）、按 ID 查看权限 ID 集合、创建/编辑/删除角色、切换状态；
  在全局域中创建的角色不绑定组织
- 用户管理：分页查询用户（直接返回角色与组织摘要）、创建/编辑/删除用户、分配角色与切换状态；
  超级管理员可以在全局域中维护用户的跨组织成员关系
- 外观：四套主题与明暗模式
- API 状态：后端健康检查与现有接口清单

## 交互与错误约定

- 调用接口的按钮使用固定宽度与至少 1 秒防抖；加载状态只切换图标和文案，不改变按钮尺寸。
- 错误提示由前端按 HTTP status 与 `ProblemDetail.type` 映射，服务端 `detail` 仅用于调试，不直接渲染。
- 用户被禁用或删除后，服务端把其 access_token 加入黑名单并吊销 refresh_token；旧令牌再次访问时会收到 401。

## 本地运行

前置条件：

- 后端已在 `http://127.0.0.1:8080` 运行
- Node.js 24+，推荐使用 [Bun](https://bun.sh/) 1.4+

```bash
cd web
bun install
bun run dev
```

打开 Vite 输出的地址（默认 `https://localhost:5173`）。开发服务器和预览都使用 `certs/` 中的开发证书，首次访问前请参考[本地 HTTPS](../README.md#本地-https)导入 CA 证书。

Vite 已配置开发代理，浏览器请求保持同源，Cookie 的 `Path=/api/auth` 才能正常工作：

```ts
'/api/' -> http://127.0.0.1:8080
```

后端业务控制器统一挂载在 `/api` 前缀下，带尾部斜杠的 `/api/` 代理规则可彻底避免与 `/api-status`、`/monitor`、`/users`、`/roles`、`/permissions` 等前端 SPA 路由冲突。

如需修改后端地址，编辑 [vite.config.ts](./vite.config.ts) 中的 `backend`。

## 认证与会话设计

- **access_token 只保存在内存**，不写入 `localStorage` / `sessionStorage`；刷新页面后通过 `POST /api/auth/refresh` 恢复。
- **refresh_token 由后端写入 HttpOnly Cookie**，前端永远无法读取；所有请求使用 `credentials: 'include'`。
- **自动刷新**：在 token 到期前 60 秒触发；页面重新可见时如果已进入刷新窗口，也会立即刷新。
- **single-flight**：`src/lib/api.ts` 用一个模块级 Promise 合并并发刷新，避免同一个 refresh_token 被提交两次触发服务端重放检测。
- **401 重试**：普通 API 返回 401 时会先尝试刷新一次，再重放原请求；刷新失败则清除内存会话并回到登录页。
- **组织请求头**：登录后 `/api/me` 返回当前组织；之后每个登录态请求都会携带 `X-Organization-Id`
  （`0` 表示全局域）。组织 ID 不写入 JWT，切换组织不会轮换令牌。组织选择保存在 `localStorage`；
  如果组织已被禁用或移除，`/api/me` 会回退到服务端默认组织。
- **退出登录**：`POST /api/auth/logout` 携带当前 access_token，后端会将其 `jti` 加入 Redis 黑名单并删除 refresh_token；
  前端同时清空内存令牌与已保存的组织 ID。

> 新注册账号只填写用户名和密码，默认没有昵称、邮箱、角色和组织，但登录后仍可访问 `/api/me/**`（概览与个人资料）。
> 系统用户、角色、权限等管理接口由 API 授权快照按角色授权，需要管理员分配角色后开放。

## 页面

| 路径 | 说明 | 使用接口 |
| --- | --- | --- |
| `/login` | 登录 | `POST /api/auth/login`、`GET /api/me` |
| `/register` | 注册（登录后可先使用概览与资料） | `POST /api/auth/register` |
| `/` | 仪表盘：访客趋势、API 频次、JVM 与 Redis 运行指标 | `GET /api/monitor/overview`、`GET /api/monitor/history`、`GET /api/monitor/api-frequency` |
| `/profile` | 个人资料与修改密码 | `GET /api/me`、`PUT /api/me`、`POST /api/me`、`POST /api/me/avatar/presign`、`POST /api/me/avatar/confirm`、`DELETE /api/me/avatar` |
| `/organization` | 当前组织基本信息（名称、Logo、简介，按 `organization:modify` 展示编辑入口） | `GET /api/me`、`PUT /api/organization/{id}`、`POST /api/organization/{id}/logo`、`POST /api/organization/{id}/logo/confirm`、`DELETE /api/organization/{id}/logo` |
| `/organizations` | 组织树结构、名称与启停状态 | `GET/POST /api/organization`、`GET /api/organization/tree`、`PUT /api/organization/{id}`、`PATCH /api/organization/{id}/status`、`DELETE /api/organization` |
| `/permissions` | 权限清单与作用域 | `GET /api/permission` |
| `/roles` | 角色分页、权限绑定与启用状态（组织角色/全局域角色） | `GET/POST /api/role`、`GET/PUT /api/role/{id}`、`DELETE /api/role`、`GET /api/role/permission-options` |
| `/users` | 用户分页、角色绑定、组织成员关系与启用状态 | `GET/POST /api/user`、`PUT /api/user/{id}`、`DELETE /api/user` |
| `/appearance` | 主题与明暗模式 | 本地偏好 |
| `/login-logs` | 登录与刷新审计日志 | `GET/DELETE /api/login-log` |
| `/api-status` | 控制台接入的接口清单 | 静态清单 |

权限清单由后端启动时根据控制器注解生成，接口返回 `List<ApiPermissionResp>` 且不分页。
前端把结果缓存在 TanStack Query 的 `['permissions']` 键下；角色详情只返回 `permissionIds`，
对话框再从该缓存里取出权限名称渲染。角色分页响应不包含权限数据；用户分页响应直接携带
`roles: [{ id, name, code, organizationId }]` 与 `organizations` 用于渲染绑定关系。

角色没有父子继承关系，也不按权重分级：管理能力完全由 API 权限决定，后端始终做最终校验。
角色分为组织角色（归属当前组织）与全局域角色（不绑定组织）；全局域角色的权限在任意组织上下文中生效。

被管理员禁用的 API 会由后端在认证前拦截，并返回 RFC 9457 `application/problem+json`（403）。

头像上传不经过后端转发：浏览器裁剪压缩后调用 `POST /api/me/avatar/presign` 获取 RustFS 的
presigned PUT URL，再直接 `PUT` 文件。PUT 成功后用 `objectKey` 调用 `POST /api/me/avatar/confirm`，
接着用 `GET /api/me` 更新资料。移除头像需确认，再通过 `DELETE /api/me/avatar` 恢复默认头像。
在「组织信息」页面（`/organization`），具备 `organization:modify` 权限的用户可在裁剪确认后立即调用 `POST /api/organization/{org_id}/logo`，完成 PUT 后调用对应的 `/logo/confirm`；
移除确认后立即调用 `DELETE /api/organization/{org_id}/logo`。组织管理页的新增/编辑弹窗仅维护组织编码、名称与上级组织，不承载 Logo 上传。
RustFS 的媒体桶默认为 `bms`，由后端启动时自动创建并写入
公开读策略与 CORS 规则（默认允许 HTTPS 下的 5173 开发端口和 4173 预览端口）；
部署到其它域名时请通过 `S3_CORS_ALLOWED_ORIGINS` 配置来源。上传文件限制为 1MB，
服务端在确认上传时通过 HeadObject 校验对象大小和类型。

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
- 推荐让前端与后端处于**同一站点**，由反向代理统一转发 `/api/` 到后端。
- 刷新令牌 Cookie 固定使用 `Secure; SameSite=Strict; Path=/api/auth`，浏览器通过同站 HTTPS 访问认证接口。跨源直连需额外配置 CORS `allowCredentials` 和明确的来源。
- 可选的 `VITE_API_BASE_URL` 仅供特殊部署使用；默认留空走同源代理。

## 设计来源与许可

- 主题、应用壳与共享组件的设计基础来自 **DevFox UI**，Copyright (c) 2024 pbasiak，MIT License。
- 本项目保留 [LICENSE](./LICENSE) 中的原始许可声明。
