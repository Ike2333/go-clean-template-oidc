ifneq ($(wildcard .env),)
include .env
else
$(warning WARNING: .env file not found! Using .env.example)
include .env.example
endif
export

BASE_STACK = docker compose -f docker-compose.yml
# Detect the shared network only during startup. Other targets need no Docker daemon.
ifneq ($(filter compose-up compose-up-dev compose-up-all,$(MAKECMDGOALS)),)
USE_TRAEFIK := $(or $(TRAEFIK),$(if $(shell docker network ls -q --filter "name=^proxy$$"),1,0))
endif
CONSOLE_STACK = $(BASE_STACK)$(if $(filter 1,$(USE_TRAEFIK)), -f docker-compose-traefik.yml)
DEV_STACK = $(CONSOLE_STACK) -f docker-compose-dev.yml
INTEGRATION_TEST_STACK = $(BASE_STACK) -f docker-compose-integration-test.yml

.PHONY: help dev-tls compose-up compose-up-dev compose-up-all restart-rustfs compose-up-integration-test compose-down \
	swag-v1 proto-v1 deps format run migrate migrate-dry-run build-migration linter-golangci test mock \
	bin-deps pre-commit

help: ## Display this help screen
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make \033[36m<target>\033[0m\n"} /^[a-zA-Z0-9_-]+:.*?##/ { printf "  \033[36m%-28s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

DEV_TLS_DIR ?= ./.local-tls

dev-tls: ## Generate local HTTPS certificates for WEB_HOST (FORCE=1 to overwrite)
ifeq ($(OS),Windows_NT)
	wsl.exe -- sh scripts/dev-tls.sh $(if $(filter 1,$(FORCE)),--force) --dir "$(DEV_TLS_DIR)" $(WEB_HOST) $(TLS_EXTRA_SANS)
else
	sh scripts/dev-tls.sh $(if $(filter 1,$(FORCE)),--force) --dir "$(DEV_TLS_DIR)" $(WEB_HOST) $(TLS_EXTRA_SANS)
endif

compose-up: ## Start PostgreSQL, Redis and RustFS and follow their logs
	$(DEV_STACK) up -d db redis rustfs && $(DEV_STACK) logs -f db redis rustfs

compose-up-dev: ## Run dependencies for a host-side Go server and Vite
	$(CONSOLE_STACK) stop example-server
	$(DEV_STACK) up -d --build --wait db redis hydra rustfs openobserve example-web

compose-up-all: ## Start the full stack (TRAEFIK=0/1 overrides proxy network detection)
	$(CONSOLE_STACK) up --build -d --remove-orphans

restart-rustfs: ## Restart RustFS after changing its console settings
	$(BASE_STACK) restart rustfs

compose-up-integration-test: ## Run the integration suite and its dependencies
	$(INTEGRATION_TEST_STACK) up --build -d example-server && \
	$(INTEGRATION_TEST_STACK) run --rm --no-deps --build integration-test; exit_code=$$?; \
	$(INTEGRATION_TEST_STACK) down --remove-orphans; exit $$exit_code

compose-down: ## Down docker compose
	$(BASE_STACK) down --remove-orphans

swag-v1: ## Generate Swagger docs
	go tool swag init --parseDependency -g internal/controller/restapi/router.go

proto-v1: ## Generate source files from proto
	protoc --go_out=. \
		--go_opt=paths=source_relative \
		--go-grpc_out=. \
		--go-grpc_opt=paths=source_relative \
		docs/proto/v1/*.proto

deps: ## Tidy and verify Go modules
	go mod tidy && go mod verify

format: ## Run code formatter
	go fix ./...
	go tool golangci-lint fmt

run: export S3_PRESIGN_ENDPOINT := $(or $(S3_PRESIGN_ENDPOINT),https://$(or $(WEB_HOST),127.0.0.1):$(or $(WEB_PORT),5173)/s3)
run: export HYDRA_ISSUER := $(or $(HYDRA_ISSUER),https://$(or $(WEB_HOST),127.0.0.1):$(or $(WEB_PORT),5173))
run: export SSL_CERT_DIR := $(or $(DEV_TLS_DIR),./.local-tls):/etc/ssl/certs
run: ## Run the application locally after make migrate
	go run ./cmd/app

MIGRATION_BIN := ./bin/migration$(if $(filter Windows_NT,$(OS)),.exe)

build-migration: ## Build the standalone database migration executable
	@go build -o $(MIGRATION_BIN) ./cmd/migration

migrate-dry-run: build-migration ## Print pending Goose SQL without applying it
	@$(MIGRATION_BIN) --dry-run

migrate: build-migration ## Apply pending Goose migrations to PG_URL
	$(MIGRATION_BIN)

linter-golangci: ## Run golangci-lint
	go tool golangci-lint run

test: ## Run unit tests
	go test -v -race -covermode atomic -coverprofile=coverage.txt ./config ./internal/... ./pkg/...

mock: ## Generate mocks
	go generate ./internal/repo/... ./internal/usecase/...

bin-deps: ## Install external CLI plugins (protoc plugins)
	go install google.golang.org/protobuf/cmd/protoc-gen-go
	go install google.golang.org/grpc/cmd/protoc-gen-go-grpc

pre-commit: deps swag-v1 proto-v1 mock format linter-golangci test ## Run pre-commit checks
