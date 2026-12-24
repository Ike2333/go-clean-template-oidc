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

- [**用户认证**](docs/domains.md#用户认证) — 注册、登录、基于 JWT 的授权
- [**任务管理**](docs/domains.md#任务管理) — CRUD 操作，支持状态转换（todo、in_progress、done）
- [**翻译**](docs/domains.md#翻译) — 文本翻译与历史记录
- [**访问管理**](docs/domains.md#访问管理) — RBAC, REST
- [**监控**](docs/domains.md#监控) — 登录与续期次数、请求频率、延迟和运行时指标
- [**OpenID Connect 单点登录**](docs/domains.md#openid-connect-单点登录) — Ory Hydra 接入方管理和浏览器登录
- [**第三方身份提供方**](docs/domains.md#第三方身份提供方) — 配置第三方 OIDC 登录和首次账号绑定

## 内容

- [领域](docs/domains.md#领域)
- [快速开始](#快速开始)
- [可观测性](#可观测性)
- [工程架构](#工程架构)
- [依赖注入](#依赖注入)
- [整洁架构](#整洁架构)

## 快速开始

### 前置条件

- Docker Desktop 或 Docker Engine，配备 Docker Compose v2 或更高版本
- Linux 或 WSL2，已安装 Git、Bash、GNU Make、curl 和 [OpenSSL 3](https://docs.openssl.org/3.0/man1/openssl-req/)

启动 Docker 后，使用有权访问 Docker 的用户，在同一终端中依次执行以下三步。示例使用本地开发凭据和全新数据库。已有数据库请先阅读[数据库升级与服务地址](#数据库升级与服务地址)。

### 1. 拉取代码库

```sh
git clone https://github.com/Ike2333/go-clean-template.git
cd go-clean-template
cp .env.example .env
```

`.env` 默认使用 `DEV_TLS_DIR=./.local-tls`，通过单一 HTTPS 入口 `https://${WEB_HOST}:${WEB_PORT}`（默认 `https://127.0.0.1:5173`）按路径转发 Web（`/`）、REST API（`/v1/`、`/healthz`、`/metrics`、`/swagger/`）、Hydra OIDC（`/.well-known/`、`/oauth2/`、`/userinfo`、`/credentials`）与 S3（`/s3/`）。

如果无法访问 [Go 默认模块代理](https://go.dev/ref/mod#environment-variables)，可在构建前修改 `.env` 中的 `GOPROXY`，例如 `GOPROXY=https://goproxy.cn,direct`。请选择构建环境可访问的代理，避免在地址中填写凭据。

### 2. 生成本地 TLS 证书

Web、API、Hydra 和 S3 共用 `https://<ip>:<port>` 上的**一张证书和一把私钥**，无需子域名。Web Nginx（本地开发时为 Vite）负责终止 HTTPS。浏览器向 `https://<ip>:<port>/s3/...` 预签名 URL 上传文件，Web 代理剥离 `/s3` 前缀并保留签名中的 Host、上游桶路径与查询参数，通过 HTTP 转发到 RustFS 的 `9000` 端口。整个流程无需 Traefik。

在仓库根目录执行一次 `make dev-tls`（内部调用 `scripts/dev-tls.sh`）。已有有效证书时可跳过；修改 `.env` 中的 `WEB_HOST` 后可传 `FORCE=1` 重新生成。

```bash
make dev-tls
# 修改 .env 中的 WEB_HOST（例如改为局域网 IP 192.168.3.186）后重新生成：
make dev-tls FORCE=1
```

脚本会生成本地 CA 公钥（`dev-ca.crt`，CA 私钥用后即毁）与服务端证书（`dev-server.crt` + `dev-server.key`），默认覆盖 `127.0.0.1`、`::1`、`localhost`、`example-web`、`WEB_HOST`、`*.${TRAEFIK_HOST}`（配置了 `TRAEFIK_HOST` 时）以及 `TLS_EXTRA_SANS`。只有终止 HTTPS 的代理（纯 Nginx 模式下的 Nginx 或 Traefik 模式下内置的 Traefik）需要 `dev-server.key` 私钥。请在浏览器或操作系统中信任生成的 `dev-ca.crt`。如果使用 Windows 浏览器，可在 WSL2 中执行以下 [certutil](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/certutil#-addstore) 命令，将其加入当前用户的受信任根证书库。

```bash
certutil.exe -user -addstore Root "$(wslpath -w "$PWD/.local-tls/dev-ca.crt")"
```

生产环境请使用受信任 CA 为实际 IP 或域名签发的证书。如果自行提供单张自签名服务端证书而非私有 CA 链，请在 `.env` 中设置 `DEV_TLS_TRUST_CERT=dev-server.crt`，让容器信任该文件。

### 3. 通过 Docker Compose 运行项目

```sh
make compose-up-all
docker compose ps -a
curl --noproxy '*' --cacert .local-tls/dev-ca.crt -fsS --retry 10 --retry-delay 2 \
  --retry-connrefused -w 'API health: HTTP %{http_code}\n' \
  https://127.0.0.1:5173/healthz
docker compose logs --no-color 2>&1 | grep -F 'Temporary password:' | tail -n 1
```

健康检查应输出 `API health: HTTP 200`。`migration` 和 `hydra-migrate` 两个容器以状态码 `0` 退出属于正常情况。打开[管理控制台](https://127.0.0.1:5173)（配置局域网 IP 时为 `https://<WEB_HOST>:<WEB_PORT>`），使用 `admin` 和最后一条日志中方括号内的临时密码登录，然后修改密码。修改前，每次启动后端都会重新生成临时密码。

执行 `make compose-down` 可停止项目并保留数据卷，之后用 `make compose-up-all` 以纯 Nginx 模式重启，或用 `make compose-up-traefik` 以 Traefik 模式运行（见下文）。启动失败时，执行 `docker compose logs --tail 100` 查看日志。

### 网络配置与 Traefik 模式

`make compose-up-all` 仅加载 `docker-compose.yml`（纯 Nginx 模式）。Web、API、Hydra 和 S3 均通过 `https://<ip>:<port>/<path>` 提供访问，无需 Traefik；[RustFS 控制台](http://127.0.0.1:9001/rustfs/console/) 与 [OpenObserve 控制台](http://127.0.0.1:5080/) 通过 `CONSOLE_BIND_IP` 提供 HTTP 直连。

通过 `http://127.0.0.1:9001` 使用 [RustFS 单点登录](docs/domains.md#openid-connect-单点登录)时，在平台登记登录和退出回调地址。在 RustFS 中将 **Redirect URI** 留空，并开启 **Use Dynamic Redirect URI**。由于 `rustfs` 容器内的 `127.0.0.1` 指向容器自身回环接口，在纯 Nginx Docker 模式下启用 RustFS OIDC 发现时，请将 `WEB_HOST` 设为非回环宿主机 IP（并将 `WEB_BIND_IP` 设为 `0.0.0.0` 或该 IP），然后执行 `make dev-tls FORCE=1` 重新生成证书。

PostgreSQL 在宿主机上仅通过 `127.0.0.1:5432` 提供访问。Web Nginx 使用 `WEB_BIND_IP`（默认 `127.0.0.1`）和 `WEB_PORT`（默认 `5173`）发布 HTTPS 端口。纯 Nginx 模式下如需局域网或远程访问，请将 `WEB_HOST` 设为可达 IP、将 `WEB_BIND_IP` 设为 `0.0.0.0`（或该 IP），同步保持 `HYDRA_ISSUER=https://<WEB_HOST>:<WEB_PORT>` 与 `S3_PRESIGN_ENDPOINT=https://<WEB_HOST>:<WEB_PORT>/s3` 一致，将该来源加入 `S3_CORS_ALLOWED_ORIGINS`，再执行 `make dev-tls FORCE=1` 重新签发证书。如要在可信管理网内通过 HTTP 直连两个控制台，请将 `CONSOLE_BIND_IP` 设为宿主机内网 IP 并通过防火墙限制来源。

如需通过 Traefik 运行，请先停止占用 `80`/`443` 端口的其他 Traefik 实例（及旧的外部 `proxy` 网络），确保已配置 `TRAEFIK_HOST`（默认 `docker.localhost`）并执行过 `make dev-tls`（使 `dev-server.crt` 覆盖 `*.${TRAEFIK_HOST}`），然后显式启动：

```sh
make compose-up-traefik
```

在 Traefik 模式（`docker-compose.yml` + `docker-compose-traefik.yml`）下：

- 内置 Traefik（`traefik:v3.8`）随栈一同启动并自动创建 `proxy` 网络，通过 `scripts/traefik-tls.yml` 加载证书，与纯 Nginx 模式共用 `DEV_TLS_DIR` 里的同一套证书（Traefik 使用 `dev-server.crt` / `dev-server.key`，`rustfs` 与 `example-server` 继续信任 `dev-ca.crt`）。
- Traefik 在 `443` 端口终止 TLS，将 `https://platform.${TRAEFIK_HOST}`（默认 `https://platform.docker.localhost`）经内部 `proxy` 网络以 HTTP 转发给 `example-web` Nginx（`80` 端口），再由 Nginx 按路径继续反代 `/v1/`、`/healthz`、`/metrics`、`/swagger/`、Hydra OIDC 公开协议端点及 `/s3/`，无需额外子域名。敏感路径（`/s3/`、`/oidc/`、`/oauth2/`、`/.well-known/`、`/userinfo`、`/credentials`）已关闭 Traefik 访问日志。
- `https://rustfs.${TRAEFIK_HOST}` 和 `https://openobserve.${TRAEFIK_HOST}` 分别反代 `rustfs:9001` 与 `openobserve:5080`，并受 `TRAEFIK_LOCAL_CIDRS` IP 白名单保护。
- 独立 `5173` 端口以及两个控制台的直连 HTTP 端口（`9001`、`5080`）均会关闭，`example-web` 不再需要挂载 `.local-tls` 证书。`platform.${TRAEFIK_HOST}` 作为 Docker 网络别名直接绑定在 `traefik` 上，供容器通过内置 DNS 访问。`HYDRA_ISSUER` 和 `S3_PRESIGN_ENDPOINT` 会自动切换为 `https://platform.${TRAEFIK_HOST}` 和 `https://platform.${TRAEFIK_HOST}/s3`。
- 按 `https://rustfs.${TRAEFIK_HOST}` 注册 [RustFS 的 OIDC 回调地址](docs/domains.md#openid-connect-单点登录)，并将 RustFS 中的发现地址设为 `https://platform.${TRAEFIK_HOST}/.well-known/openid-configuration`。

集成测试不加载 `docker-compose-traefik.yml`，也不发布控制台端口。

### 集成测试（可在 CI 中运行）

集成测试通过与浏览器相同的 HTTPS 路径前缀（`https://example-web:5173/s3`）上传文件。本地测试使用 `DEV_TLS_DIR` 中提供的证书文件。GitHub Actions 在隔离运行器中通过 `scripts/dev-tls.sh` 为 `example-web` 生成一天有效的证书。Web 代理在 Docker 网络内通过 HTTP 转发到 RustFS，无需在宿主机发布 Web 端口。

```sh
# DB, app + migrations, integration tests
make compose-up-integration-test
```

### 数据库升级与服务地址

**升级旧数据库前**，先停止 Hydra 服务，保留旧 `hydra-db` 实例及其数据卷，备份两个数据库。新数据卷会自动执行 `scripts/init-hydra.sql`。已有业务卷需先用管理员账号通过 `psql` 执行同一脚本，环境变量 `HYDRA_DB_PASSWORD` 需与 Hydra 配置一致。将旧库的 `pg_dump -Fc` 备份通过 `pg_restore --no-owner --role=hydra` 恢复到新的空 `hydra` 库中。核对数据和签名密钥后再停旧实例。升级时请注意，`make compose-up-all` 会清理不在配置中的容器。

- [管理控制台](https://127.0.0.1:5173)（纯 Nginx 模式为 `https://<WEB_HOST>:<WEB_PORT>`，或[通过 Traefik 访问](https://platform.docker.localhost)）
  控制台默认使用简体中文。点击登录页右上角或控制台搜索框右侧的地球图标，在下拉菜单中选择 **中文** 或 **English**。点击地球图标右侧的按钮可切换深色和浅色模式。浏览器会记住当前站点的这两项偏好。
- REST API:
  - http://127.0.0.1:8080/healthz
  - https://127.0.0.1:5173/healthz（或 https://platform.docker.localhost/healthz）
  - https://127.0.0.1:5173/metrics（或 https://platform.docker.localhost/metrics）
  - https://127.0.0.1:5173/swagger/index.html（或 https://platform.docker.localhost/swagger/index.html）
- gRPC:
  - URL: `tcp://127.0.0.1:8081`
  - [v1/auth.proto](docs/proto/v1/auth.proto)
  - [v1/task.proto](docs/proto/v1/task.proto)
  - [v1/translation.history.proto](docs/proto/v1/translation.history.proto)
- [RustFS 控制台](http://127.0.0.1:9001/rustfs/console/)（纯 Nginx 模式）或[通过 Traefik 访问 RustFS](https://rustfs.docker.localhost/)，S3 服务地址为 `https://127.0.0.1:5173/s3`（或 `https://platform.docker.localhost/s3`）
- Redis 位于 `127.0.0.1:6379`
- PostgreSQL:
  - `postgres://user:myAwEsOm3pa55@w0rd@127.0.0.1:5432/db`
- [OpenObserve 控制台](http://127.0.0.1:5080/)（纯 Nginx 模式）或[通过 Traefik 访问 OpenObserve](https://openobserve.docker.localhost/)

在 Traefik 模式下，Traefik 在 `443` 端口终止 HTTPS 并经 `proxy` 网络以 HTTP 转发至 `example-web:80`（由 Nginx 继续按路径转发 Go、Hydra Public 和 RustFS S3）、`rustfs:9001` 与 `openobserve:5080`。在纯 Nginx 模式下，`example-web` 直接在 `WEB_PORT`（`5173`）终止 HTTPS。两种模式下 `example-server` 均经内部 `app_network` 直连 PostgreSQL、Redis、RustFS S3（`rustfs:9000`）、Hydra Admin（`hydra:4445`）和 OpenObserve OTLP/gRPC（`openobserve:5081`）。保留 HTTPS 的 `S3_PRESIGN_ENDPOINT` 和 `HYDRA_ISSUER`。RustFS 使用 `/certs/web-trust.crt` 验证本地 OIDC 签发地址。REST 和 gRPC 调试端口（`8080`、`8081`）仅绑定宿主机回环地址。此配置适用于可信的单机 Docker 网络。

## 可观测性

[OpenTelemetry](https://opentelemetry.io/) 通过 OTLP/gRPC 将链路、应用日志和指标发送至 [OpenObserve](https://openobserve.ai/)。配置 OTLP 用户名和密码后，服务端自动发送 Basic 认证信息，并使用 `default` 组织和数据流。无需认证的收集器可以同时留空这两项。

- **上下文传播** —— REST 使用 [otelgin](https://github.com/open-telemetry/opentelemetry-go-contrib/tree/main/instrumentation/github.com/gin-gonic/gin/otelgin) 中间件，gRPC 使用 [otelgrpc](https://github.com/open-telemetry/opentelemetry-go-contrib) 统计处理器，两者都传递 W3C `traceparent` 和 `baggage`。
- **已插桩的层** —— use case 与 repository 都被包裹在链路追踪装饰器中（`*/tracing.go`），因此一条链路能展示完整路径：
  controller → usecase → repo / webapi。
- 设置 `TRACING_ENABLED=false` 可停止所有 OTLP 导出。终端日志和 Prometheus 接口仍可独立工作。同时在 `.env` 中设置 `METRICS_ENABLED=false` 可关闭 Prometheus 采集和 `/metrics`；关闭相关配置后，可直接停用 `openobserve` 容器（`docker compose stop openobserve`）。
- `LOG_LEVEL` 同时过滤终端和 OpenObserve 的应用日志。初始管理员密码仅输出到本地终端。HTTP 访问日志省略查询参数。
- Compose 通过 `RUST_LOG=warn` 将 OpenObserve 自身的日志级别设为警告。该设置不影响通过 OTLP/gRPC 接收的应用日志。
- 设置 `METRICS_ENABLED=true` 后，`/metrics` 与 OTLP 共用 HTTP、运行时和进程指标，每 15 秒导出一次。在 OpenObserve 中可按应用名查找数据。
- **采样** —— `TRACING_SAMPLE_RATE` 为 parent-based 比例。本地使用 `1.0`；生产环境请调低（`0.1` / `0.01`）。
- 内部路由（`/healthz`、`/metrics`、`/swagger`）不参与链路追踪 —— 仅对带版本的 API 分组插桩。

配置（见 [.env.example](.env.example)）：

| 变量                             | 默认值                  | 说明                                                                         |
|----------------------------------|-------------------------|------------------------------------------------------------------------------|
| `TRACING_ENABLED`                | `false`                 | 启用链路、日志和指标的 OTLP 导出                                                  |
| `TRACING_OTLP_ENDPOINT`          | `localhost:5081`        | OTLP/gRPC 收集器地址（Compose 内部使用 `openobserve:5081`）                  |
| `TRACING_OTLP_INSECURE`          | `true`                  | 关闭 OTLP 导出器的 TLS                                                       |
| `TRACING_OTLP_USERNAME`          | 空                      | OTLP/gRPC 的 Basic Auth 用户名（`.env.example` 与 Compose 默认 `root@example.com`） |
| `TRACING_OTLP_PASSWORD`          | 空                      | OTLP/gRPC 的 Basic Auth 密码或采集令牌（`.env.example` 与 Compose 默认 `OpenObserve@123`） |
| `TRACING_SAMPLE_RATE`            | `0.1`                   | parent-based 采样比例                                                        |
| `OPENOBSERVE_ROOT_USER_EMAIL`    | `TRACING_OTLP_USERNAME` | 可选的 Compose 覆盖项，用于在区分控制台登录与采集令牌时设置初始管理员邮箱    |
| `OPENOBSERVE_ROOT_USER_PASSWORD` | `TRACING_OTLP_PASSWORD` | 可选的 Compose 覆盖项，用于设置初始管理员密码（8–128 位，需含大小写、数字与符号） |

## 工程架构

### `cmd/app/main.go`

配置和日志能力初始化。主要的功能在 `internal/app/app.go`

### `cmd/migration/main.go`

独立的 [Goose](https://github.com/pressly/goose) 程序将 `internal/repo/persistent/migration/` 中内嵌的 SQL 应用到 `PG_URL` 指向的数据库。完整 Compose 环境会等待一次性 `migration` 服务成功退出后再启动 `example-server`。本地开发时，在首次启动及新增迁移后执行 `make migrate`。使用以下命令可单独构建可执行文件到 `bin/`。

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
| `GOPROXY` | `https://proxy.golang.org,direct` | 本地 Make 目标、Compose 构建服务端、迁移程序和集成测试镜像，以及容器内运行集成测试时使用的 Go 模块代理。 |
| `USERNAME_BLOOM_EXPECTED_INSERTIONS` | `100000000` | 每代的初始容量。Redis 在创建该代过滤器时分配内存。 |
| `USERNAME_BLOOM_FPP` | `0.001` | 每代过滤器的目标误判率。 |
| `USERNAME_BLOOM_MAX_GENERATIONS` | `64` | 最后一代写满后由 Redis 在内部扩容。 |
| `WEB_HOST` | `127.0.0.1` | 用于派生 `HYDRA_ISSUER`、`S3_PRESIGN_ENDPOINT` 和证书 SAN 的对外 IP 或主机名。 |
| `WEB_PORT` | `5173` | Web Nginx 与 Vite 监听的 HTTPS 端口。 |
| `WEB_BIND_IP` | `127.0.0.1` | Web Nginx 发布 `WEB_PORT` 时使用的宿主机 IP。Vite 默认仍使用回环地址。 |
| `CONSOLE_BIND_IP` | `127.0.0.1` | 纯 Nginx 模式下通过 HTTP 直连 RustFS 和 OpenObserve 控制台时使用的宿主机 IP。 |
| `TRAEFIK_HOST` | `docker.localhost` | Traefik 模式的基础域名（`platform`、`rustfs` 与 `openobserve` 子域），不含协议、端口和路径。 |
| `TRAEFIK_LOCAL_CIDRS` | `127.0.0.1/32,::1/128` | 可通过 Traefik 访问 RustFS 和 OpenObserve 控制台的来源网段。 |
| `DEV_TLS_DIR` | `./.local-tls` | 包含 `dev-ca.crt`、`dev-server.crt` 和 `dev-server.key` 的目录（纯 Nginx 与内置 Traefik 共用）。 |
| `DEV_TLS_TRUST_CERT` | `dev-ca.crt` | 容器验证 HTTPS 时信任的公钥证书文件名，位于 `DEV_TLS_DIR`（`scripts/dev-tls.sh` 生成 `dev-ca.crt`，单张自签名证书可设为 `dev-server.crt`）。 |
| `TLS_EXTRA_SANS` | 空 | 可选，传给 `scripts/dev-tls.sh` 的额外逗号分隔 IP 或域名列表。 |
| `HYDRA_ADMIN_URL` | `http://127.0.0.1:4445` | 私有管理接口，Compose 内部使用 `http://hydra:4445`。 |
| `VITE_API_BASE_URL` | 空 | 构建 Docker 前端镜像时可选覆盖 API 源地址。留空时使用同源 `/v1/`。 |
| `HYDRA_ISSUER` | `https://127.0.0.1:5173` | 对外 HTTPS 源地址（`https://<WEB_HOST>:<WEB_PORT>`），结尾不带斜杠。Go 服务默认要求 HTTPS，回环地址也一样。仅当 `HYDRA_DEV_MODE=true` 时允许 HTTP。使用项目自带的 Web 代理时请保留 HTTPS。 |
| `HYDRA_DEV_MODE` | `false` | 启用 Hydra 的 `--dev` 模式，允许非回环地址使用 [HTTP 接入方回调](docs/domains.md#openid-connect-单点登录)。此模式会放宽多项安全检查，仅限隔离测试环境。 |
| `HYDRA_DB_PASSWORD` | `hydra-dev-only` | 开发环境的 PostgreSQL 密码，请替换成适合放入 URL 的随机值。 |
| `HYDRA_SYSTEM_SECRET` | `local-development-only-replace-before-use` | 部署前请替换为持久保管的随机密钥。 |
| `OIDC_REMEMBER_FOR` | `8h` | Hydra 登录及记住授权的时长。 |
| `OIDC_PROVIDER_KEY` | 空 | 用于加密提供方密钥。生产环境请在首次保存前配置独立、稳定的随机密钥。留空时从 `JWT_SECRET` 派生。更换加密密钥后需要重新填写客户端密钥。 |
| `OIDC_ROLE_GROUP_MAPPINGS` | `role_admin=consoleAdmin` | 仅将已映射的启用全局角色加入分组，无映射时省略该声明。例如 `role_admin=consoleAdmin;viewer=readonly`。 |
| `S3_ENDPOINT` | `http://127.0.0.1:9000` | 宿主机上的 Go 服务访问的 S3 地址。应用容器使用 `http://rustfs:9000`。 |
| `S3_PRESIGN_ENDPOINT` | `https://127.0.0.1:5173/s3` | 浏览器使用的签名及公开读取地址前缀（`https://<WEB_HOST>:<WEB_PORT>/s3`）。Go 按上游桶路径签名，以便 Nginx/Vite 剥离 `/s3` 后转发。 |
| `S3_REGION` | `us-east-1` | 签名区域。 |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | `admin` / `password` | 本地 RustFS 凭据，部署前请更换。 |
| `S3_BUCKET` | `bms` | 使用专用存储桶。启动时会创建缺失的桶，并设置公开读取策略和 CORS 规则。 |
| `S3_CORS_ALLOWED_ORIGINS` | `localhost`、`127.0.0.1` 的 HTTP/HTTPS 5173 端口 | Compose 同时包含 `https://${WEB_HOST}:${WEB_PORT}`。 |
| `S3_AVATAR_PRESIGN_TTL` / `S3_LOGO_PRESIGN_TTL` | `5m` / `10m` | 头像与组织标志签名有效期。 |
| `S3_UPLOAD_CLEANUP_GRACE` | `1m` | 签名到期后额外等待确认的时间。 |
| `S3_MAX_UPLOAD_SIZE` | `1048576` | 单次上传的字节数上限。 |

`JWT_TOKEN_EXPIRY` 默认为 15m。REST 轮换 Secure HttpOnly 刷新 Cookie，滑动有效期 7 天，最长 30 天。请使用 HTTPS 或 localhost。

Google 翻译默认直连（`TRANSLATION_PROXY` 为空）。如网络环境需要代理，可设置 `TRANSLATION_PROXY` 为 HTTP 或 SOCKS 代理地址（在 Docker 中请指定应用容器可访问的代理地址）。

12-Factor推荐将应用的配置存储于 环境变量 中（ `env vars`, `env` ）。环境变量可以非常方便地在不同的部署间做修改，却不动一行代码；
与配置文件不同，不小心把它们签入代码库的概率微乎其微；与一些传统的解决配置问题的机制（比如 Java 的属性配置文件）相比，
环境变量与语言和系统无关。

設定：[config.go](config/config.go)

例如：[.env.example](.env.example)

[docker-compose.yml](docker-compose.yml) 使用 `env` 變數來配置服務。

### `docs`

[业务领域文档](docs/domains.md#领域)介绍 REST 和 gRPC 接口、权限及登录流程。

该目录中的 Swagger 文件由 [swag](https://github.com/swaggo/swag) 自动生成。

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
  (阅读 [依赖注入](#依赖注入)).

#### `internal/repo/persistent`

是持久化存储的业务逻辑逻辑抽象,如数据库.

#### `internal/repo/webapi`

是webapi业务逻辑使用的抽象.
例如，它可能是业务逻辑通过 REST API 访问的另一个微服务。
包名称根据业务的实际用途进行命名

`internal/repo/webapi/hydra` 适配 Hydra 私有接口。`internal/usecase/oidc` 校验请求并构建身份声明。

`internal/usecase/federation` 负责编排外部登录。`internal/repo/webapi/federation` 负责发现服务和验证令牌，`internal/repo/persistent/federation` 存储提供方配置，`internal/cache` 存储临时登录状态。

### `pkg/tracing`

`pkg/telemetry` 负责管理导出器，在关闭服务时发送缓冲区中的剩余数据。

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
