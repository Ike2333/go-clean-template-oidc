![Go Clean Template](docs/img/logo.svg)

# Go 整洁模板

[English](README.md)

golang服务的整洁架构模板

[![Release](https://img.shields.io/github/v/release/evrone/go-clean-template.svg)](https://github.com/evrone/go-clean-template/releases/)
[![License](https://img.shields.io/badge/License-MIT-success)](https://github.com/evrone/go-clean-template/blob/master/LICENSE)
[![codecov](https://codecov.io/gh/evrone/go-clean-template/branch/master/graph/badge.svg?token=XE3E0X3EVQ)](https://codecov.io/gh/evrone/go-clean-template)

[![Web Framework](https://img.shields.io/badge/Gin-Web%20Framework-blue)](https://github.com/gin-gonic/gin)
[![API Documentation](https://img.shields.io/badge/Swagger-API%20Documentation-blue)](https://github.com/swaggo/swag)
[![Validation](https://img.shields.io/badge/Validator-Data%20Integrity-blue)](https://github.com/go-playground/validator)
[![JSON Handling](https://img.shields.io/badge/Go--JSON-Fast%20Serialization-blue)](https://github.com/goccy/go-json)
[![ORM](https://img.shields.io/badge/GORM-ORM-blue)](https://gorm.io/)
[![Logging](https://img.shields.io/badge/ZeroLog-Structured%20Logging-blue)](https://github.com/rs/zerolog)
[![Metrics](https://img.shields.io/badge/Prometheus-Metrics%20Integration-blue)](https://github.com/prometheus/client_golang)
[![Tracing](https://img.shields.io/badge/OpenTelemetry-Distributed%20Tracing-blue)](https://opentelemetry.io/)
[![Testing](https://img.shields.io/badge/Testify-Testing%20Framework-blue)](https://github.com/stretchr/testify)
[![Mocking](https://img.shields.io/badge/Mock-Mocking%20Library-blue)](https://go.uber.org/mock)

## 综述

模板的目的为了展示：

- 如何组织项目，以防止项目演化成难以维护的代码
- 在哪里处理业务逻辑，以维护代码的独立、清晰和可扩展
- 当微服务增长时，不要失去控制

使用了 Robert Martin 的原则

[Go 整洁模板](https://evrone.com/go-clean-template?utm_source=github&utm_campaign=go-clean-template) 由
[Evrone](https://evrone.com/?utm_source=github&utm_campaign=go-clean-template) 创建和提供支持.

服务提供 REST 和 gRPC 两种接口。

- gRPC（基于 protobuf 的 [gRPC](https://grpc.io/) 框架）
- REST API（基于 [Gin](https://github.com/gin-gonic/gin) 框架）

服务包含以下领域。

- **用户认证** — 注册、登录、基于 JWT 的授权
- **任务管理** — CRUD 操作，支持状态转换（todo、in_progress、done）
- **翻译** — 文本翻译与历史记录
- **访问管理** — RBAC, REST
- **监控** — 登录与续期次数、请求频率、延迟和运行时指标
- **OpenID Connect 单点登录** — Ory Hydra 接入方管理和浏览器登录
- **第三方身份提供方** — 配置第三方 OIDC 登录和首次账号绑定

## 内容

- [领域](#领域)
  - [访问管理](#访问管理)
  - [监控](#监控)
  - [OpenID Connect 单点登录](#openid-connect-单点登录)
  - [第三方身份提供方](#第三方身份提供方)
- [快速开始](#快速开始)
- [可观测性](#可观测性)
- [工程架构](#工程架构)
- [依赖注入](#依赖注入)
- [整洁架构](#整洁架构)

## 领域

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

[我的任务](https://web.127.0.0.1.nip.io:5173/tasks) 和 [文本翻译](https://web.127.0.0.1.nip.io:5173/translation) 页面仅显示已授权的操作。只有管理员角色默认获权，其他角色由管理员在控制台分配。REST 和 gRPC 按所选组织校验相同的权限（请求头 `X-Organization-Id` 或元数据 `x-organization-id`）。任务和翻译历史仍按用户隔离。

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

Web 容器通过 `web/nginx.conf` 在 HTTPS 端口 `5173` 上提供 Web、API 和 S3 三个子域的服务。完整环境不占用宿主机 `80` 端口。登录与 OIDC 授权使用 Web 域名。浏览器通过 `https://api.127.0.0.1.nip.io:5173/v1` 请求接口，续期 Cookie 仅发往 API 主机。头像和 Logo 直接上传到 `https://s3.127.0.0.1.nip.io:5173`，上传成功后再调用 API 确认。代理保留签名中的主机名、端口、路径和查询参数。

`make compose-up`、`make compose-up-dev`、`make run`、`make compose-up-all` 和 `make compose-up-integration-test` 均会自动执行 `make dev-tls`。首次运行需要 OpenSSL，脚本在 `.local-tls/` 中生成本机证书并删除 CA 私钥。请只在本地开发环境信任自己生成的 `.local-tls/dev-ca.crt`。旧版 `.env` 若显式指定了证书目录、签发地址或上传地址，请按 `.env.example` 更新。切换域名后请重新登录并更新已配置的 OIDC 发现地址。

如果启用了 Traefik，请将下面的 RustFS 控制台、登录回调和退出回调中的 `https://127.0.0.1.nip.io:9001` 都换成 `https://rustfs.docker.localhost`。发现地址继续使用 Web 子域。

1. 在全局组织打开 [OIDC 接入方](https://web.127.0.0.1.nip.io:5173/oidc-clients)，注册 `rustfs`，设置回调地址 `https://127.0.0.1.nip.io:9001/rustfs/admin/v3/oidc/callback/platform` ，退出回调地址填 `https://127.0.0.1.nip.io:9001/rustfs/console/auth/login`并复制生成的密钥。
2. 在 [RustFS 控制台](https://127.0.0.1.nip.io:9001) 打开 **OIDC Settings → Add Provider**。提供方 ID 填 `platform`，名称填 `Go Clean`，客户端 ID 填 `rustfs`，粘贴密钥。发现地址填 `https://web.127.0.0.1.nip.io:5173/.well-known/openid-configuration`，使用已注册的静态回调地址，作用域填 `openid,profile,groups`，策略声明填 `groups`，用户名声明填 `preferred_username`。
3. 校验并保存，执行 `make restart-rustfs`，退出 RustFS 后选择 **Login with Go Clean**。提供方配置保存在 RustFS 数据卷中，Hydra 在共用的 PostgreSQL 实例中使用独立的 `hydra` 数据库和 `hydra` 账号保存接入方信息。退出平台不会结束已有的 RustFS 会话。

### 第三方身份提供方

在全局组织中打开 [OIDC 身份提供方](https://web.127.0.0.1.nip.io:5173/oidc-providers)。使用页面显示的 HTTPS 回调地址在第三方注册应用。填写保存后不可更改的提供方 ID、显示名称、以 `/.well-known/openid-configuration` 结尾的 HTTPS 配置地址、客户端 ID 和密钥。授权范围用英文逗号分隔，必须包含 `openid`。其他受众用于允许 ID 令牌在当前客户端 ID 之外携带指定的附加受众。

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

## 快速开始

### 本地开发

在 WSL2 中通过 Docker 运行 PostgreSQL、Redis、RustFS 和 Hydra，在 Windows 上运行 Go 和 Vite。`make compose-up-dev` 会停止同项目的 `app` 和 `web` 容器，释放本地端口，并复用原有数据卷。只需 PostgreSQL、Redis 和 RustFS 时仍可使用 `make compose-up`。

```sh
# WSL2
make compose-up-dev
# Windows, terminal 1
make migrate-dry-run  # Optional preview
make migrate
make run
# Windows, terminal 2
cd web
bun install --frozen-lockfile
bun run dev
```

在 Windows 中信任本机生成的 `.local-tls/dev-ca.crt` 后，访问 [本地控制台](https://web.127.0.0.1.nip.io:5173)。Vite 默认通过回环地址连接三个上游。若地址不同，在 `web/.env.local` 中覆盖以下值并重启 Vite。

```dotenv
BACKEND_URL=http://127.0.0.1:8080
RUSTFS_API_URL=https://127.0.0.1:9000
HYDRA_PUBLIC_URL=https://127.0.0.1:4444
```

Vite 保留 API 和 S3 子域，只将 OIDC 公开协议请求转发给 Hydra。Go 仍需直接访问数据库、Redis、RustFS 和 Hydra Admin（`http://127.0.0.1:4445`）。`docker-compose-dev.yml` 让 RustFS 在容器网络内通过签发者域名连接 Hydra，无需回连 Windows。切回完整 Docker 环境前，先停止 Windows 上的 Go 和 Vite，再运行 `make compose-up-all`。

### 集成测试（可在 CI 中运行）

测试容器使用开发 CA，通过 Docker 网络直接向 `https://rustfs:9000` 上传文件。此命令只启动测试容器及其依赖服务。

```sh
# DB, app + migrations, integration tests
make compose-up-integration-test
```

### 包含反向代理的完整 Docker 环境

**升级旧数据库前**，先停止 Hydra 服务，保留旧 `hydra-db` 实例及其数据卷，备份两个数据库。新数据卷会自动执行 `scripts/init-hydra.sql`。已有业务卷需先用管理员账号通过 `psql` 执行同一脚本，环境变量 `HYDRA_DB_PASSWORD` 需与 Hydra 配置一致。将旧库的 `pg_dump -Fc` 备份通过 `pg_restore --no-owner --role=hydra` 恢复到新的空 `hydra` 库中。核对数据和签名密钥后再停旧实例。升级时请注意，`make compose-up-all` 会清理不在配置中的容器。

```sh
make compose-up-all
```

- [管理控制台](https://web.127.0.0.1.nip.io:5173)。使用 `admin` 和应用日志中的临时密码登录后修改密码。
  控制台默认使用简体中文。点击登录页右上角或控制台搜索框右侧的地球图标，在下拉菜单中选择 **中文** 或 **English**。点击地球图标右侧的按钮可切换深色和浅色模式。浏览器会记住当前站点的这两项偏好。
- REST API:
  - http://127.0.0.1:8080/healthz
  - https://api.127.0.0.1.nip.io:5173/healthz
  - https://api.127.0.0.1.nip.io:5173/metrics
  - https://api.127.0.0.1.nip.io:5173/swagger/index.html
- gRPC:
  - URL: `tcp://127.0.0.1:8081`
  - [v1/auth.proto](docs/proto/v1/auth.proto)
  - [v1/task.proto](docs/proto/v1/task.proto)
  - [v1/translation.history.proto](docs/proto/v1/translation.history.proto)
- [RustFS 控制台](https://127.0.0.1.nip.io:9001) 和 S3 服务 `https://s3.127.0.0.1.nip.io:5173`
- Redis 位于 `127.0.0.1:6379`
- PostgreSQL:
  - `postgres://user:myAwEsOm3pa55@w0rd@127.0.0.1:5432/db`
- Jaeger (链路追踪 UI):
  - http://127.0.0.1:16686

**可选的 Traefik 代理**。在 `.env` 中设置 `TRAEFIK_ENABLED=true` 并运行 `make compose-up-all`，即可使用 [Jaeger](https://jaeger.docker.localhost/) 和 [RustFS](https://rustfs.docker.localhost/)。该模式不再发布宿主机的 `16686`、`9000` 和 `9001` 端口。Web、API、S3 和 OTLP 地址保持不变。

`docker-compose-traefik.yml` 使用现有 `proxy` 网络、Docker 提供程序和 `websecure` 入口。给 Traefik 配置覆盖两个域名的 HTTPS 证书，将项目的 `dev-ca.crt` 挂载或复制到 Traefik 的 `/certs/gct-upstream-ca.crt`。将下面的配置合并到 Traefik 文件提供程序的动态配置中，更新项目开发 CA 后同步刷新该文件。仅在 `TRAEFIK_LOCAL_CIDRS` 中加入 Traefik 实际看到的本机来源地址，例如 Docker 网关的 `/32` 地址。

```yaml
http:
  serversTransports:
    gct-rustfs:
      serverName: rustfs
      rootCAs:
        - /certs/gct-upstream-ca.crt
```

## 可观测性

分布式链路追踪由 [OpenTelemetry](https://opentelemetry.io/) 提供。Span 通过 OTLP/gRPC 导出到收集器 —— docker 栈中为
[Jaeger](https://www.jaegertracing.io/)。

- **上下文传播** —— REST 使用 [otelgin](https://github.com/open-telemetry/opentelemetry-go-contrib/tree/main/instrumentation/github.com/gin-gonic/gin/otelgin) 中间件，gRPC 使用 [otelgrpc](https://github.com/open-telemetry/opentelemetry-go-contrib) 统计处理器，两者都传递 W3C `traceparent` 和 `baggage`。
- **已插桩的层** —— use case 与 repository 都被包裹在链路追踪装饰器中（`*/tracing.go`），因此一条链路能展示完整路径：
  controller → usecase → repo / webapi。
- **禁用时为 No-op** —— 当 `TRACING_ENABLED=false` 时会安装 no-op tracer provider，因此插桩代码可无条件执行且无额外开销。
- **采样** —— `TRACING_SAMPLE_RATE` 为 parent-based 比例。本地使用 `1.0`；生产环境请调低（`0.1` / `0.01`）。
- 内部路由（`/healthz`、`/metrics`、`/swagger`）不参与链路追踪 —— 仅对带版本的 API 分组插桩。

配置（见 [.env.example](.env.example)）：

| 变量                     | 默认值             | 说明                        |
|-------------------------|--------------------|-----------------------------|
| `TRACING_ENABLED`       | `false`            | 启用 OpenTelemetry 链路追踪 |
| `TRACING_OTLP_ENDPOINT` | `localhost:4317`   | OTLP/gRPC 收集器地址        |
| `TRACING_OTLP_INSECURE` | `true`             | 关闭 OTLP 导出器的 TLS      |
| `TRACING_SAMPLE_RATE`   | `0.1`              | parent-based 采样比例       |

## 工程架构

### `cmd/app/main.go`

配置和日志能力初始化。主要的功能在 `internal/app/app.go`

### `cmd/migration/main.go`

独立的 [Goose](https://github.com/pressly/goose) 程序将 `internal/repo/persistent/migration/` 中内嵌的 SQL 应用到 `PG_URL` 指向的数据库。完整 Compose 环境会等待一次性 `migration` 服务成功退出后再启动 `app`。本地开发时，在首次启动及新增迁移后执行 `make migrate`。使用以下命令可单独构建可执行文件到 `bin/`。

```sh
make build-migration
```

执行 `make migrate-dry-run` 可预览 `PG_URL` 对应数据库的待执行迁移。独立程序支持 `--dry-run`。程序通过只读事务查询版本历史，将待执行的 SQL、事务边界和 Goose 版本更新语句输出到标准输出。空库不会创建任何表，已是最新版本时输出 `-- No pending migrations.`。预览基于查询时的版本，PostgreSQL 不会执行或校验迁移 SQL。

```sh
make migrate-dry-run
# With PG_URL set and the executable already built
./bin/migration --dry-run
```

升级前请备份现有数据库。版本 1 会创建缺失的表和索引，保留原有 GORM 表中的数据。每次执行使用 PostgreSQL 咨询锁，并将已应用的版本记录到 `goose_db_version`。变更表结构时新增带版本号的 SQL 文件，并同步更新 GORM 模型。已执行的迁移文件保持不变。Hydra 仍独立迁移。

### `config`

`REDIS_ADDR` 默认为 `127.0.0.1:6379`。启用认证时设置 `REDIS_PASSWORD`。`REDIS_CACHE_TTL` 默认为 `5m`，必须为正值。

用例调用 `internal/cache` 中的 Redis 装饰器。缓存未命中时从 PostgreSQL 加载，写入后切换缓存版本。任务和翻译按用户分页缓存。权限、成员关系和用户列表共用一个版本。授权变更在事务锁内查库校验，并在提交前写入 Redis 失效标记。密码和会话有效性始终直接查询 PostgreSQL。

Redis 键直接使用 `APP_NAME` 的值作为前缀，默认为 `go-clean-template`。切换名称前先停掉旧的写入实例，将仍有效的监控键和待处理的媒体队列键复制到新前缀，并保留原过期时间。普通缓存按需重新加载。Redis 布隆索引不完整时，服务从 PostgreSQL 流式读取用户名并写入 `<APP_NAME>:username-bloom:v2:`（`BF.RESERVE`、`BF.ADD`、`BF.EXISTS`）。

注册和管理员创建用户都会更新当前代过滤器。只有索引就绪且明确未命中时才跳过 SQL。可能命中、过滤器缺失或为空、Redis 异常时，服务会通过数据库索引确认。删除用户时保留过滤器，并发注册由数据库唯一索引保证一致性。

| 配置项 | 默认值 | 用途 |
|---|---|---|
| `USERNAME_BLOOM_EXPECTED_INSERTIONS` | `100000000` | 每代的初始容量。Redis 在创建该代过滤器时分配内存。 |
| `USERNAME_BLOOM_FPP` | `0.001` | 每代过滤器的目标误判率。 |
| `USERNAME_BLOOM_MAX_GENERATIONS` | `64` | 最后一代写满后由 Redis 在内部扩容。 |
| `TRAEFIK_ENABLED` | `false` | 使用外部 Traefik 代理 Jaeger 和 RustFS 控制台。 |
| `TRAEFIK_LOCAL_CIDRS` | `127.0.0.1/32,::1/128` | 可以访问这两个控制台的来源地址。 |
| `DEV_TLS_DIR` | `./.local-tls` | 包含 `dev-ca.crt`、`dev-server.crt` 和 `dev-server.key` 的目录。 |
| `HYDRA_ADMIN_URL` | `http://127.0.0.1:4445` | 私有管理接口，Compose 内部使用 `http://hydra:4445`。 |
| `VITE_API_BASE_URL` | `https://api.127.0.0.1.nip.io:5173` | 构建 Docker 前端镜像时使用的 API 源地址。 |
| `HYDRA_ISSUER` | `https://web.127.0.0.1.nip.io:5173` | 对外 HTTPS 源地址，结尾不带斜杠。 |
| `HYDRA_DB_PASSWORD` | `hydra-dev-only` | 开发环境的 PostgreSQL 密码，请替换成适合放入 URL 的随机值。 |
| `HYDRA_SYSTEM_SECRET` | `local-development-only-replace-before-use` | 部署前请替换为持久保管的随机密钥。 |
| `OIDC_REMEMBER_FOR` | `8h` | Hydra 登录及记住授权的时长。 |
| `OIDC_PROVIDER_KEY` | 空 | 用于加密提供方密钥。生产环境请在首次保存前配置独立、稳定的随机密钥。留空时从 `JWT_SECRET` 派生。更换加密密钥后需要重新填写客户端密钥。 |
| `OIDC_ROLE_GROUP_MAPPINGS` | `role_admin=consoleAdmin` | 将启用的全局角色映射到分组，例如 `role_admin=consoleAdmin;viewer=readonly`。 |
| `OIDC_DEFAULT_GROUPS` | 空 | 其他用户的默认分组。设为 `readonly` 时也会覆盖自行注册的账号。 |
| `S3_ENDPOINT` | `https://127.0.0.1:9000` | 宿主机上的 Go 服务访问的 S3 地址。应用容器使用 `https://rustfs:9000`。 |
| `S3_PRESIGN_ENDPOINT` | `https://s3.127.0.0.1.nip.io:5173` | 浏览器使用的签名及公开读取地址。`make run` 和完整 Docker 环境默认走 S3 子域。 |
| `S3_REGION` | `us-east-1` | 签名区域。 |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | `admin` / `password` | 本地 RustFS 凭据，部署前请更换。 |
| `S3_BUCKET` | `bms` | 使用专用存储桶。启动时会创建缺失的桶，并设置公开读取策略和 CORS 规则。 |
| `S3_CORS_ALLOWED_ORIGINS` | `localhost`、`127.0.0.1` 的 HTTP/HTTPS 5173 端口 | 还包括 `https://web.127.0.0.1.nip.io:5173`。 |
| `S3_AVATAR_PRESIGN_TTL` / `S3_LOGO_PRESIGN_TTL` | `5m` / `10m` | 头像与组织标志签名有效期。 |
| `S3_UPLOAD_CLEANUP_GRACE` | `1m` | 签名到期后额外等待确认的时间。 |
| `S3_MAX_UPLOAD_SIZE` | `1048576` | 单次上传的字节数上限。 |

`JWT_TOKEN_EXPIRY` 默认为 15m。REST 轮换 Secure HttpOnly 刷新 Cookie，滑动有效期 7 天，最长 30 天。请使用 HTTPS 或 localhost。

Google 翻译使用 `TRANSLATION_PROXY`，默认值为 `http://127.0.0.1:7897`。在 Docker 中请指定应用容器可访问的代理地址。

12-Factor推荐将应用的配置存储于 环境变量 中（ `env vars`, `env` ）。环境变量可以非常方便地在不同的部署间做修改，却不动一行代码；
与配置文件不同，不小心把它们签入代码库的概率微乎其微；与一些传统的解决配置问题的机制（比如 Java 的属性配置文件）相比，
环境变量与语言和系统无关。

設定：[config.go](config/config.go)

例如：[.env.example](.env.example)

[docker-compose.yml](docker-compose.yml) 使用 `env` 變數來配置服務。

### `docs`

Swagger 文档。由  [swag](https://github.com/swaggo/swag) 库自动生成
你不需要自己修改任何内容

#### `docs/proto`

Protobuf 文件。它们用于为 gRPC 服务生成 Go 代码。
这些 proto 文件也用于生成 gRPC 服务的文档。
您不需要自己修改任何内容。

### `integration-test`

集成测试
它会在应用容器旁启动独立的容器

### `internal/app`

这里只有通常只有一个 _Run_ 函数在 `app.go` 文件种。它是 _main_ 函数的延续

主要的对象在这里生成
依赖注入通过 "New ..." 构造 (阅读依赖注入)，这个技术允许使用[依赖注入](#依赖注入)的原则进行分层，使得业务逻辑独立于其他层。

接下来，我们启动服务器并阻塞等待_select_ 中的信号正常完成。

如果 `app.go`的规模增长了，你可以将它拆分为多个文件.

对于大量的依赖，可以使用[wire](https://github.com/google/wire)

数据库结构就绪后，应用负责初始化权限目录和管理员账号。只有独立迁移程序负责修改表结构。

### `internal/controller`

控制器层负责处理 REST 和 gRPC 请求。

- gRPC（基于 protobuf 的 [gRPC](https://grpc.io/) 框架）
- REST API（基于 [Gin](https://github.com/gin-gonic/gin) 框架）

服务器路由器以相同的风格编写：

- 处理程序按应用领域分组（基于共同的基础）
- 为每个组创建自己的路由器结构，其方法处理路径
- 业务逻辑的结构被注入到路由器结构中，处理程序将调用它

#### `internal/controller/grpc`

简单的 gRPC 版本控制。  
对于 v2，我们需要添加 `grpc/v2` 文件夹，内容相同。  
还需要将 `v2` 文件夹添加到 `docs/proto` 中的 proto 文件中。  
并在文件 `internal/controller/grpc/router.go` 中添加以下行：

```go
{
    v1.NewAuthRoutes(app, u, l)
    v1.NewTaskRoutes(app, tk, l)
    v1.NewTranslationRoutes(app, t, l)
}

{
    v2.NewAuthRoutes(app, u, l)
    v2.NewTaskRoutes(app, tk, l)
    v2.NewTranslationRoutes(app, t, l)
}

reflection.Register(app)
```

#### `internal/controller/restapi`

简单的 REST 版本控制
对于v2版本，我们需要添加`restapi/v2`文件夹，内容相同
在文件 `internal/controller/restapi/router.go` 中添加以下行：

```go
apiV1Group := app.Group("/v1")
{
	v1.NewRoutes(apiV1Group, t, u, tk, jwtManager, l)
}
apiV2Group := app.Group("/v2")
{
	v2.NewRoutes(apiV2Group, t, u, tk, jwtManager, l)
}
```

除了 [Gin](https://github.com/gin-gonic/gin)，您可以使用任何其他 http 框架。
在 `router.go` 及以上的处理程序方法中，可以使用[swag](https://github.com/swaggo/swag) swagger 通过注释生成swagger文档.

### `internal/entity`

业务逻辑实体（模型）可用于任何层.
这里包括一些方法，例如：参数检验.

### `internal/usecase`

业务逻辑.

- 方法按应用领域分组（在共同的基础上）
- 每个组都有自己的结构
- 一个文件对应一个结构
  Repositories、webapi 等业务逻辑结构被注入到业务逻辑结构中
  (阅读 [依赖注入](#dependency-injection)).

#### `internal/repo/persistent`

是持久化存储的业务逻辑逻辑抽象,如数据库.

#### `internal/repo/webapi`

是webapi业务逻辑使用的抽象.
例如，它可能是业务逻辑通过 REST API 访问的另一个微服务。
包名称根据业务的实际用途进行命名

`internal/repo/webapi/hydra` 适配 Hydra 私有接口。`internal/usecase/oidc` 校验请求并构建身份声明。

`internal/usecase/federation` 负责编排外部登录。`internal/repo/webapi/federation` 负责发现服务和验证令牌，`internal/repo/persistent/federation` 存储提供方配置，`internal/cache` 存储临时登录状态。

### `pkg/tracing`

OpenTelemetry 配置：装配一个全局 `TracerProvider`，使用 OTLP/gRPC 导出器以及 W3C trace-context + baggage 传播器。
当链路追踪被禁用时会安装 no-op provider，因此插桩代码可无条件执行。参见 [可观测性](#可观测性)。

## 依赖注入

为了去除业务逻辑对外部包的依赖，使用了依赖注入.
例如，通过New构造函数，我们将依赖注入到业务逻辑的结构中.
这使得业务逻辑独立（且可移植）
我们可以覆盖接口的实现，而无需更改 `usecase` 包.

它还将允许我们自动生成相关mock（例如使用 [go.uber.org/mock](https://go.uber.org/mock)），以便进行单元测试.
> 我们不依赖于特定的实现，以便始终能够将一个组件更改为另一个组件
> 如果新组件实现了接口，则业务逻辑无需更改。

```go
package usecase

import (
// Nothing!
)

type Repository interface {
	Get()
}

type UseCase struct {
	repo Repository
}

func New(r Repository) *UseCase {
	return &UseCase{
		repo: r,
	}
}

func (uc *UseCase) Do() {
	uc.repo.Get()
}
```

## 整洁架构

### 关键的观点

在编写完大部分代码后，程序员会意识到应用程序的最佳架构

> 一个好的架构允许尽可能晚地做出决策

### 主要原则

依赖倒置的原理（与 SOLID 相同）
依赖的方向是从外层到内层。
因此，业务逻辑和实体可以保持独立于系统的其他部分。
因此，应用程序分为 2 层，内部和外部：

1. **业务逻辑**（Go标准库）
2. **工具**（数据库、服务器、任何其他包和框架）

```mermaid
flowchart LR
    REST["REST (Gin)"] --> UC
    GRPC["gRPC"] --> UC
    subgraph Core["Business logic"]
        UC["Use cases"] --> Entities
        UC --> Ports["Repository interfaces"]
    end
    PG["PostgreSQL (GORM)"] -. implements .-> Ports
    API["Translation API client"] -. implements .-> Ports
```

**带有业务逻辑的内层**应该是干净的，它应该有如下特征：

- 没有从外层导入的包
- 仅使用标准库的功能
- 通过接口调用外层(!)

业务逻辑对 数据存储 或特定的 Web API 是无感知的.
业务逻辑用抽象接口处理 数据库或 web API。
**外层**有其他限制：

- 该层的所有组件都不知道彼此的存在。如何进行组件间的调用呢? 只能通过业务逻辑的内层间接调用
- 所有对内层的调用都是通过接口进行的(!)
- 为了便捷地进行业务数据传输，数据格式得进行标标准化（`internal/entity`）。

例如，您需要从 HTTP（控制器）访问数据库
HTTP 和数据库都在外层，这意味着他们彼此无法感知
它们之间的通信是通过`usecase`（业务逻辑）进行的：

```
    HTTP > usecase
           usecase > repository (Postgres)
           usecase < repository (Postgres)
    HTTP < usecase
```

符号 > 和 < 通过接口显示层边界的交集
如图所示

```mermaid
sequenceDiagram
    participant REST as REST controller
    participant Tasks as Task use case
    participant Repo as Task repository
    participant DB as PostgreSQL
    REST->>Tasks: Get(ctx, userID, taskID)
    Tasks->>Repo: GetByID(ctx, userID, taskID)
    Repo->>DB: Query task by ID
    DB-->>Repo: Task row
    Repo-->>Tasks: entity.Task
    Tasks-->>REST: entity.Task
```

更加复杂的业务逻辑

```
    HTTP > usecase
           usecase > repository
           usecase < repository
           usecase > webapi
           usecase < webapi
           usecase > repository
           usecase < repository
    HTTP < usecase
```

### 层

![Example](docs/img/layers-2.png)

### 整洁的架构相关术语

- **ENTITY**是业务逻辑运行的结构。
  它们位于`internal/entity`文件夹中。
  在 MVC 术语中，实体是models

- **Use Cases** 业务逻辑位于 `internal/usecase` 中
  与业务逻辑直接交互的层通常称为_infrastructure_ 层
  这些可以是存储库 `internal/repo/persistent`、外部 webapi `internal/repo/webapi`、任何包和其他微服务。
  在模板中，_infrastructure_ 包位于 `internal/repo` 中

您可以根据需要决定你要调用的入口点，包括：

- controller
- delivery
- transport
- gateways
- entrypoints
- primary
- input

### 附加层

[整洁架构](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html) 的经典版本是为构建大型单体应用程序而设计的，有
4 层

原版中，外层多分为两层，也使用依赖倒置原理
彼此（向内）通过接口进行通信

在复杂逻辑的情况下，内层也分为两层（通过接口进行分层）
_______________________________
复杂的工具可以通过分层设计。切记只有在你有需要的时候菜进行分层

### 替代品

除了整洁的架构, _Onion architecture_ 和 _Hexagonal_ (接口适配层) 一样能达到目的，他们都符合依赖倒置的原则
这三种模式都非常接近，不同的知识术语不同

## 相似的工程

- [https://github.com/bxcodec/go-clean-arch](https://github.com/bxcodec/go-clean-arch)
- [https://github.com/zhashkevych/courses-backend](https://github.com/zhashkevych/courses-backend)

## 可能有用的链接

- [The Clean Architecture article](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html)
- [Twelve factors](https://12factor.net/ru/)
