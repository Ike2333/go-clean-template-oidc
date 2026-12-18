![Go Clean Template](docs/img/logo.svg)

# Go 整洁模板

golang服务的整洁架构模板

[![Release](https://img.shields.io/github/v/release/evrone/go-clean-template.svg)](https://github.com/evrone/go-clean-template/releases/)
[![License](https://img.shields.io/badge/License-MIT-success)](https://github.com/evrone/go-clean-template/blob/master/LICENSE)
[![codecov](https://codecov.io/gh/evrone/go-clean-template/branch/master/graph/badge.svg?token=XE3E0X3EVQ)](https://codecov.io/gh/evrone/go-clean-template)

[![Web Framework](https://img.shields.io/badge/Gin-Web%20Framework-blue)](https://github.com/gin-gonic/gin)
[![API Documentation](https://img.shields.io/badge/Swagger-API%20Documentation-blue)](https://github.com/swaggo/swag)
[![Validation](https://img.shields.io/badge/Validator-Data%20Integrity-blue)](https://github.com/go-playground/validator)
[![JSON Handling](https://img.shields.io/badge/Go--JSON-Fast%20Serialization-blue)](https://github.com/goccy/go-json)
[![ORM](https://img.shields.io/badge/GORM-ORM%20%26%20AutoMigrate-blue)](https://gorm.io/)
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

## 内容

- [领域](#领域)
  - [访问管理](#访问管理)
- [快速开始](#快速开始)
- [可观测性](#可观测性)
- [工程架构](#工程架构)
- [依赖注入](#依赖注入)
- [整洁架构](#整洁架构)

## 领域

三个领域的 REST 和 gRPC 接口共用同一套业务逻辑。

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
| 获取资料 | `GET /v1/user/profile`   | `AuthService/GetProfile` |

- 密码使用 bcrypt 加密
- PostgreSQL 为用户分配自增整数 ID。API 响应和 JWT 的 `sub` 字段使用十进制字符串，例如 `"123"`。任务 ID 仍为 UUID。
- JWT 令牌支持可配置的过期时间
- 所有传输协议均有认证中间件

### 任务管理

CRUD 操作，支持状态状态机。

| 操作   | REST                         | gRPC                         |
|------|------------------------------|------------------------------|
| 创建   | `POST /v1/tasks`             | `TaskService/CreateTask`     |
| 分页列表 | `GET /v1/tasks`              | `TaskService/ListTasks`      |
| 获取   | `GET /v1/tasks/:id`          | `TaskService/GetTask`        |
| 更新   | `PUT /v1/tasks/:id`          | `TaskService/UpdateTask`     |
| 状态转换 | `PATCH /v1/tasks/:id/status` | `TaskService/TransitionTask` |
| 删除   | `DELETE /v1/tasks/:id`       | `TaskService/DeleteTask`     |

- 状态转换：`todo` → `in_progress` → `done`（以及 `in_progress` → `todo`）
- 可按 `status` 筛选任务。`total` 表示当前用户符合条件的任务总数，不受分页影响。
- 任务绑定到已认证的用户

### 翻译

通过外部 API 进行文本翻译，支持历史记录。

| 操作 | REST                                | gRPC                                    |
|----|-------------------------------------|-----------------------------------------|
| 翻译 | `POST /v1/translation/do-translate` | `Translation/Translate`                 |
| 历史 | `GET /v1/translation/history`       | `Translation/GetHistory`                |

任务列表和翻译历史都支持 `limit`（默认 `10`）和 `offset`（默认 `0`），按 `created_at DESC, id DESC` 排序。翻译历史返回 `history` 和 `total`，即使当前页为空也会返回总数。

### 访问管理

| 资源 | REST |
|---|---|
| 组织 | `GET/POST/DELETE /v1/organization`, `GET/PUT /v1/organization/{id}`, `GET /v1/organization/tree`, `PATCH /v1/organization/{id}/status` |
| 角色 | `GET/POST/DELETE /v1/role`, `GET/PUT /v1/role/{id}`, `GET /v1/role/permission-options` |
| 用户 | `GET/POST/DELETE /v1/user`, `GET/PUT /v1/user/{id}` |
| 权限 | `GET /v1/permission`, `GET /v1/permission/{id}` |
| 登录日志 | `GET/DELETE /v1/login-log` |

启动时同步 `global`、`role_admin` 和 `admin`。临时密码会打印在启动警告中，修改密码前每次重启都会重新生成。

## Quick start

### Local development

```sh
# PostgreSQL
make compose-up
# In another terminal, start the app and create the schema
make run
```

### Integration tests (can be run in CI)

```sh
# DB, app + migrations, integration tests
make compose-up-integration-test
```

### Full docker stack with reverse proxy

```sh
make compose-up-all 
```

Check services:

- REST API:
  - http://app.lvh.me/healthz | http://127.0.0.1:8080/healthz
  - http://app.lvh.me/metrics | http://127.0.0.1:8080/metrics
  - http://app.lvh.me/swagger | http://127.0.0.1:8080/swagger
- gRPC:
  - URL: `tcp://grpc.lvh.me:8081` | `tcp://127.0.0.1:8081`
  - [v1/auth.proto](docs/proto/v1/auth.proto)
  - [v1/task.proto](docs/proto/v1/task.proto)
  - [v1/translation.history.proto](docs/proto/v1/translation.history.proto)
- PostgreSQL:
  - `postgres://user:myAwEsOm3pa55@w0rd@127.0.0.1:5432/db`
- Jaeger (链路追踪 UI):
  - http://jaeger.lvh.me | http://127.0.0.1:16686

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

### `config`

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

## `internal/app`

这里只有通常只有一个 _Run_ 函数在 `app.go` 文件种。它是 _main_ 函数的延续

主要的对象在这里生成
依赖注入通过 "New ..." 构造 (阅读依赖注入)，这个技术允许使用[依赖注入](#依赖注入)的原则进行分层，使得业务逻辑独立于其他层。

接下来，我们启动服务器并阻塞等待_select_ 中的信号正常完成。

如果 `app.go`的规模增长了，你可以将它拆分为多个文件.

对于大量的依赖，可以使用[wire](https://github.com/google/wire)

`migrate.go` 文件用于基于 [GORM](https://gorm.io/) `AutoMigrate` 执行 Model-First 数据库自动迁移（模型定义位于
`internal/repo/persistent/model/`）。
只有在构建时显式指定 _migrate_ 标签才会被编译（否则使用空实现 `migrate_noop.go`），例如：

```sh
go run -tags migrate ./cmd/app
```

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

## 关键的观点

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
