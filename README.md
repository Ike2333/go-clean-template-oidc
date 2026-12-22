![Go Clean Template](docs/img/logo.svg)

# Go Clean template

[简体中文](README_CN.md)

Clean Architecture template for Golang services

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

## Overview

The purpose of the template is to show:

- how to organize a project and prevent it from turning into spaghetti code
- where to store business logic so that it remains independent, clean, and extensible
- how not to lose control when a microservice grows

Using the principles of Robert Martin (aka Uncle Bob).

[Go-clean-template](https://evrone.com/go-clean-template?utm_source=github&utm_campaign=go-clean-template) is created &
supported by [Evrone](https://evrone.com/?utm_source=github&utm_campaign=go-clean-template).

The service exposes REST and gRPC APIs.

- gRPC ([gRPC](https://grpc.io/) framework based on protobuf)
- REST API ([Gin](https://github.com/gin-gonic/gin) framework)

The service exposes the following domains.

- **User Authentication** — registration, login, JWT-based authorization
- **Task Management** — CRUD operations with status transitions (todo, in_progress, done)
- **Translation** — text translation with history tracking
- **Access management** — RBAC, REST
- **Monitoring** — authentication activity, request rates, latency and runtime statistics
- **OpenID Connect** — Ory Hydra client management and browser sign-in
- **External identity providers** — configurable OIDC login and first-time enrollment

## Content

- [Domains](#domains)
  - [Access management](#access-management)
  - [Monitoring](#monitoring)
  - [OpenID Connect](#openid-connect)
  - [External identity providers](#external-identity-providers)
- [Quick start](#quick-start)
- [Observability](#observability)
- [Project structure](#project-structure)
- [Dependency Injection](#dependency-injection)
- [Clean Architecture](#clean-architecture)

## Domains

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

The [My tasks](https://web.127.0.0.1.nip.io:5173/tasks) and [Translation](https://web.127.0.0.1.nip.io:5173/translation) pages show only granted operations. Only the administrator role receives these grants automatically. Assign other roles in the console. REST and gRPC check the same permissions in the selected organization (`X-Organization-Id` header or `x-organization-id` metadata). Tasks and history remain private to each user.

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

The web container uses `web/nginx.conf` to serve Web, API and S3 on separate hosts over HTTPS port `5173`. The stack leaves host port `80` free. Login and OIDC consent use the Web host. The browser calls `https://api.127.0.0.1.nip.io:5173/v1` and sends the refresh cookie only to the API host. Avatars and logos upload directly to `https://s3.127.0.0.1.nip.io:5173` before the API confirms them. The proxy preserves the signed host, port, path and query.

`make compose-up`, `make compose-up-dev`, `make run`, `make compose-up-all` and `make compose-up-integration-test` run `make dev-tls` automatically. The first run requires OpenSSL. It generates a local certificate chain in `.local-tls/` and discards the CA private key. Trust only your own generated `.local-tls/dev-ca.crt` in your development environment. If an older `.env` overrides the certificate directory, issuer or upload endpoint, update those settings from `.env.example`. Sign in again and update any configured OIDC discovery URLs after switching hosts.

With Traefik enabled, replace `https://127.0.0.1.nip.io:9001` with `https://rustfs.docker.localhost` for the RustFS console, login callback and logout callback below. Keep the discovery URL on the Web host.

1. In the global organization, open [OIDC clients](https://web.127.0.0.1.nip.io:5173/oidc-clients). Register `rustfs` with `https://127.0.0.1.nip.io:9001/rustfs/admin/v3/oidc/callback/platform`, set the post-logout callback to `https://127.0.0.1.nip.io:9001/rustfs/console/auth/login` and copy the generated secret.
2. In the [RustFS console](https://127.0.0.1.nip.io:9001), open **OIDC Settings → Add Provider**. Set the ID to `platform`, name to `Go Clean`, client ID to `rustfs` and paste the secret. Use `https://web.127.0.0.1.nip.io:5173/.well-known/openid-configuration`, the registered static callback, scopes `openid,profile,groups`, claim `groups` and username claim `preferred_username`.
3. Validate and save. Run `make restart-rustfs`, sign out of RustFS and choose **Login with Go Clean**. The RustFS volume stores provider settings. Hydra stores clients in its own `hydra` database and uses the `hydra` login on the shared PostgreSQL server. A platform logout does not end an existing RustFS session.

### External identity providers

In the global organization, open [OIDC identity providers](https://web.127.0.0.1.nip.io:5173/oidc-providers). Register an application with the external provider using the HTTPS callback shown in the form. Enter an immutable provider ID, display name, HTTPS discovery URL ending in `/.well-known/openid-configuration`, client ID and secret. Use comma-separated scopes including `openid`. Other audiences allow additional ID token audiences alongside this client ID.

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

## Quick start

### Local development

Run PostgreSQL, Redis, RustFS and Hydra in WSL2, with Go and Vite on Windows. `make compose-up-dev` stops this project’s `app` and `web` containers to release their ports and reuses the data volumes. Use `make compose-up` for PostgreSQL, Redis and RustFS alone.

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

Trust your locally generated `.local-tls/dev-ca.crt` on Windows and open the [local console](https://web.127.0.0.1.nip.io:5173). Vite connects to three loopback endpoints by default. Override these values in `web/.env.local` and restart Vite to use different upstreams.

```dotenv
BACKEND_URL=http://127.0.0.1:8080
RUSTFS_API_URL=https://127.0.0.1:9000
HYDRA_PUBLIC_URL=https://127.0.0.1:4444
```

Vite keeps the API and S3 subdomains and forwards only public OIDC endpoints to Hydra. Go still needs direct access to PostgreSQL, Redis, RustFS and Hydra Admin (`http://127.0.0.1:4445`). With `docker-compose-dev.yml`, RustFS reaches Hydra through the issuer hostname inside Docker without connecting back to Windows. To return to the full Docker stack, stop Go and Vite on Windows and run `make compose-up-all`.

### Integration tests (can be run in CI)

The test container uploads directly to `https://rustfs:9000` over the Docker network using the development CA. This target starts only the test suite and its dependencies.

```sh
# DB, app + migrations, integration tests
make compose-up-integration-test
```

### Full docker stack with reverse proxy

**Before upgrading an existing database**, stop Hydra, keep the old `hydra-db` instance and volume, and back up both databases. New volumes run `scripts/init-hydra.sql` automatically. For an existing application volume, first run the same script as a database administrator with `psql` and set `HYDRA_DB_PASSWORD` to match Hydra. Restore the old `pg_dump -Fc` backup into the empty `hydra` database with `pg_restore --no-owner --role=hydra`. Verify the data and signing keys before stopping the old instance. The `make compose-up-all` target removes orphaned containers.

```sh
make compose-up-all
```

- [Administration console](https://web.127.0.0.1.nip.io:5173). Sign in as `admin` with the temporary password from the app logs and change it.
  The console defaults to Simplified Chinese. Open the globe menu at the top right of the sign-in page or to the right of search in the console and select **中文** or **English**. The button beside the globe switches between light and dark modes. The browser remembers both settings for this site.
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
- [RustFS console](https://127.0.0.1.nip.io:9001) and S3 at `https://s3.127.0.0.1.nip.io:5173`
- Redis at `127.0.0.1:6379`
- PostgreSQL:
  - `postgres://user:myAwEsOm3pa55@w0rd@127.0.0.1:5432/db`
- Jaeger (traces UI):
  - http://127.0.0.1:16686

**Optional Traefik proxy**. Set `TRAEFIK_ENABLED=true` in `.env` and run `make compose-up-all` to use [Jaeger](https://jaeger.docker.localhost/) and [RustFS](https://rustfs.docker.localhost/). This mode closes the host mappings for `16686`, `9000` and `9001`. Web, API, S3 and OTLP addresses stay unchanged.

`docker-compose-traefik.yml` uses an existing `proxy` network, Docker provider and `websecure` entry point. Configure Traefik with an HTTPS certificate covering both names and mount or copy the project's `dev-ca.crt` to `/certs/gct-upstream-ca.crt` inside Traefik. Merge the following into the file provider's dynamic configuration and refresh the CA file when rotating local certificates. Include only the local client addresses seen by Traefik in `TRAEFIK_LOCAL_CIDRS`, such as the Docker gateway's `/32` address.

```yaml
http:
  serversTransports:
    gct-rustfs:
      serverName: rustfs
      rootCAs:
        - /certs/gct-upstream-ca.crt
```

## Observability

Distributed tracing is provided by [OpenTelemetry](https://opentelemetry.io/). Spans are exported over OTLP/gRPC to a
collector — [Jaeger](https://www.jaegertracing.io/) in the docker stack.

- **Context propagation** — REST and gRPC propagate W3C `traceparent` and `baggage` through the [otelgin](https://github.com/open-telemetry/opentelemetry-go-contrib/tree/main/instrumentation/github.com/gin-gonic/gin/otelgin) middleware and the [otelgrpc](https://github.com/open-telemetry/opentelemetry-go-contrib) stats handler, respectively.
- **Instrumented layers** — use cases and repositories are wrapped in tracing decorators (`*/tracing.go`), so a trace
  shows the full path: controller → usecase → repo / webapi.
- **No-op when disabled** — with `TRACING_ENABLED=false` a no-op tracer provider is installed, so instrumentation runs
  unconditionally with zero overhead.
- **Sampling** — `TRACING_SAMPLE_RATE` is a parent-based ratio. Use `1.0` locally; lower it (`0.1` / `0.01`) in
  production.
- Internal routes (`/healthz`, `/metrics`, `/swagger`) are excluded from tracing — only the versioned API groups are
  instrumented.

Configuration (see [.env.example](.env.example)):

| Variable                | Default            | Description                       |
|-------------------------|--------------------|-----------------------------------|
| `TRACING_ENABLED`       | `false`            | Enable OpenTelemetry tracing      |
| `TRACING_OTLP_ENDPOINT` | `localhost:4317`   | OTLP/gRPC collector endpoint      |
| `TRACING_OTLP_INSECURE` | `true`             | Disable TLS for the OTLP exporter |
| `TRACING_SAMPLE_RATE`   | `0.1`              | Parent-based sampling ratio       |

## Project structure

### `cmd/app/main.go`

Configuration and logger initialization. Then the main function "continues" in
`internal/app/app.go`.

### `cmd/migration/main.go`

The standalone [Goose](https://github.com/pressly/goose) executable applies the SQL embedded from `internal/repo/persistent/migration/` to `PG_URL`. The full Compose stack waits for the one-shot `migration` service to succeed before starting `app`. For local development run `make migrate` before the first startup and after adding migrations. Use the following target to build the executable separately in `bin/`.

```sh
make build-migration
```

Run `make migrate-dry-run` to preview pending migrations against `PG_URL`. The standalone executable accepts `--dry-run`. It reads the version history in a read-only transaction and prints the pending SQL, transaction boundaries and Goose version updates to standard output. A fresh database stays empty. If all versions are applied, the only output is `-- No pending migrations.` The preview reflects the versions at the time of the check. PostgreSQL does not execute or validate the migration SQL during preview.

```sh
make migrate-dry-run
# With PG_URL set and the executable already built
./bin/migration --dry-run
```

Back up existing databases before upgrading. Version 1 creates missing tables and indexes and preserves data in the existing GORM schema. Each run uses a PostgreSQL advisory lock and records applied versions in `goose_db_version`. Add a new numbered SQL file for every schema change and update the GORM models to match. Keep previously applied files unchanged. Hydra migrations remain independent.

### `config`

`REDIS_ADDR` defaults to `127.0.0.1:6379`. Set `REDIS_PASSWORD` when authentication is required. `REDIS_CACHE_TTL` defaults to `5m` and must be positive.

Use cases call Redis decorators in `internal/cache`. They load missing data from PostgreSQL and replace the cache generation after writes. Task and translation pages are scoped by user. Permissions, memberships and user lists share an access generation. Authorization changes check the database under a transaction lock and require a Redis invalidation marker before committing. Passwords and session validity always use PostgreSQL.

Redis keys use the exact `APP_NAME` value (default `go-clean-template`) as their prefix. Stop old writers before switching names. Copy live monitor keys and any outstanding media queue entries to the new prefix with their original expiry times. The service reloads ordinary cache entries on demand and streams usernames from PostgreSQL into `<APP_NAME>:username-bloom:v2:` when the Redis Bloom index is incomplete (`BF.RESERVE`, `BF.ADD`, `BF.EXISTS`).

Signup and administrator-created users populate the current generation. Only definite misses in a ready index skip SQL. Possible matches, missing or empty filters and Redis failures fall back to an indexed database lookup. Deletion leaves the filter intact. The database unique index resolves concurrent registrations.

| Setting | Default | Purpose |
|---|---|---|
| `USERNAME_BLOOM_EXPECTED_INSERTIONS` | `100000000` | Initial capacity per generation. Redis allocates the filter when the generation is created. |
| `USERNAME_BLOOM_FPP` | `0.001` | Target false positive probability per generation. |
| `USERNAME_BLOOM_MAX_GENERATIONS` | `64` | The final generation expands internally in Redis when full. |
| `TRAEFIK_ENABLED` | `false` | Route the Jaeger and RustFS consoles through an external Traefik instance. |
| `TRAEFIK_LOCAL_CIDRS` | `127.0.0.1/32,::1/128` | Client networks allowed to access both consoles. |
| `DEV_TLS_DIR` | `./.local-tls` | Directory containing `dev-ca.crt`, `dev-server.crt` and `dev-server.key`. |
| `HYDRA_ADMIN_URL` | `http://127.0.0.1:4445` | Private API. Compose uses `http://hydra:4445` internally. |
| `VITE_API_BASE_URL` | `https://api.127.0.0.1.nip.io:5173` | API origin used when building the Docker web image. |
| `HYDRA_ISSUER` | `https://web.127.0.0.1.nip.io:5173` | Public HTTPS origin without a trailing slash. |
| `HYDRA_DB_PASSWORD` | `hydra-dev-only` | Development PostgreSQL password. Use a random URL-safe value. |
| `HYDRA_SYSTEM_SECRET` | `local-development-only-replace-before-use` | Replace with a stable random secret before deployment. |
| `OIDC_REMEMBER_FOR` | `8h` | Hydra login and remembered consent lifetime. |
| `OIDC_PROVIDER_KEY` | empty | Encrypts provider secrets. Set a dedicated, stable random key before first use in production. Defaults to a key derived from `JWT_SECRET`. Re-enter client secrets after a key change. |
| `OIDC_ROLE_GROUP_MAPPINGS` | `role_admin=consoleAdmin` | Map enabled global roles to groups, e.g. `role_admin=consoleAdmin;viewer=readonly`. |
| `OIDC_DEFAULT_GROUPS` | empty | Fallback groups for all other users. Setting `readonly` includes self-registered accounts. |
| `S3_ENDPOINT` | `https://127.0.0.1:9000` | Endpoint used by Go on the host. The app container uses `https://rustfs:9000`. |
| `S3_PRESIGN_ENDPOINT` | `https://s3.127.0.0.1.nip.io:5173` | Browser origin for signed uploads and public reads. Both `make run` and the full Docker stack default to the S3 subdomain. |
| `S3_REGION` | `us-east-1` | Signing region. |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | `admin` / `password` | Local RustFS credentials. Replace before deployment. |
| `S3_BUCKET` | `bms` | Use a dedicated bucket. Startup creates it if missing and sets its public read policy and CORS rules. |
| `S3_CORS_ALLOWED_ORIGINS` | HTTP/HTTPS on `localhost` and `127.0.0.1` port 5173 | Also includes `https://web.127.0.0.1.nip.io:5173`. |
| `S3_AVATAR_PRESIGN_TTL` / `S3_LOGO_PRESIGN_TTL` | `5m` / `10m` | Signature lifetime for avatars and logos. |
| `S3_UPLOAD_CLEANUP_GRACE` | `1m` | Extra time for confirmation after signature expiry. |
| `S3_MAX_UPLOAD_SIZE` | `1048576` | Maximum bytes per upload. |

`JWT_TOKEN_EXPIRY` defaults to 15m. REST rotates a Secure HttpOnly refresh cookie with a 7-day sliding window and a 30-day maximum. Use HTTPS or localhost.

Google Translate uses `TRANSLATION_PROXY` (default `http://127.0.0.1:7897`). In Docker, set it to a proxy reachable from the app container.

The twelve-factor app stores config in environment variables (often shortened to `env vars` or `env`). Env vars are easy
to change between deploys without changing any code; unlike config files, there is little chance of them being checked
into the code repo accidentally; and unlike custom config files, or other config mechanisms such as Java System
Properties, they are a language- and OS-agnostic standard.

Config: [config.go](config/config.go)

Example: [.env.example](.env.example)

[docker-compose.yml](docker-compose.yml) uses `env` variables to configure services.

### `docs`

Swagger documentation. Auto-generated by [swag](https://github.com/swaggo/swag) library.
You don't need to correct anything by yourself.

#### `docs/proto`

Protobuf files. They are used to generate Go code for gRPC services.
The proto files are also used to generate documentation for gRPC services.
You don't need to correct anything by yourself.

### `integration-test`

Integration tests.
They are launched as a separate container, next to the application container.

### `internal/app`

There is always one _Run_ function in the `app.go` file, which "continues" the _main_ function.

This is where all the main objects are created.
Dependency injection occurs through the "New ..." constructors (see Dependency Injection).
This technique allows us to layer the application using the [Dependency Injection](#dependency-injection) principle.
This makes the business logic independent from other layers.

Next, we start the server and wait for signals in _select_ for graceful completion.
If `app.go` starts to grow, you can split it into multiple files.

For a large number of injections, [wire](https://github.com/google/wire) can be used.

The application initializes the permission catalog and administrator account after the schema is ready. Only the migration executable changes the database schema.

### `internal/controller`

The controller layer handles REST and gRPC requests.

- gRPC ([gRPC](https://grpc.io/) framework based on protobuf)
- REST API ([Gin](https://github.com/gin-gonic/gin) framework)

Server routers are written in the same style:

- Handlers are grouped by area of application (by a common basis)
- For each group, its own router structure is created, the methods of which process paths
- The structure of the business logic is injected into the router structure, which will be called by the handlers

#### `internal/controller/grpc`

Simple gRPC versioning.
For v2, we will need to add the `grpc/v2` folder with the same content.
Also add the `v2` folder to the proto files in `docs/proto`.
And in the file `internal/controller/grpc/router.go` add the line:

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

Simple REST versioning.
For v2, we will need to add the `restapi/v2` folder with the same content.
And in the file `internal/controller/restapi/router.go` add the line:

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

Instead of [Gin](https://github.com/gin-gonic/gin), you can use any other http framework.

In `router.go` and above the handler methods, there are comments for generating swagger documentation
using [swag](https://github.com/swaggo/swag).

### `internal/entity`

Entities of business logic (models) can be used in any layer.
There can also be methods, for example, for validation.

### `internal/usecase`

Business logic.

- Methods are grouped by area of application (on a common basis)
- Each group has its own structure
- One file - one structure

Repositories, webapi, and other business logic structures are injected into business logic structures
(see [Dependency Injection](#dependency-injection)).

#### `internal/repo/persistent`

A repository is an abstract storage (database) that business logic works with.

#### `internal/repo/webapi`

It is an abstract web API that business logic works with.
For example, it could be another microservice that business logic accesses via the REST API.
The package name changes depending on the purpose.

`internal/repo/webapi/hydra` adapts the private Hydra API. `internal/usecase/oidc` checks challenges and builds identity claims.

`internal/usecase/federation` coordinates external login. `internal/repo/webapi/federation` discovers providers and verifies tokens. `internal/repo/persistent/federation` stores settings and `internal/cache` stores short-lived login state.

### `pkg/tracing`

OpenTelemetry setup: configures a global `TracerProvider` with an OTLP/gRPC exporter and W3C trace-context + baggage
propagators. When tracing is disabled, a no-op provider is installed so instrumentation code runs unconditionally.
See [Observability](#observability).

## Dependency Injection

In order to remove the dependence of business logic on external packages, dependency injection is used.

For example, through the New constructor, we inject the dependency into the structure of the business logic.
This makes the business logic independent (and portable).
We can override the implementation of the interface without making changes to the `usecase` package.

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

It will also allow us to do auto-generation of mocks (for example with [go.uber.org/mock](https://go.uber.org/mock)) and
easily write unit tests.

> We are not tied to specific implementations in order to always be able to change one component to another.
> If the new component implements the interface, nothing needs to be changed in the business logic.

## Clean Architecture

### Key idea

Programmers realize the optimal architecture for an application after most of the code has been written.

> A good architecture allows decisions to be delayed to as late as possible.

### The main principle

Dependency Inversion (the same one from SOLID) is the principle of dependency injection.
The direction of dependencies goes from the outer layer to the inner layer.
Due to this, business logic and entities remain independent from other parts of the system.

So, the application is divided into 2 layers, internal and external:

1. **Business logic** (Go standard library).
2. **Tools** (databases, servers, any other packages and frameworks).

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

**The inner layer** with business logic should be clean. It should:

- Not have package imports from the outer layer.
- Use only the capabilities of the standard library.
- Make calls to the outer layer through the interface (!).

The business logic doesn't know anything about Postgres or a specific web API.
Business logic has an interface for working with an _abstract_ database or _abstract_ web API.

**The outer layer** has other limitations:

- All components of this layer are unaware of each other's existence. How to call another from one tool? Not directly,
  only through the inner layer of business logic.
- All calls to the inner layer are made through the interface (!).
- Data is transferred in a format that is convenient for business logic (`internal/entity`).

For example, you need to access the database from HTTP (controller).
Both HTTP and database are in the outer layer, which means they know nothing about each other.
The communication between them is carried out through `usecase` (business logic):

```
    HTTP > usecase
           usecase > repository (Postgres)
           usecase < repository (Postgres)
    HTTP < usecase
```

The symbols > and < show the intersection of layer boundaries through Interfaces.
The same is shown in the picture:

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

Or more complex business logic:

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

### Layers

![Example](docs/img/layers-2.png)

### Clean Architecture Terminology

- **Entities** are structures that business logic operates on.
  They are located in the `internal/entity` folder.
  In MVC terms, entities are models.
- **Use Cases** is business logic located in `internal/usecase`.

The layer with which business logic directly interacts is usually called the _infrastructure_ layer.
These can be repositories `internal/repo/persistent`, external webapi `internal/repo/webapi`, any pkg, and other
microservices.
In the template, the _infrastructure_ packages are located inside `internal/repo`.

You can choose how to call the entry points as you wish. The options are:

- controller (in our case)
- delivery
- transport
- gateways
- entrypoints
- primary
- input

### Additional layers

The classic version
of [Clean Architecture](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html) was designed for
building large monolithic applications and has 4 layers.

In the original version, the outer layer is divided into two more, which also have an inversion of dependencies
to each other (directed inward) and communicate through interfaces.

The inner layer is also divided into two (with separation of interfaces), in the case of complex logic.

---

Complex tools can be divided into additional layers.
However, you should add layers only if really necessary.

### Alternative approaches

In addition to Clean architecture, _Onion architecture_ and _Hexagonal_ (_Ports and adapters_) are similar to it.
Both are based on the principle of Dependency Inversion.
_Ports and adapters_ are very close to _Clean Architecture_, the differences are mainly in terminology.

## Similar projects

- [https://github.com/bxcodec/go-clean-arch](https://github.com/bxcodec/go-clean-arch)
- [https://github.com/zhashkevych/courses-backend](https://github.com/zhashkevych/courses-backend)

## Useful links

- [The Clean Architecture article](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html)
- [Twelve factors](https://12factor.net/ru/)
