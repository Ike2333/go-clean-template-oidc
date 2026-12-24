# Domain reference / 业务领域参考

## Domains

[Back to README](../README.md) · [简体中文](#领域)

- [User Authentication](#user-authentication)
- [Task Management](#task-management)
- [Translation](#translation)
- [Access management](#access-management)
- [Monitoring](#monitoring)
- [OpenID Connect](#openid-connect)
- [External identity providers](#external-identity-providers)

User, task and translation operations share use cases across REST and gRPC. The administration console uses REST.

REST errors use [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html) and `Content-Type: application/problem+json`. The body contains `type`, `title`, `status`, `detail` and `instance`. For matched routes, `type` combines the route template and HTTP status (e.g. `/v1/auth/login#401`). Unmatched requests use `about:blank`. The console uses its own messages. Use `detail` for debugging and the unique `instance` URI to find the request log. gRPC retains its native status codes.

### User Authentication

Registration, login, and JWT-based authorization.

| Operation   | REST                     | gRPC                     |
|-------------|--------------------------|--------------------------|
| Register    | `POST /v1/auth/register` | `AuthService/Register`   |
| Login       | `POST /v1/auth/login`    | `AuthService/Login`      |
| Refresh | `POST /v1/auth/refresh` | — |
| Log out | `POST /v1/auth/logout` | — |
| Check username | `GET /v1/auth/username-available` | — |
| Change password | `POST /v1/me` | — |
| Profile and permissions | `GET/PUT /v1/me` | — |
| Switch organization | `POST /v1/me/organization` | — |
| Get profile | `GET /v1/user/profile`   | `AuthService/GetProfile` |

- Passwords hashed with bcrypt
- PostgreSQL assigns integer user IDs. API responses and the JWT `sub` claim use decimal strings such as `"123"`. Task IDs remain UUIDs.
- JWT tokens with configurable expiry
- Auth middleware on all transports

### Task Management

The [My tasks](https://127.0.0.1:5173/tasks) and [Translation](https://127.0.0.1:5173/translation) pages show only granted operations. Only the administrator role receives these grants automatically. Assign other roles in the console. REST and gRPC check the same permissions in the selected organization (`X-Organization-Id` header or `x-organization-id` metadata). Tasks and history remain private to each user.

| Operation  | REST                         | gRPC                         | Permission |
|------------|------------------------------|------------------------------|---|
| Create     | `POST /v1/tasks/`             | `TaskService/CreateTask`     | `task:add` |
| Paged list | `GET /v1/tasks/`              | `TaskService/ListTasks`      | `task:list` |
| Get        | `GET /v1/tasks/:id`          | `TaskService/GetTask`        | `task:detail` |
| Update     | `PUT /v1/tasks/:id`          | `TaskService/UpdateTask`     | `task:modify` |
| Transition | `PATCH /v1/tasks/:id/status` | `TaskService/TransitionTask` | `task:transition` |
| Delete     | `DELETE /v1/tasks/:id`       | `TaskService/DeleteTask`     | `task:remove` |

- Status transitions: `todo` → `in_progress` → `done` (and `in_progress` → `todo`)
- Filter by `status` to count and list matching tasks. The `total` field is the count before pagination.
- Tasks scoped to the authenticated user

### Translation

Text translation via external API with history tracking.

| Operation | REST                                | gRPC                                    | Permission |
|-----------|-------------------------------------|-----------------------------------------|---|
| Translate | `POST /v1/translation/do-translate` | `Translation/Translate`                 | `translation:translate` |
| History   | `GET /v1/translation/history`       | `Translation/GetHistory`                | `translation:history` |

Both task lists and translation history accept `limit` (default `10`) and `offset` (default `0`). Results are sorted by `created_at DESC, id DESC`. History returns `history` and `total`, including on empty pages.

### Access management

| Resource | REST |
|---|---|
| Organizations | `GET/POST/DELETE /v1/organization`, `GET/PUT /v1/organization/{id}`, `GET /v1/organization/tree`, `PATCH /v1/organization/{id}/status` |
| Roles | `GET/POST/DELETE /v1/role`, `GET/PUT /v1/role/{id}`, `GET /v1/role/permission-options` |
| Users | `GET/POST/DELETE /v1/user`, `GET/PUT /v1/user/{id}` |
| Permissions | `GET /v1/permission`, `GET /v1/permission/{id}` |
| Avatars | `POST /v1/me/avatar/presign`, `POST /v1/me/avatar/confirm`, `DELETE /v1/me/avatar` |
| Organization logos | `POST/DELETE /v1/organization/{id}/logo`, `POST /v1/organization/{id}/logo/confirm` |
| JPEG files | Send a direct `PUT` to the returned RustFS `uploadUrl`. Legacy images remain readable at `GET /v1/media/{key}`. |
| Login logs | `GET/DELETE /v1/login-log` |

The console crops images to at most 800 × 800 pixels. The S3 PUT signature binds `Content-Type: image/jpeg`, the byte count and `If-None-Match: *`. Upload the JPEG with the returned headers, then send `objectKey` to the confirmation endpoint. The service checks the uploader, permission, latest pending record for that target and S3 HEAD metadata. PostgreSQL stores only the confirmed object key. Anyone with the object URL can read the file under `me/avatar/` or `organization/avatar/` once the upload finishes.

A Redis sorted set schedules cleanup for signature expiry plus a grace period. At startup and every minute the worker claims batches of up to 100 due objects. It checks database references in a transaction, preserves attached objects and batch-deletes unconfirmed, replaced or removed files. Failed deletes become eligible again after a one-minute lease.

Startup synchronizes `global`, `role_admin` and `admin`. Check the startup warning for the temporary password. It rotates on restart until you change it.

### Monitoring

| Grant in the global organization | REST |
|---|---|
| `monitor:query` | `GET /v1/monitor/overview`, `GET /v1/monitor/runtime` |
| `monitor:query` | `GET /v1/monitor/api-frequency`, `GET /v1/monitor/api-frequency/hotspots?bucketStart=<RFC3339>` |
| `monitor:visitor-history` | `GET /v1/monitor/history?hours=24` |

Each successful REST login or refresh counts as one visit. Redis holds 48 hours of UTC counters. On startup and five minutes after each hour the service archives completed hours to PostgreSQL. Longer windows merge live and archived data into up to 12 points. Use `hours=0` for all retained history.

Request counts cover 24 consecutive 15-minute intervals. For each interval a sorted set ranks the ten busiest route templates. Redis Lua scripts update the counts and read all ranked latency distributions in batches. Redis t-digests provide p50, p95 and p99 in milliseconds. Without t-digest support those fields are null and request counts remain available. The runtime panel shows Go heap usage, the next GC target, stack memory, goroutines and Redis INFO metrics.

For intervals with HTTP 4xx or 5xx responses, `GET /v1/monitor/api-frequency` also returns an optional `failures` summary. Redis HyperLogLog estimates how many distinct route templates returned errors, Top-K selects up to three frequent ones and Count-Min Sketch estimates their error counts. The dashboard labels these estimates separately. They expire with the interval and never change exact request rankings, visits or archived totals. If a sketch is missing the summary is omitted.

### OpenID Connect

Hydra handles the authorization code flow with `client_secret_post`. Only the platform handles passwords. All application endpoints below are REST-only.

| Caller or permission | REST |
|---|---|
| `oidc-client:query` | `GET /v1/oidc-client?pageToken=...`, `GET /v1/oidc-client/{clientId}` |
| `oidc-client:add` | `POST /v1/oidc-client` |
| `oidc-client:modify` | `PUT /v1/oidc-client/{clientId}` |
| `oidc-client:remove` | `DELETE /v1/oidc-client/{clientId}` |
| Anonymous | `POST /v1/auth/oidc/anonymous`, `POST /v1/auth/oidc/logout` |
| Signed in | `POST /v1/me/oidc/login`, `POST /v1/me/oidc/consent`, `POST /v1/me/oidc/logout` |
| Hydra public API | `GET /.well-known/openid-configuration`, `GET /.well-known/jwks.json`, `GET /oauth2/auth`, `POST /oauth2/token`, `GET /userinfo`, `GET /oauth2/sessions/logout` |

Client management requires global permissions. Provide `clientId`, `redirectUris` and `clientSecret` on creation. Omit the secret on update to preserve it. Optional `postLogoutRedirectUris` lists allowed sign-out callbacks. Omit it to preserve the list or send an empty array to clear it. Only creation and rotation return the new secret. Password login accepts `loginChallenge` to bind authentication to one request. Normal requests reuse platform sessions. Clients can require fresh credentials with `prompt=login` or `max_age=0`.

`/oidc/login` shows a dedicated username and password form for signed-out users. Signed-in users proceed to `/oidc/consent`. Canceling sign-in or denying consent returns `access_denied` through Hydra.

The web container serves Web, API, Hydra and S3 on one HTTPS origin without extra subdomains: `https://<WEB_HOST>:<WEB_PORT>/<path>` in standalone Nginx mode (`web/nginx.conf`, default port `5173`), or `https://platform.<TRAEFIK_HOST>/<path>` in Traefik mode (`web/nginx.traefik.conf`, Traefik terminates TLS on port `443` and proxies internal HTTP to `example-web:80`). Login, OIDC consent and API requests (`/v1/`) all use that same origin, and the refresh cookie stays scoped to `/v1/auth`. Avatars and logos upload directly to `<origin>/s3/...` before the API confirms them; Nginx strips `/s3` and preserves the signed host, port, upstream bucket path and query.

In both standalone Nginx and bundled Traefik modes, supply the [local TLS files](../README.md#quick-start) with `make dev-tls` before startup so `DEV_TLS_DIR` holds `dev-ca.crt`, `dev-server.crt` and `dev-server.key` (covering `WEB_HOST` and `*.<TRAEFIK_HOST>`). In standalone mode Web Nginx terminates TLS with `dev-server.crt` / `dev-server.key`; in Traefik mode the bundled `traefik` service uses that same certificate pair while `example-web` runs over internal HTTP, and RustFS/Go continue to mount `DEV_TLS_TRUST_CERT` (default `dev-ca.crt`) to verify `https://platform.<TRAEFIK_HOST>` inside Docker. After switching modes or hosts, update any configured discovery URLs and sign in again.

For production, use HTTPS for login and logout callbacks. By default, HTTP is limited to `localhost`, its subdomains (such as `app.docker.localhost`) and loopback IPs. This check uses the host in the URL, so `127.0.0.1.nip.io` still requires HTTPS. Each logout callback must match the scheme, host and port of a registered login callback.

For isolated testing with an HTTP client on a LAN or another domain, set `HYDRA_DEV_MODE=true` in `.env` and run `make compose-up-all`. Compose applies this setting to Hydra and the Go server. Keep the Web issuer on HTTPS. The editor reads `devMode` from `GET /v1/oidc-client`. When running Hydra separately, match its `--dev` flag to the server setting. Development mode relaxes several security checks and HTTP can expose authorization codes. Replace non-loopback HTTP callbacks with HTTPS before switching back to `false` and running the same command.

Use the callback URLs for the console origins you need. This example uses `TRAEFIK_HOST=docker.localhost`.

| Console | Login callback | Post-logout callback |
| --- | --- | --- |
| [Direct](http://127.0.0.1:9001/rustfs/console/) | `http://127.0.0.1:9001/rustfs/admin/v3/oidc/callback/platform` | `http://127.0.0.1:9001/rustfs/console/auth/login` |
| [Traefik](https://rustfs.docker.localhost/) | `https://rustfs.docker.localhost/rustfs/admin/v3/oidc/callback/platform` | `https://rustfs.docker.localhost/rustfs/console/auth/login` |

1. In the global organization, open [OIDC clients](https://127.0.0.1:5173/oidc-clients) (`https://<WEB_HOST>:<WEB_PORT>/oidc-clients` in standalone mode, or `https://platform.docker.localhost/oidc-clients` in Traefik mode). Register `rustfs` with the exact login and logout URLs for the console origin you use and copy the generated secret.
2. In the RustFS console, open **OIDC Settings → Add Provider**. Set the ID to `platform`, name to `Go Clean`, client ID to `rustfs` and paste the secret. Use `https://<WEB_HOST>:<WEB_PORT>/.well-known/openid-configuration` (standalone mode with a non-loopback host IP) or `https://platform.<TRAEFIK_HOST>/.well-known/openid-configuration` (Traefik mode), scopes `openid,profile,groups`, claim `groups` and username claim `preferred_username`.
3. For direct access on `127.0.0.1` or when using both origins, clear **Redirect URI** in RustFS before enabling **Use Dynamic Redirect URI**. RustFS 1.0.7 rejects static loopback URLs and gives a saved static URI priority over dynamic redirects. If you use only the HTTPS console, you can disable dynamic redirects and enter its registered login callback.
4. Validate and save. Run `make restart-rustfs`, sign out of RustFS and choose **Login with Go Clean**. The RustFS volume stores provider settings. Hydra stores clients in its own `hydra` database and uses the `hydra` login on the shared PostgreSQL server. A platform logout does not end an existing RustFS session.

With Traefik, declining consent returns the browser to the RustFS login page without creating a RustFS session. The redirect discards the callback query string. RustFS still handles authorization codes and all other OIDC errors. The RustFS OIDC and login redirect routers disable Traefik access logs to keep authorization codes and state out of those logs.

### External identity providers

In the global organization, open [OIDC identity providers](https://127.0.0.1:5173/oidc-providers). Register an application with the external provider using the HTTPS callback shown in the form. Enter an immutable provider ID, display name, HTTPS discovery URL ending in `/.well-known/openid-configuration`, client ID and secret. Use comma-separated scopes including `openid`. Other audiences allow additional ID token audiences alongside this client ID.

Dynamic redirects use `HYDRA_ISSUER` and `/oidc/callback/{providerId}`. A fixed URI must match that same trusted console route. Leave the secret empty on edits to keep it. Changing the discovery URL or client ID requires a new secret. Save to update the login page immediately. Updating or removing a provider invalidates pending logins and preserves existing accounts and bindings.

| Caller or permission | REST |
| --- | --- |
| `oidc-provider:query` | `GET /v1/oidc-provider` |
| `oidc-provider:add` | `POST /v1/oidc-provider` |
| `oidc-provider:modify` | `PUT /v1/oidc-provider/{providerId}` |
| `oidc-provider:remove` | `DELETE /v1/oidc-provider/{providerId}` |
| Anonymous | `GET /v1/auth/providers`, `POST /v1/auth/providers/{providerId}/start` |
| Initiating browser | `POST /v1/auth/providers/{providerId}/callback`, `POST /v1/auth/providers/{providerId}/complete` |

The browser completes the authorization code flow with PKCE. A secure HttpOnly cookie binds the browser to a single-use Redis record for up to ten minutes. A verified `iss` and `sub` identify an existing local account. On first login the callback returns `202` with the remaining lifetime in seconds (`expiresIn`). The username form closes when that deadline passes. A conflict returns `409` and allows another attempt until expiry. Only a successful submission creates both the account and the binding. These users start without a local password, roles or organizations. Third-party groups confer no local permissions. Successful logins use the regular session and record `OIDC` in the login log.

## 领域

[返回项目说明](../README_CN.md) · [English](#domains)

- [用户认证](#用户认证)
- [任务管理](#任务管理)
- [翻译](#翻译)
- [访问管理](#访问管理)
- [监控](#监控)
- [OpenID Connect 单点登录](#openid-connect-单点登录)
- [第三方身份提供方](#第三方身份提供方)

用户、任务和翻译的 REST 与 gRPC 接口共用同一套业务逻辑。管理控制台使用 REST。

REST 错误响应遵循 [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html)，使用 `Content-Type: application/problem+json`。响应包含 `type`、`title`、`status`、`detail` 和 `instance`。匹配路由时，`type` 由路由模板和 HTTP 状态码组成（例如 `/v1/auth/login#401`）。未匹配路由时使用 `about:blank`。控制台沿用本地文案，`detail` 仅供调试，可用唯一的 `instance` URI 查找对应请求日志。gRPC 保留原生状态码。

### 用户认证

注册、登录和基于 JWT 的授权。

| 操作   | REST                     | gRPC                     |
|------|--------------------------|--------------------------|
| 注册   | `POST /v1/auth/register` | `AuthService/Register`   |
| 登录   | `POST /v1/auth/login`    | `AuthService/Login`      |
| 刷新令牌 | `POST /v1/auth/refresh` | — |
| 退出登录 | `POST /v1/auth/logout` | — |
| 检查用户名 | `GET /v1/auth/username-available` | — |
| 修改密码 | `POST /v1/me` | — |
| 个人资料与权限 | `GET/PUT /v1/me` | — |
| 切换组织 | `POST /v1/me/organization` | — |
| 获取资料 | `GET /v1/user/profile`   | `AuthService/GetProfile` |

- 密码使用 bcrypt 加密
- PostgreSQL 为用户分配自增整数 ID。API 响应和 JWT 的 `sub` 字段使用十进制字符串，例如 `"123"`。任务 ID 仍为 UUID。
- JWT 令牌支持可配置的过期时间
- 所有传输协议均有认证中间件

### 任务管理

[我的任务](https://127.0.0.1:5173/tasks) 和 [文本翻译](https://127.0.0.1:5173/translation) 页面仅显示已授权的操作。只有管理员角色默认获权，其他角色由管理员在控制台分配。REST 和 gRPC 按所选组织校验相同的权限（请求头 `X-Organization-Id` 或元数据 `x-organization-id`）。任务和翻译历史仍按用户隔离。

| 操作   | REST                         | gRPC                         | 权限 |
|------|------------------------------|------------------------------|---|
| 创建   | `POST /v1/tasks/`             | `TaskService/CreateTask`     | `task:add` |
| 分页列表 | `GET /v1/tasks/`              | `TaskService/ListTasks`      | `task:list` |
| 获取   | `GET /v1/tasks/:id`          | `TaskService/GetTask`        | `task:detail` |
| 更新   | `PUT /v1/tasks/:id`          | `TaskService/UpdateTask`     | `task:modify` |
| 状态转换 | `PATCH /v1/tasks/:id/status` | `TaskService/TransitionTask` | `task:transition` |
| 删除   | `DELETE /v1/tasks/:id`       | `TaskService/DeleteTask`     | `task:remove` |

- 状态转换：`todo` → `in_progress` → `done`（以及 `in_progress` → `todo`）
- 可按 `status` 筛选任务。`total` 表示当前用户符合条件的任务总数，不受分页影响。
- 任务绑定到已认证的用户

### 翻译

通过外部 API 进行文本翻译，支持历史记录。

| 操作 | REST                                | gRPC                                    | 权限 |
|----|-------------------------------------|-----------------------------------------|---|
| 翻译 | `POST /v1/translation/do-translate` | `Translation/Translate`                 | `translation:translate` |
| 历史 | `GET /v1/translation/history`       | `Translation/GetHistory`                | `translation:history` |

任务列表和翻译历史都支持 `limit`（默认 `10`）和 `offset`（默认 `0`），按 `created_at DESC, id DESC` 排序。翻译历史返回 `history` 和 `total`，即使当前页为空也会返回总数。

### 访问管理

| 资源 | REST |
|---|---|
| 组织 | `GET/POST/DELETE /v1/organization`, `GET/PUT /v1/organization/{id}`, `GET /v1/organization/tree`, `PATCH /v1/organization/{id}/status` |
| 角色 | `GET/POST/DELETE /v1/role`, `GET/PUT /v1/role/{id}`, `GET /v1/role/permission-options` |
| 用户 | `GET/POST/DELETE /v1/user`, `GET/PUT /v1/user/{id}` |
| 权限 | `GET /v1/permission`, `GET /v1/permission/{id}` |
| 头像 | `POST /v1/me/avatar/presign`, `POST /v1/me/avatar/confirm`, `DELETE /v1/me/avatar` |
| 组织标志 | `POST/DELETE /v1/organization/{id}/logo`, `POST /v1/organization/{id}/logo/confirm` |
| JPEG 文件 | 通过返回的 `uploadUrl` 直接向 RustFS 发送 `PUT`。旧版图片仍可通过 `GET /v1/media/{key}` 读取。 |
| 登录日志 | `GET/DELETE /v1/login-log` |

控制台将图片裁剪到 800 × 800 像素以内。服务端签发绑定 `Content-Type: image/jpeg`、字节数和 `If-None-Match: *` 的 S3 PUT 地址。浏览器携带返回的请求头直传，再把 `objectKey` 发送至确认接口。服务端检查上传者、权限、目标最新的待确认记录和 S3 HEAD 元数据，确认后仅在 PostgreSQL 中存储对象键。头像和组织标志分别使用 `me/avatar/` 和 `organization/avatar/` 前缀。持有地址的人在上传完成后即可公开读取对象。

Redis 有序集合记录签名到期时间加宽限期。清理任务启动时执行一次，之后每分钟领取到期对象，每批最多 100 个。删除前会在事务中核对数据库引用。已被引用的图片会保留，未确认、被替换和已移除的图片会批量删除。删除失败时，一分钟的领取租约到期后会重试。

启动时同步 `global`、`role_admin` 和 `admin`。临时密码会打印在启动警告中，修改密码前每次重启都会重新生成。

### 监控

| 全局组织权限 | REST |
|---|---|
| `monitor:query` | `GET /v1/monitor/overview`, `GET /v1/monitor/runtime` |
| `monitor:query` | `GET /v1/monitor/api-frequency`, `GET /v1/monitor/api-frequency/hotspots?bucketStart=<RFC3339>` |
| `monitor:visitor-history` | `GET /v1/monitor/history?hours=24` |

每次成功的 REST 登录或续期记为一次访问。Redis 按 UTC 保存最近 48 小时的计数。服务启动时和每小时第 5 分钟会把已结束小时的数据归档至 PostgreSQL。较长时间范围内的实时数据和归档数据合并为最多 12 个点。使用 `hours=0` 查看全部保留的历史记录。

请求统计覆盖连续 24 个 15 分钟时段。每个时段通过有序集合列出请求最多的 10 个路由模板。Redis Lua 脚本更新计数，并批量读取榜单中各接口的延迟分布。Redis t-digest 以毫秒为单位计算 p50、p95 和 p99。不支持 t-digest 时这些字段为 null，请求计数仍然可用。运行时面板显示 Go 堆用量、下次 GC 目标、栈内存、goroutine 数量和 Redis INFO 指标。

当时段内有 HTTP 4xx 或 5xx 响应时，`GET /v1/monitor/api-frequency` 还会返回可选的 `failures` 摘要。Redis HyperLogLog 估算返回过错误的路由模板数量，Top-K 选出最多三个高频出错接口，Count-Min Sketch 估算各接口的错误次数。监控页面单独标注这些估算值。它们随时段数据一起过期，不影响精确的请求排名、访问次数或归档总量。任一统计结构缺失时省略摘要。

### OpenID Connect 单点登录

Hydra 处理授权码流程，通过 `client_secret_post` 验证客户端。只有平台处理登录密码。下列应用接口仅通过 REST 提供。

| 调用方或权限 | REST |
|---|---|
| `oidc-client:query` | `GET /v1/oidc-client?pageToken=...`, `GET /v1/oidc-client/{clientId}` |
| `oidc-client:add` | `POST /v1/oidc-client` |
| `oidc-client:modify` | `PUT /v1/oidc-client/{clientId}` |
| `oidc-client:remove` | `DELETE /v1/oidc-client/{clientId}` |
| 匿名访问 | `POST /v1/auth/oidc/anonymous`, `POST /v1/auth/oidc/logout` |
| 已登录 | `POST /v1/me/oidc/login`, `POST /v1/me/oidc/consent`, `POST /v1/me/oidc/logout` |
| Hydra 公开接口 | `GET /.well-known/openid-configuration`, `GET /.well-known/jwks.json`, `GET /oauth2/auth`, `POST /oauth2/token`, `GET /userinfo`, `GET /oauth2/sessions/logout` |

管理接入方需要全局权限。创建时传入 `clientId`、`redirectUris` 和 `clientSecret`，更新时省略密钥可保留原值。可选的 `postLogoutRedirectUris` 定义允许的退出回调地址。更新时省略该字段可保留原配置，传入空数组可清除。只有创建和轮换时会返回新密钥。密码登录可携带 `loginChallenge` 将认证绑定到本次请求。常规登录复用平台会话。接入方可以通过 `prompt=login` 或 `max_age=0` 要求重新验证身份。

未登录用户在 `/oidc/login` 的独立表单中填写用户名和密码，已登录用户直接进入 `/oidc/consent`。取消登录或拒绝授权时，平台通过 Hydra 返回 `access_denied`。

Web 容器在单一 HTTPS 入口提供 Web、API、Hydra 和 S3 服务，无需额外子域名：纯 Nginx 模式（`web/nginx.conf`，默认端口 `5173`）为 `https://<WEB_HOST>:<WEB_PORT>/<path>`；Traefik 模式（`web/nginx.traefik.conf`，Traefik 在 `443` 端口终止 TLS 并通过内部 HTTP 转发至 `example-web:80`）为 `https://platform.<TRAEFIK_HOST>/<path>`。登录、OIDC 授权和接口请求（`/v1/`）共用同一来源，续期 Cookie 作用域保持在 `/v1/auth`。头像和 Logo 直接上传到 `<origin>/s3/...`，上传成功后再调用 API 确认；Nginx 剥离 `/s3` 并保留签名中的主机名、端口、上游桶路径和查询参数。

纯 Nginx 与内置 Traefik 模式共用 `DEV_TLS_DIR` 中的同一套证书：启动前请使用 `make dev-tls` 准备 [本地 TLS 文件](../README_CN.md#快速开始)（`dev-ca.crt`、`dev-server.crt` 与 `dev-server.key`，同时覆盖 `WEB_HOST` 与 `*.<TRAEFIK_HOST>`）。纯 Nginx 模式下由 Web Nginx 使用 `dev-server.crt` / `dev-server.key` 终止 TLS；Traefik 模式下由内置 `traefik` 使用同一套证书终止 TLS，`example-web` 仅运行内部 HTTP，RustFS 和 Go 均继续挂载 `DEV_TLS_TRUST_CERT`（默认 `dev-ca.crt`）以验证 `https://platform.<TRAEFIK_HOST>`。切换运行模式或地址后，请同步更新已配置的发现地址并重新登录。

生产环境的登录和退出回调都应使用 HTTPS。默认仅允许 `localhost`、其子域（如 `app.docker.localhost`）和回环 IP 使用 HTTP。校验依据是 URL 中的主机名，因此 `127.0.0.1.nip.io` 仍需 HTTPS。每个退出回调的协议、主机和端口都必须与某个已登记的登录回调一致。

在隔离测试环境中，如需通过内网 IP 或其他域名使用 HTTP 回调，在 `.env` 中设置 `HYDRA_DEV_MODE=true` 并运行 `make compose-up-all`。Compose 会将设置同时应用到 Hydra 和 Go 服务。Web 签发地址继续使用 HTTPS。接入方表单从 `GET /v1/oidc-client` 读取 `devMode`。若单独部署 Hydra，需确保其 `--dev` 参数与服务端设置一致。开发模式会放宽多项安全检查，HTTP 可能暴露授权码。切回普通模式前，先将非回环 HTTP 回调改为 HTTPS，再把开关设为 `false` 并重新执行同一命令。

按实际使用的控制台入口选择回调地址。以下示例使用 `TRAEFIK_HOST=docker.localhost`。

| 控制台 | 登录回调 | 退出回调 |
| --- | --- | --- |
| [直连](http://127.0.0.1:9001/rustfs/console/) | `http://127.0.0.1:9001/rustfs/admin/v3/oidc/callback/platform` | `http://127.0.0.1:9001/rustfs/console/auth/login` |
| [Traefik](https://rustfs.docker.localhost/) | `https://rustfs.docker.localhost/rustfs/admin/v3/oidc/callback/platform` | `https://rustfs.docker.localhost/rustfs/console/auth/login` |

1. 在全局组织打开 [OIDC 接入方](https://127.0.0.1:5173/oidc-clients)（纯 Nginx 模式为 `https://<WEB_HOST>:<WEB_PORT>/oidc-clients`，Traefik 模式为 `https://platform.docker.localhost/oidc-clients`），注册 `rustfs`，按实际使用的控制台入口精确填写登录和退出回调地址，并复制生成的密钥。
2. 在 RustFS 控制台打开 **OIDC Settings → Add Provider**。提供方 ID 填 `platform`，名称填 `Go Clean`，客户端 ID 填 `rustfs`，粘贴密钥。发现地址填 `https://<WEB_HOST>:<WEB_PORT>/.well-known/openid-configuration`（纯 Nginx 模式需使用非回环宿主机 IP）或 `https://platform.<TRAEFIK_HOST>/.well-known/openid-configuration`（Traefik 模式），作用域填 `openid,profile,groups`，策略声明填 `groups`，用户名声明填 `preferred_username`。
3. 通过 `127.0.0.1` 直连或同时使用两个入口时，在 RustFS 中先清空 **Redirect URI**，再开启 **Use Dynamic Redirect URI**。RustFS 1.0.7 不允许将回环地址设为静态回调，且已保存的静态地址优先于动态回调。仅使用 HTTPS 控制台时，可以关闭动态回调并填写已登记的登录回调地址。
4. 校验并保存，执行 `make restart-rustfs`，退出 RustFS 后选择 **Login with Go Clean**。提供方配置保存在 RustFS 数据卷中，Hydra 在共用的 PostgreSQL 实例中使用独立的 `hydra` 数据库和 `hydra` 账号保存接入方信息。退出平台不会结束已有的 RustFS 会话。

通过 Traefik 访问时，拒绝授权会返回 RustFS 登录页，不会创建 RustFS 会话。重定向会丢弃回调的查询参数。授权码和其他 OIDC 错误仍由 RustFS 处理。RustFS 的 OIDC 路由和登录重定向路由关闭了 Traefik 访问日志，避免记录授权码和状态参数。

### 第三方身份提供方

在全局组织中打开 [OIDC 身份提供方](https://127.0.0.1:5173/oidc-providers)。使用页面显示的 HTTPS 回调地址在第三方注册应用。填写保存后不可更改的提供方 ID、显示名称、以 `/.well-known/openid-configuration` 结尾的 HTTPS 配置地址、客户端 ID 和密钥。授权范围用英文逗号分隔，必须包含 `openid`。其他受众用于允许 ID 令牌在当前客户端 ID 之外携带指定的附加受众。

动态回调使用 `HYDRA_ISSUER` 加上 `/oidc/callback/{providerId}` 生成地址。固定地址必须与同一受信任的控制台回调地址一致。编辑时密钥留空可保留原值，变更配置地址或客户端 ID 时需要重新填写密钥。保存后登录入口立即更新。修改或删除提供方会使未完成的登录失效，已有账号及绑定关系会保留。

| 调用方或权限 | REST |
| --- | --- |
| `oidc-provider:query` | `GET /v1/oidc-provider` |
| `oidc-provider:add` | `POST /v1/oidc-provider` |
| `oidc-provider:modify` | `PUT /v1/oidc-provider/{providerId}` |
| `oidc-provider:remove` | `DELETE /v1/oidc-provider/{providerId}` |
| 匿名用户 | `GET /v1/auth/providers`, `POST /v1/auth/providers/{providerId}/start` |
| 发起登录的浏览器 | `POST /v1/auth/providers/{providerId}/callback`, `POST /v1/auth/providers/{providerId}/complete` |

浏览器使用带 PKCE 的授权码流程。安全的 HttpOnly Cookie 将浏览器与 Redis 中的一次性记录绑定，有效期最长十分钟。系统通过验证后的 `iss` 和 `sub` 识别本地账号。首次登录时回调返回 `202` 和剩余有效秒数（`expiresIn`），到期后自动关闭用户名表单。重名返回 `409`，用户可在到期前重试。提交成功后，系统才会在同一事务中创建账号和绑定关系。新账号没有本地密码、角色或组织，第三方分组不会授予本地权限。登录成功后沿用现有会话机制，登录日志记录为 `OIDC`。
