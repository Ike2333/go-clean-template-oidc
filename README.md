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

- [**User Authentication**](docs/domains.md#user-authentication) — registration, login, JWT-based authorization
- [**Task Management**](docs/domains.md#task-management) — CRUD operations with status transitions (todo, in_progress, done)
- [**Translation**](docs/domains.md#translation) — text translation with history tracking
- [**Access management**](docs/domains.md#access-management) — RBAC, REST
- [**Monitoring**](docs/domains.md#monitoring) — authentication activity, request rates, latency and runtime statistics
- [**OpenID Connect**](docs/domains.md#openid-connect) — Ory Hydra client management and browser sign-in
- [**External identity providers**](docs/domains.md#external-identity-providers) — configurable OIDC login and first-time enrollment

## Content

- [Domains](docs/domains.md#domains)
- [Quick start](#quick-start)
- [Observability](#observability)
- [Project structure](#project-structure)
- [Dependency Injection](#dependency-injection)
- [Clean Architecture](#clean-architecture)

## Quick start

### Prerequisites

- Docker Desktop or Docker Engine with Compose v2 or later
- Linux or WSL2 with Git, Bash, GNU Make, curl and [OpenSSL 3](https://docs.openssl.org/3.0/man1/openssl-req/)

Start Docker and run the three steps in one terminal as a user with Docker access. The example uses local development credentials and a fresh database. For an existing database, read [Database upgrades and service URLs](#database-upgrades-and-service-urls) first.

### 1. Clone the repository

```sh
git clone https://github.com/Ike2333/go-clean-template.git
cd go-clean-template
cp .env.example .env
```

The `.env` defaults use `DEV_TLS_DIR=./.local-tls` and a single HTTPS origin `https://${WEB_HOST}:${WEB_PORT}` (default `https://127.0.0.1:5173`) with path-based routing for Web (`/`), REST API (`/v1/`, `/healthz`, `/metrics`, `/swagger/`), Hydra OIDC (`/.well-known/`, `/oauth2/`, `/userinfo`, `/credentials`), and S3 (`/s3/`).

If the [default Go module proxy](https://go.dev/ref/mod#environment-variables) is unreachable, set `GOPROXY` in `.env` before building. For example, use `GOPROXY=https://goproxy.cn,direct`. Choose a proxy reachable from the build environment and keep credentials out of the URL.

### 2. Create a local TLS certificate

Web, API, Hydra and S3 share **one certificate and one private key** on `https://<ip>:<port>` without subdomains. Web Nginx (or Vite during development) terminates HTTPS. The browser uploads to presigned URLs under `https://<ip>:<port>/s3/...`. The Web proxy strips `/s3` and forwards the request over HTTP to RustFS on port `9000`, preserving the signed Host, upstream bucket path and query. This works without Traefik.

Run `make dev-tls` (wrapping `scripts/dev-tls.sh`) once at the repository root. Skip it if you already have valid certificates, or pass `FORCE=1` to regenerate after changing `WEB_HOST` in `.env`.

```bash
make dev-tls
# After changing WEB_HOST in .env (for example to a LAN IP such as 192.168.3.186):
make dev-tls FORCE=1
```

The script generates a short-lived local CA (`dev-ca.crt`, discarding the CA private key) and a server certificate (`dev-server.crt` + `dev-server.key`) with SANs for `127.0.0.1`, `::1`, `localhost`, `example-web`, `WEB_HOST`, `*.${TRAEFIK_HOST}` (when `TRAEFIK_HOST` is set), and any `TLS_EXTRA_SANS`. Only the HTTPS proxy (Nginx in standalone mode, or bundled Traefik in Traefik mode) needs `dev-server.key`. Trust `dev-ca.crt` in your browser or OS. For a Windows browser, you can use [certutil](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/certutil#-addstore) from WSL2 to add it to the current user's trusted roots.

```bash
certutil.exe -user -addstore Root "$(wslpath -w "$PWD/.local-tls/dev-ca.crt")"
```

In production, use a certificate from a trusted CA covering your actual IP or hostname. If you supply a single self-signed server certificate instead of a private CA chain, set `DEV_TLS_TRUST_CERT=dev-server.crt` in `.env` so containers trust that file.

### 3. Start the application with Docker Compose

```sh
make compose-up-all
docker compose ps -a
curl --noproxy '*' --cacert .local-tls/dev-ca.crt -fsS --retry 10 --retry-delay 2 \
  --retry-connrefused -w 'API health: HTTP %{http_code}\n' \
  https://127.0.0.1:5173/healthz
docker compose logs --no-color 2>&1 | grep -F 'Temporary password:' | tail -n 1
```

Expect `API health: HTTP 200`. The `migration` and `hydra-migrate` containers should exit with code `0`. Open the [administration console](https://127.0.0.1:5173) (or `https://<WEB_HOST>:<WEB_PORT>` when configured with a LAN IP), sign in as `admin` with the password between brackets in the last log line, then change it. Until you change it, the temporary password rotates whenever the server starts.

Use `make compose-down` to stop the stack and keep the data volumes. Run `make compose-up-all` to start it again in standalone Nginx mode, or `make compose-up-traefik` to run behind Traefik (see below). For a failed startup, check `docker compose logs --tail 100`.

### Network settings and Traefik mode

`make compose-up-all` uses `docker-compose.yml` alone (standalone Nginx mode). Web, API, Hydra and S3 work over `https://<ip>:<port>/<path>` without Traefik, and the [RustFS console](http://127.0.0.1:9001/rustfs/console/) and [OpenObserve UI](http://127.0.0.1:5080/) listen on `CONSOLE_BIND_IP` over HTTP.

For [RustFS single sign-on](docs/domains.md#openid-connect) at `http://127.0.0.1:9001`, register the login and logout callbacks in the platform. In RustFS, leave **Redirect URI** empty and enable **Use Dynamic Redirect URI**. Because `127.0.0.1` inside the `rustfs` container refers to the container's own loopback interface, set `WEB_HOST` to a non-loopback host IP (and `WEB_BIND_IP=0.0.0.0` or that IP) when using RustFS OIDC discovery in standalone Nginx mode, then regenerate the certificate with `make dev-tls FORCE=1`.

PostgreSQL listens on host loopback at `127.0.0.1:5432`. Web Nginx uses `WEB_BIND_IP` (default `127.0.0.1`) and `WEB_PORT` (default `5173`) to publish HTTPS. For LAN or remote access in standalone Nginx mode, set `WEB_HOST` to the reachable IP, set `WEB_BIND_IP` to `0.0.0.0` (or that IP), keep `HYDRA_ISSUER=https://<WEB_HOST>:<WEB_PORT>` and `S3_PRESIGN_ENDPOINT=https://<WEB_HOST>:<WEB_PORT>/s3` aligned, include the origin in `S3_CORS_ALLOWED_ORIGINS`, and regenerate the TLS certificate with `make dev-tls FORCE=1`. For management network HTTP access to the two consoles, set `CONSOLE_BIND_IP` to a trusted private IP and restrict both ports in the firewall.

To run behind Traefik instead, stop any existing Traefik instance occupying ports `80`/`443` (or external `proxy` network), make sure `make dev-tls` has been run with `TRAEFIK_HOST` set (default `docker.localhost`, so `dev-server.crt` covers `*.${TRAEFIK_HOST}`), and start the stack explicitly:

```sh
make compose-up-traefik
```

In Traefik mode (`docker-compose.yml` + `docker-compose-traefik.yml`):

- Traefik (`traefik:v3.8`) is bundled directly in the stack, creates the `proxy` network, loads `scripts/traefik-tls.yml`, and shares the exact same `DEV_TLS_DIR` certificate set (`dev-server.crt` / `dev-server.key` on Traefik, `dev-ca.crt` on `rustfs` and `example-server`) with standalone mode.
- Traefik terminates TLS on port `443` and forwards `https://platform.${TRAEFIK_HOST}` (default `https://platform.docker.localhost`) over internal HTTP (`proxy` network) to `example-web` Nginx (port `80`), which continues to reverse-proxy `/v1/`, `/healthz`, `/metrics`, `/swagger/`, Hydra OIDC endpoints and `/s3/` without extra subdomains. Sensitive paths (`/s3/`, `/oidc/`, `/oauth2/`, `/.well-known/`, `/userinfo`, `/credentials`) disable Traefik access logs.
- `https://rustfs.${TRAEFIK_HOST}` and `https://openobserve.${TRAEFIK_HOST}` route to `rustfs:9001` and `openobserve:5080`, restricted by `TRAEFIK_LOCAL_CIDRS`.
- Standalone port `5173` and direct HTTP console ports (`9001`, `5080`) are closed, and `example-web` does not require `.local-tls` certificate mounts. `platform.${TRAEFIK_HOST}` is registered as a Docker network alias on `traefik` so containers resolve it directly over internal DNS. `HYDRA_ISSUER` and `S3_PRESIGN_ENDPOINT` automatically switch to `https://platform.${TRAEFIK_HOST}` and `https://platform.${TRAEFIK_HOST}/s3`.
- Register the [RustFS OIDC callbacks](docs/domains.md#openid-connect) for `https://rustfs.${TRAEFIK_HOST}` and set RustFS's discovery URL to `https://platform.${TRAEFIK_HOST}/.well-known/openid-configuration`.

Integration tests use neither `docker-compose-traefik.yml` nor the console ports.

### Integration tests (can be run in CI)

The upload test uses the same presigned HTTPS URL path (`/s3/...`) as the browser against `https://example-web:5173/s3`. Local tests use the supplied files in `DEV_TLS_DIR`. GitHub Actions runs `scripts/dev-tls.sh` to provision a one-day certificate covering `example-web` in its isolated runner. The Web proxy forwards uploads to RustFS over HTTP on the Docker network without publishing a Web port on the host.

```sh
# DB, app + migrations, integration tests
make compose-up-integration-test
```

### Database upgrades and service URLs

**Before upgrading an existing database**, stop Hydra, keep the old `hydra-db` instance and volume, and back up both databases. New volumes run `scripts/init-hydra.sql` automatically. For an existing application volume, first run the same script as a database administrator with `psql` and set `HYDRA_DB_PASSWORD` to match Hydra. Restore the old `pg_dump -Fc` backup into the empty `hydra` database with `pg_restore --no-owner --role=hydra`. Verify the data and signing keys before stopping the old instance. The `make compose-up-all` target removes orphaned containers.

- [Administration console](https://127.0.0.1:5173) (`https://<WEB_HOST>:<WEB_PORT>` in standalone Nginx mode, or [via Traefik](https://platform.docker.localhost))
  The console defaults to Simplified Chinese. Open the globe menu at the top right of the sign-in page or to the right of search in the console and select **中文** or **English**. The button beside the globe switches between light and dark modes. The browser remembers both settings for this site.
- REST API:
  - http://127.0.0.1:8080/healthz
  - https://127.0.0.1:5173/healthz (or https://platform.docker.localhost/healthz)
  - https://127.0.0.1:5173/metrics (or https://platform.docker.localhost/metrics)
  - https://127.0.0.1:5173/swagger/index.html (or https://platform.docker.localhost/swagger/index.html)
- gRPC:
  - URL: `tcp://127.0.0.1:8081`
  - [v1/auth.proto](docs/proto/v1/auth.proto)
  - [v1/task.proto](docs/proto/v1/task.proto)
  - [v1/translation.history.proto](docs/proto/v1/translation.history.proto)
- [RustFS console](http://127.0.0.1:9001/rustfs/console/) (standalone mode) or [RustFS via Traefik](https://rustfs.docker.localhost/), and S3 at `https://127.0.0.1:5173/s3` (or `https://platform.docker.localhost/s3`)
- Redis at `127.0.0.1:6379`
- PostgreSQL:
  - `postgres://user:myAwEsOm3pa55@w0rd@127.0.0.1:5432/db`
- [OpenObserve UI](http://127.0.0.1:5080/) (standalone mode) or [OpenObserve via Traefik](https://openobserve.docker.localhost/)

In Traefik mode, Traefik terminates HTTPS on port `443` and forwards HTTP over `proxy` to `example-web:80` (which proxies Go, Hydra Public and RustFS S3 by path), `rustfs:9001` and `openobserve:5080`. In standalone Nginx mode, `example-web` terminates HTTPS on `WEB_PORT` (`5173`) directly. In both modes, `example-server` connects directly to PostgreSQL, Redis, RustFS S3 (`rustfs:9000`), Hydra Admin (`hydra:4445`) and OpenObserve OTLP/gRPC (`openobserve:5081`) over `app_network`. Keep `S3_PRESIGN_ENDPOINT` and `HYDRA_ISSUER` on HTTPS. RustFS uses `/certs/web-trust.crt` to verify the OIDC issuer. REST and gRPC debugging ports (`8080`, `8081`) bind to host loopback only. Use this setup on trusted single-host Docker networks.

## Observability

[OpenTelemetry](https://opentelemetry.io/) sends traces, application logs and metrics to [OpenObserve](https://openobserve.ai/) over OTLP/gRPC. With both OTLP credentials set, the server sends Basic authentication and selects the `default` organization and stream automatically. Leave both unset for a collector without authentication.

- **Context propagation** — REST and gRPC propagate W3C `traceparent` and `baggage` through the [otelgin](https://github.com/open-telemetry/opentelemetry-go-contrib/tree/main/instrumentation/github.com/gin-gonic/gin/otelgin) middleware and the [otelgrpc](https://github.com/open-telemetry/opentelemetry-go-contrib) stats handler, respectively.
- **Instrumented layers** — use cases and repositories are wrapped in tracing decorators (`*/tracing.go`), so a trace
  shows the full path: controller → usecase → repo / webapi.
- Set `TRACING_ENABLED=false` to stop all OTLP exports. Terminal logging and the Prometheus endpoint work independently. Set `METRICS_ENABLED=false` as well in `.env` to disable Prometheus collection and `/metrics`; once disabled, you can stop the `openobserve` container directly (`docker compose stop openobserve`).
- `LOG_LEVEL` filters application logs for both the terminal and OpenObserve. The initial administrator password stays on the local console. HTTP access logs omit query strings.
- Compose sets `RUST_LOG=warn` for OpenObserve's own logs. This setting does not filter application logs received over OTLP/gRPC.
- With `METRICS_ENABLED=true`, the same HTTP, runtime and process collectors serve `/metrics` and export every 15 seconds. Use the application name to find its signals in OpenObserve.
- **Sampling** — `TRACING_SAMPLE_RATE` is a parent-based ratio. Use `1.0` locally; lower it (`0.1` / `0.01`) in
  production.
- Internal routes (`/healthz`, `/metrics`, `/swagger`) are excluded from tracing — only the versioned API groups are
  instrumented.

Configuration (see [.env.example](.env.example)):

| Variable                         | Default                 | Description                                                                                                     |
|----------------------------------|-------------------------|-----------------------------------------------------------------------------------------------------------------|
| `TRACING_ENABLED`                | `false`                 | Enable OTLP exports for traces, logs and metrics                                                                                    |
| `TRACING_OTLP_ENDPOINT`          | `localhost:5081`        | OTLP/gRPC collector endpoint (Compose uses `openobserve:5081` internally)                                       |
| `TRACING_OTLP_INSECURE`          | `true`                  | Disable TLS for the OTLP exporter                                                                               |
| `TRACING_OTLP_USERNAME`          | empty                   | Basic Auth username for OTLP/gRPC (`.env.example` and Compose default to `root@example.com`)                    |
| `TRACING_OTLP_PASSWORD`          | empty                   | Basic Auth password or ingestion token for OTLP/gRPC (`.env.example` and Compose default to `OpenObserve@123`)  |
| `TRACING_SAMPLE_RATE`            | `0.1`                   | Parent-based sampling ratio                                                                                     |
| `OPENOBSERVE_ROOT_USER_EMAIL`    | `TRACING_OTLP_USERNAME` | Optional Compose override for the initial OpenObserve root email when separating UI login from ingestion tokens |
| `OPENOBSERVE_ROOT_USER_PASSWORD` | `TRACING_OTLP_PASSWORD` | Optional Compose override for the initial OpenObserve root password (8–128 chars, mixed case, digit and symbol) |

## Project structure

### `cmd/app/main.go`

Configuration and logger initialization. Then the main function "continues" in
`internal/app/app.go`.

### `cmd/migration/main.go`

The standalone [Goose](https://github.com/pressly/goose) executable applies the SQL embedded from `internal/repo/persistent/migration/` to `PG_URL`. The full Compose stack waits for the one-shot `migration` service to succeed before starting `example-server`. For local development run `make migrate` before the first startup and after adding migrations. Use the following target to build the executable separately in `bin/`.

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
| `GOPROXY` | `https://proxy.golang.org,direct` | Go module proxy for local Make targets, Compose builds of the server, migrator and integration tests, and the integration test runner. |
| `USERNAME_BLOOM_EXPECTED_INSERTIONS` | `100000000` | Initial capacity per generation. Redis allocates the filter when the generation is created. |
| `USERNAME_BLOOM_FPP` | `0.001` | Target false positive probability per generation. |
| `USERNAME_BLOOM_MAX_GENERATIONS` | `64` | The final generation expands internally in Redis when full. |
| `WEB_HOST` | `127.0.0.1` | Public IP or hostname used to derive `HYDRA_ISSUER`, `S3_PRESIGN_ENDPOINT`, and certificate SANs. |
| `WEB_PORT` | `5173` | HTTPS port exposed by Web Nginx and Vite. |
| `WEB_BIND_IP` | `127.0.0.1` | Host IP for Web Nginx on `WEB_PORT`. Vite stays on loopback by default. |
| `CONSOLE_BIND_IP` | `127.0.0.1` | Host IP for direct HTTP access to the RustFS and OpenObserve consoles in standalone Nginx mode. |
| `TRAEFIK_HOST` | `docker.localhost` | Base domain for Traefik mode (`platform`, `rustfs` and `openobserve` subdomains), without a scheme, port or path. |
| `TRAEFIK_LOCAL_CIDRS` | `127.0.0.1/32,::1/128` | Client networks allowed to access the RustFS and OpenObserve consoles through Traefik. |
| `DEV_TLS_DIR` | `./.local-tls` | Directory containing `dev-ca.crt`, `dev-server.crt` and `dev-server.key` (shared by standalone Nginx and bundled Traefik). |
| `DEV_TLS_TRUST_CERT` | `dev-ca.crt` | Public certificate in `DEV_TLS_DIR` that containers trust for HTTPS (`dev-ca.crt` from `scripts/dev-tls.sh`, or `dev-server.crt` for a single self-signed cert). |
| `TLS_EXTRA_SANS` | empty | Optional extra comma-separated IPs or DNS names passed to `scripts/dev-tls.sh`. |
| `HYDRA_ADMIN_URL` | `http://127.0.0.1:4445` | Private API. Compose uses `http://hydra:4445` internally. |
| `VITE_API_BASE_URL` | empty | Optional API origin override when building the Docker web image. Empty uses same-origin `/v1/`. |
| `HYDRA_ISSUER` | `https://127.0.0.1:5173` | Public HTTPS origin (`https://<WEB_HOST>:<WEB_PORT>`) without a trailing slash. The Go server requires HTTPS unless `HYDRA_DEV_MODE=true`, even on loopback. Keep HTTPS for the bundled Web proxy. |
| `HYDRA_DEV_MODE` | `false` | Enables Hydra's `--dev` mode and permits [HTTP client callbacks](docs/domains.md#openid-connect) beyond loopback. This relaxes multiple security checks. Use only for isolated testing. |
| `HYDRA_DB_PASSWORD` | `hydra-dev-only` | Development PostgreSQL password. Use a random URL-safe value. |
| `HYDRA_SYSTEM_SECRET` | `local-development-only-replace-before-use` | Replace with a stable random secret before deployment. |
| `OIDC_REMEMBER_FOR` | `8h` | Hydra login and remembered consent lifetime. |
| `OIDC_PROVIDER_KEY` | empty | Encrypts provider secrets. Set a dedicated, stable random key before first use in production. Defaults to a key derived from `JWT_SECRET`. Re-enter client secrets after a key change. |
| `OIDC_ROLE_GROUP_MAPPINGS` | `role_admin=consoleAdmin` | Only explicitly mapped, enabled global roles grant groups. Unmapped accounts omit the claim. For example, use `role_admin=consoleAdmin;viewer=readonly`. |
| `S3_ENDPOINT` | `http://127.0.0.1:9000` | Endpoint used by Go on the host. The app container uses `http://rustfs:9000`. |
| `S3_PRESIGN_ENDPOINT` | `https://127.0.0.1:5173/s3` | Browser URL prefix (`https://<WEB_HOST>:<WEB_PORT>/s3`) for signed uploads and public reads. Go signs the upstream bucket path so Nginx/Vite can strip `/s3`. |
| `S3_REGION` | `us-east-1` | Signing region. |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | `admin` / `password` | Local RustFS credentials. Replace before deployment. |
| `S3_BUCKET` | `bms` | Use a dedicated bucket. Startup creates it if missing and sets its public read policy and CORS rules. |
| `S3_CORS_ALLOWED_ORIGINS` | HTTP/HTTPS on `localhost` and `127.0.0.1` port 5173 | Compose also includes `https://${WEB_HOST}:${WEB_PORT}`. |
| `S3_AVATAR_PRESIGN_TTL` / `S3_LOGO_PRESIGN_TTL` | `5m` / `10m` | Signature lifetime for avatars and logos. |
| `S3_UPLOAD_CLEANUP_GRACE` | `1m` | Extra time for confirmation after signature expiry. |
| `S3_MAX_UPLOAD_SIZE` | `1048576` | Maximum bytes per upload. |

`JWT_TOKEN_EXPIRY` defaults to 15m. REST rotates a Secure HttpOnly refresh cookie with a 7-day sliding window and a 30-day maximum. Use HTTPS or localhost.

Google Translate connects directly by default (`TRANSLATION_PROXY` is empty). Set `TRANSLATION_PROXY` if your network requires an HTTP or SOCKS proxy (in Docker, point it to a proxy reachable from the app container).

The twelve-factor app stores config in environment variables (often shortened to `env vars` or `env`). Env vars are easy
to change between deploys without changing any code; unlike config files, there is little chance of them being checked
into the code repo accidentally; and unlike custom config files, or other config mechanisms such as Java System
Properties, they are a language- and OS-agnostic standard.

Config: [config.go](config/config.go)

Example: [.env.example](.env.example)

[docker-compose.yml](docker-compose.yml) uses `env` variables to configure services.

### `docs`

[Domain reference](docs/domains.md#domains) covers the REST and gRPC endpoints, permissions and sign-in flows.

The [swag](https://github.com/swaggo/swag) library generates the Swagger files in this directory.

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

The `pkg/telemetry` package coordinates the exporters and flushes buffered data on shutdown.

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
