![Go Clean Template](docs/img/logo.svg)

# Go Чистая Архитектура

Шаблон Чистой Архитектуры для приложений на Golang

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

## Обзор

Цель этого шаблона - показать принципы Чистой Архитектуры Роберта Мартина (дядюшки Боба):

- как структурировать проект и не дать ему превратиться в спагетти-код
- где хранить бизнес-логику, чтобы она оставалась независимой, чистой и расширяемой
- как не потерять контроль при росте проекта

[Go-clean-template](https://evrone.com/go-clean-template?utm_source=github&utm_campaign=go-clean-template) создан и
поддерживается [Evrone](https://evrone.com/?utm_source=github&utm_campaign=go-clean-template).

Сервис предоставляет REST API и gRPC.

- gRPC ([gRPC](https://grpc.io/) фреймворк на основе protobuf)
- REST API ([Gin](https://github.com/gin-gonic/gin) фреймворк)

Сервис включает следующие домены.

- **Аутентификация пользователей** — регистрация, вход, авторизация на основе JWT
- **Управление задачами** — CRUD-операции с переходами статусов (todo, in_progress, done)
- **Перевод** — перевод текста с сохранением истории
- **Управление доступом** — RBAC, REST
- **Мониторинг** — входы в систему и обновления токенов, частота запросов, задержки и показатели среды выполнения

## Содержание

- [Домены](#домены)
  - [Управление доступом](#управление-доступом)
  - [Мониторинг](#мониторинг)
- [Быстрый старт](#быстрый-старт)
- [Наблюдаемость](#наблюдаемость)
- [Структура проекта](#структура-проекта)
- [Внедрение зависимостей](#внедрение-зависимостей)
- [Чистая Архитектура](#чистая-архитектура)

## Домены

Для пользователей, задач и переводов REST и gRPC используют общую бизнес-логику. Консоль администрирования работает через REST.

### Аутентификация пользователей

Регистрация, вход и авторизация на основе JWT.

| Операция    | REST                     | gRPC                     |
|-------------|--------------------------|--------------------------|
| Регистрация | `POST /v1/auth/register` | `AuthService/Register`   |
| Вход        | `POST /v1/auth/login`    | `AuthService/Login`      |
| Обновить токен | `POST /v1/auth/refresh` | — |
| Выйти | `POST /v1/auth/logout` | — |
| Проверить имя | `GET /v1/auth/username-available` | — |
| Сменить пароль | `POST /v1/me` | — |
| Профиль и права доступа | `GET/PUT /v1/me` | — |
| Выбрать организацию | `POST /v1/me/organization` | — |
| Профиль     | `GET /v1/user/profile`   | `AuthService/GetProfile` |

- Пароли хешируются с помощью bcrypt
- PostgreSQL назначает пользователям целочисленные идентификаторы. В ответах API и поле `sub` токена JWT они передаются десятичными строками, например `"123"`. Идентификаторы задач остаются UUID.
- JWT-токены с настраиваемым временем жизни
- Middleware авторизации на всех транспортах

### Управление задачами

CRUD-операции со стейт-машиной статусов.

| Операция      | REST                         | gRPC                         |
|---------------|------------------------------|------------------------------|
| Создание      | `POST /v1/tasks`             | `TaskService/CreateTask`     |
| Список задач  | `GET /v1/tasks`              | `TaskService/ListTasks`      |
| Получение     | `GET /v1/tasks/:id`          | `TaskService/GetTask`        |
| Обновление    | `PUT /v1/tasks/:id`          | `TaskService/UpdateTask`     |
| Смена статуса | `PATCH /v1/tasks/:id/status` | `TaskService/TransitionTask` |
| Удаление      | `DELETE /v1/tasks/:id`       | `TaskService/DeleteTask`     |

- Переходы статусов: `todo` → `in_progress` → `done` (и `in_progress` → `todo`)
- Задачи можно отфильтровать по `status`. Поле `total` показывает число подходящих задач до разбивки на страницы.
- Задачи привязаны к аутентифицированному пользователю

### Перевод

Перевод текста через внешний API с сохранением истории.

| Операция | REST                                | gRPC                                    |
|----------|-------------------------------------|-----------------------------------------|
| Перевод  | `POST /v1/translation/do-translate` | `Translation/Translate`                 |
| История  | `GET /v1/translation/history`       | `Translation/GetHistory`                |

Список задач и история переводов принимают `limit` (по умолчанию `10`) и `offset` (по умолчанию `0`). Порядок сортировки — `created_at DESC, id DESC`. История возвращает `history` и `total` даже для пустой страницы.

### Управление доступом

| Ресурс | REST |
|---|---|
| Организации | `GET/POST/DELETE /v1/organization`, `GET/PUT /v1/organization/{id}`, `GET /v1/organization/tree`, `PATCH /v1/organization/{id}/status` |
| Роли | `GET/POST/DELETE /v1/role`, `GET/PUT /v1/role/{id}`, `GET /v1/role/permission-options` |
| Пользователи | `GET/POST/DELETE /v1/user`, `GET/PUT /v1/user/{id}` |
| Права | `GET /v1/permission`, `GET /v1/permission/{id}` |
| Аватары | `POST /v1/me/avatar/presign`, `POST /v1/me/avatar/confirm`, `DELETE /v1/me/avatar` |
| Логотипы организаций | `POST/DELETE /v1/organization/{id}/logo`, `POST /v1/organization/{id}/logo/confirm` |
| Файлы JPEG | `PUT /v1/media/{key}` с одноразовым токеном загрузки, после подтверждения доступен публичный `GET /v1/media/{key}` |
| Журнал входа | `GET/DELETE /v1/login-log` |

PostgreSQL хранит изображения JPEG размером до 1 МиБ и разрешением до 1024 × 1024 пикселей. Консоль обрезает их до 800 × 800 пикселей или меньше. Токен загрузки действителен пять минут для аватаров и десять минут для логотипов. Изображение становится видимым после подтверждения владельцем.

При запуске синхронизируются `global`, `role_admin` и `admin`. Временный пароль выводится в журнал и меняется при каждом запуске, пока вы не зададите свой.

### Мониторинг

| Право в глобальной организации | REST |
|---|---|
| `monitor:query` | `GET /v1/monitor/overview`, `GET /v1/monitor/runtime` |
| `monitor:query` | `GET /v1/monitor/api-frequency`, `GET /v1/monitor/api-frequency/hotspots?bucketStart=<RFC3339>` |
| `monitor:visitor-history` | `GET /v1/monitor/history?hours=24` |

Каждый успешный вход или обновление токена через REST считается одним посещением. Redis хранит счётчики за последние 48 часов по UTC. При запуске и на пятой минуте каждого часа сервис архивирует данные за завершённые часы в PostgreSQL. Для длительных периодов текущие и архивные данные объединяются в ряд из 12 точек или меньше. Параметр `hours=0` возвращает всю сохранённую историю.

Запросы подсчитываются за 24 последовательных интервала по 15 минут. Для каждого интервала упорядоченное множество определяет десять самых популярных шаблонов маршрутов. Redis t-digest вычисляет p50, p95 и p99 в миллисекундах. Без поддержки t-digest эти поля имеют значение null, счётчики запросов остаются доступны. Панель показывает использование кучи Go, целевой размер кучи для следующего цикла GC, память стека, число горутин и показатели Redis INFO.

## Быстрый старт

### Локальная разработка

```sh
# PostgreSQL and Redis
make compose-up
# In another terminal, start the app and create the schema
make run
```

### Интеграционные тесты (может быть использовано с CI)

```sh
# DB, app + migrations, integration tests
make compose-up-integration-test
```

### Весь docker stack с reverse proxy

```sh
make compose-up-all 
```

- [Консоль администрирования](http://localhost:5173) отправляет запросы к `/v1` на том же источнике. Войдите как `admin` с временным паролем из журнала приложения и смените его.
- REST API:
  - http://app.lvh.me/healthz | http://127.0.0.1:8080/healthz
  - http://app.lvh.me/metrics | http://127.0.0.1:8080/metrics
  - http://app.lvh.me/swagger | http://127.0.0.1:8080/swagger
- gRPC:
  - URL: `tcp://grpc.lvh.me:8081` | `tcp://127.0.0.1:8081`
  - [v1/auth.proto](docs/proto/v1/auth.proto)
  - [v1/task.proto](docs/proto/v1/task.proto)
  - [v1/translation.history.proto](docs/proto/v1/translation.history.proto)
- Redis доступен по адресу `127.0.0.1:6379`
- PostgreSQL:
  - `postgres://user:myAwEsOm3pa55@w0rd@127.0.0.1:5432/db`
- Jaeger (UI трейсов):
  - http://jaeger.lvh.me | http://127.0.0.1:16686

## Наблюдаемость

Распределённая трассировка реализована через [OpenTelemetry](https://opentelemetry.io/). Спаны экспортируются по
OTLP/gRPC в коллектор — [Jaeger](https://www.jaegertracing.io/) в docker-стеке.

- **Передача контекста** — REST и gRPC передают `traceparent` и `baggage` по стандартам W3C. REST использует middleware [otelgin](https://github.com/open-telemetry/opentelemetry-go-contrib/tree/main/instrumentation/github.com/gin-gonic/gin/otelgin), а gRPC — обработчик статистики [otelgrpc](https://github.com/open-telemetry/opentelemetry-go-contrib).
- **Инструментированные слои** — use case'ы и репозитории обёрнуты в трассировочные декораторы (`*/tracing.go`), поэтому
  трейс показывает весь путь: controller → usecase → repo / webapi.
- **No-op при отключении** — при `TRACING_ENABLED=false` устанавливается no-op tracer provider, поэтому инструментация
  выполняется безусловно и без накладных расходов.
- **Сэмплирование** — `TRACING_SAMPLE_RATE` — parent-based коэффициент. Локально используйте `1.0`; в продакшене
  снижайте (`0.1` / `0.01`).
- Внутренние маршруты (`/healthz`, `/metrics`, `/swagger`) исключены из трассировки — инструментируются только
  версионированные группы API.

Конфигурация (см. [.env.example](.env.example)):

| Переменная              | По умолчанию       | Описание                            |
|-------------------------|--------------------|-------------------------------------|
| `TRACING_ENABLED`       | `false`            | Включить трассировку OpenTelemetry  |
| `TRACING_OTLP_ENDPOINT` | `localhost:4317`   | Адрес OTLP/gRPC коллектора           |
| `TRACING_OTLP_INSECURE` | `true`             | Отключить TLS для OTLP-экспортёра    |
| `TRACING_SAMPLE_RATE`   | `0.1`              | Parent-based коэффициент сэмплирования |

## Структура проекта

### `cmd/app/main.go`

Инициализация конфигурации и логгера. Здесь вызывается основная часть приложения из `internal/app/app.go`.

### `config`

По умолчанию `REDIS_ADDR` равен `127.0.0.1:6379`. Если нужна аутентификация, задайте `REDIS_PASSWORD`. Значение `REDIS_CACHE_TTL` должно быть положительным, по умолчанию оно равно `5m`.

Сценарии вызывают декораторы Redis из `internal/cache`. При промахе данные загружаются из PostgreSQL. После записи меняется поколение кеша. Страницы задач и переводов кешируются отдельно для каждого пользователя. Права, членство в организациях и списки пользователей используют общее поколение. При изменении прав сервис проверяет данные под блокировкой в транзакции и перед фиксацией ставит в Redis отметку об инвалидации. Проверка паролей, уникальности имён и действительности сеансов всегда выполняется в PostgreSQL.

`JWT_TOKEN_EXPIRY` по умолчанию равен 15m. REST обновляет cookie Secure HttpOnly на 7 дней, максимум на 30 дней с момента входа. Используйте HTTPS или localhost.

Google Translate использует `TRANSLATION_PROXY` (по умолчанию `http://127.0.0.1:7897`). Для Docker укажите прокси, доступный из контейнера приложения.

Приложение двенадцати факторов хранит конфигурацию в переменных окружения (часто сокращается до `env vars` или `env`).
Переменные окружения легко изменить между развёртываниями, не изменяя код; в отличие от файлов конфигурации, менее
вероятно случайно сохранить их в репозиторий кода; и в отличие от пользовательских конфигурационных файлов или других
механизмов конфигурации, таких как Java System Properties, они являются независимым от языка и операционной системы
стандартом.

Конфигурация: [config.go](config/config.go)

Пример: [.env.example](.env.example)

[docker-compose.yml](docker-compose.yml) использует переменные `env` для настройки сервисов.

### `docs`

Документация Swagger. Генерируется автоматически с помощью библиотеки [swag](https://github.com/swaggo/swag).
Вам не нужно ничего редактировать вручную.

#### `docs/proto`

Protobuf файлы. Они используются для генерации Go-кода для gRPC сервисов.
Protobuf файлы также используются для генерации документации для gRPC сервисов.
Вам не нужно ничего исправлять самостоятельно.

### `integration-test`

Интеграционные тесты.
Они запускаются в отдельном контейнере, рядом с контейнером приложения.

### `internal/app`

Здесь находится только одна функция _Run_. Она размещена в файле `app.go` и является логическим продолжением функции
_main_.

Здесь создаются все основные объекты.
[Внедрение зависимостей](#внедрение-зависимостей) происходит через конструктор "New ...".
Это позволяет слоировать приложение, делая бизнес-логику независимой от других слоев.

Далее запускается сервер и ожидается сигнал в _select_ для корректного завершения работы.
Если `app.go` стал слишком большим, вы можете разделить его на несколько файлов.

Если зависимостей много, то для удобства можно использовать [wire](https://github.com/google/wire).

Файл `migrate.go` запускает автоматические model-first миграции базы данных через [GORM](https://gorm.io/)
`AutoMigrate` для моделей из `internal/repo/persistent/model/`.
Он включается в компиляцию только при указании тега _migrate_ (иначе используется заглушка `migrate_noop.go`).
Пример:

```sh
go run -tags migrate ./cmd/app
```

### `internal/controller`

Слой контроллеров обрабатывает запросы REST и gRPC.

- gRPC ([gRPC](https://grpc.io/) фреймворк на основе protobuf)
- REST API ([Gin](https://github.com/gin-gonic/gin) фреймворк)

Маршрутизаторы http сервера пишутся в едином стиле:

- Хэндлеры группируются по области применения (по общему критерию)
- Для каждой группы создается свой маршрутизатор
- Объект бизнес-логики передается в маршрутизатор, чтобы быть доступным внутри хэндлеров

#### `internal/controller/grpc`

Простое версионирование gRPC.  
Для версии v2 нужно будет добавить папку `grpc/v2` с таким же содержимым.  
Также добавьте папку `v2` в proto-файлы в `docs/proto`.  
И в файле `internal/controller/grpc/router.go` добавьте строку:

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

Простое версионирование REST API.
Для создания версии v2 нужно создать папку `restapi/v2` с таким же содержимым.
Добавить в файл `internal/controller/restapi/router.go` строки:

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

Вместо [Gin](https://github.com/gin-gonic/gin) можно использовать любой другой http фреймворк.

В файле `router.go` над хэндлером написаны комментарии для генерации документации через
swagger [swag](https://github.com/swaggo/swag).

### `internal/entity`

Сущности бизнес-логики (модели). Могут быть использованы в любом слое.
Также они могут иметь методы, например, для валидации.

### `internal/usecase`

Бизнес-логика.

- Методы группируются по области применения (по общему критерию)
- У каждой группы своя отдельная структура
- Один файл - одна структура

Репозитории, webapi и другие структуры передаются в слой бизнес-логики в связующем файле `internal/app/app.go`
(смотрите [Внедрение зависимостей](#внедрение-зависимостей)).

#### `internal/repo/persistent`

Репозиторий — это абстрактное хранилище (база данных), с которым взаимодействует бизнес-логика.

#### `internal/repo/webapi`

Это абстрактное web API, с которым взаимодействует бизнес-логика.
Например, это может быть внешний микросервис, к которому бизнес-логика обращается через REST API.
Название пакета выбирается таким, чтобы соответствовать его назначению.

### `pkg/tracing`

Настройка OpenTelemetry: конфигурирует глобальный `TracerProvider` с экспортёром OTLP/gRPC и пропагаторами W3C
trace-context + baggage. При отключённой трассировке устанавливается no-op provider, поэтому код инструментации
выполняется безусловно. См. [Наблюдаемость](#наблюдаемость).

## Внедрение зависимостей

Для устранения зависимости бизнес-логики от внешних пакетов используется внедрение зависимостей.

Например, через конструктор "New" внедряется репозиторий в слой бизнес-логики.
Это делает бизнес-логику независимой и переносимой.
Мы можем переписать реализацию интерфейса репозитория, не внося изменения в пакет бизнес-логики `usecase`.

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

Благодаря разделению через интерфейсы можно генерировать моки (например,
используя [go.uber.org/mock](https://go.uber.org/mock)) и легко писать юнит-тесты.

> Мы не привязаны к конкретным реализациям и всегда можем заменить один компонент на другой.
> Если новый компонент реализует интерфейс, то в бизнес-логике ничего не нужно менять.

## Чистая Архитектура

### Ключевая идея

Программисты создают оптимальную архитектуру приложения после написания основной части кода.

> Хорошая архитектура позволяет откладывать изменения как можно дольше.

### Основной принцип

Инверсия зависимостей (та же, что и в SOLID) используется как принцип для внедрения зависимостей.
Зависимости направлены от внешнего слоя к внутреннему.
Благодаря этому бизнес-логика и сущности остаются независимыми от других частей системы.

Например, приложение можно разделить на два слоя - внутренний и внешний:

1. **Бизнес-логика** (например, стандартная библиотека Go).
2. **Инструменты** (базы данных, серверы и другие библиотеки и фреймворки).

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

**Внутренний слой** с бизнес-логикой должен быть чистым. Он обязан:

- Не импортировать пакеты из внешних слоев.
- Использовать только стандартную библиотеку.
- Взаимодействовать с внешними слоями через интерфейсы (!).

Бизнес-логика не должна ничего знать о Postgres или о реализации web API.
Бизнес-логика имеет интерфейс для взаимодействия с _абстрактной_ базой данных или _абстрактным_ web API.

**Внешний слой** имеет ограничения:

- Компоненты этого слоя не могут знать друг о друге и взаимодействовать напрямую. Обращение друг к другу происходит
  через внутренний слой - слой бизнес-логики.
- Вызовы во внутренний слой выполняются через интерфейсы (!).
- Данные передаются в формате, удобном для бизнес-логики (структуры хранятся в `internal/entity`).

Например, нужно обратиться к базе данных из HTTP хэндлера (в слое контроллер).
База данных и HTTP находятся во внешнем слое. Они не знают друг о друге ничего и не могут взаимодействовать напрямую.
Взаимодействие будет происходить через слой бизнес-логики `usecase`:

```
    HTTP > usecase
           usecase > repository (Postgres)
           usecase < repository (Postgres)
    HTTP < usecase
```

Символы > и < показывают пересечения слоев через интерфейсы и направления.
Это же показано на схеме:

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

Пример более сложного пути данных:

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

### Слои

![Пример](docs/img/layers-2.png)

### Терминология в Чистой Архитектуре

- **Entities** (сущности) - это структуры, с которыми работает бизнес-логика.
  Они располагаются в папке `internal/entity`.
  В терминологии MVC сущности - это модели.
- **Use Cases** - это бизнес-логика. Располагается в папке `internal/usecase`.

Слой, с которым бизнес-логика взаимодействует напрямую, обычно называется _инфраструктурным_ слоем.
Это может быть репозиторий `internal/repo/persistent`, внешнее webapi `internal/repo/webapi`, любой пакет или
микросервис.
В шаблоне пакеты _infrastructure_ размещены внутри `internal/repo`.

Вы можете выбирать, как называть точки входа, по своему усмотрению. Варианты такие:

- controller (в нашем случае)
- delivery
- transport
- gateways
- entrypoints
- primary
- input

### Дополнительные слои

В классической версии [Чистой Архитектуры](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html)
для создания больших монолитных приложений предложено 4 слоя.

В исходной версии внешний слой делится на два, которые также имеют инверсию зависимостей в другие слои и взаимодействуют
через интерфейсы.

Внутренний слой также делится на два (с использованием интерфейсов) в случае сложной логики.

---

Сложные инструменты могут быть разделены на дополнительные слои.
Однако добавлять слои следует только в том случае, если это действительно необходимо.

### Другие подходы

Кроме Чистой Архитектуры есть и другие подходы:

- Луковая Архитектура
- Гексагональная (_Порты и адаптеры_ также похожа на неё)
  Они обе основаны на принципе инверсии зависимостей.
  _Порты и адаптеры_ очень похожи на _Чистую Архитектуру_. Различия в основном заключаются в терминологии.

## Похожие проекты

- [https://github.com/bxcodec/go-clean-arch](https://github.com/bxcodec/go-clean-arch)
- [https://github.com/zhashkevych/courses-backend](https://github.com/zhashkevych/courses-backend)

## Дополнительная информация

- [The Clean Architecture article](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html)
- [Twelve factors](https://12factor.net/ru/)
