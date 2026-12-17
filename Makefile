ifneq ($(wildcard .env),)
include .env
else
$(warning WARNING: .env file not found! Using .env.example)
include .env.example
endif
export

BASE_STACK = docker compose -f docker-compose.yml
INTEGRATION_TEST_STACK = $(BASE_STACK) -f docker-compose-integration-test.yml

.PHONY: help compose-up compose-up-all compose-up-integration-test compose-down \
	swag-v1 proto-v1 deps format run linter-golangci test mock \
	migrate-create migrate-up bin-deps pre-commit

help: ## Display this help screen
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make \033[36m<target>\033[0m\n"} /^[a-zA-Z0-9_-]+:.*?##/ { printf "  \033[36m%-28s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

compose-up: ## Run docker compose (without backend and reverse proxy)
	$(BASE_STACK) up -d db rabbitmq nats && $(BASE_STACK) logs -f

compose-up-all: ## Run docker compose (with backend and reverse proxy)
	$(BASE_STACK) up --build -d

compose-up-integration-test: ## Run docker compose with integration test
	$(INTEGRATION_TEST_STACK) up --build --abort-on-container-exit --exit-code-from integration-test; exit_code=$$?; \
	$(INTEGRATION_TEST_STACK) down --remove-orphans; exit $$exit_code

compose-down: ## Down docker compose
	$(INTEGRATION_TEST_STACK) down --remove-orphans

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

run: ## Run app locally with auto-migrations
	go run -tags migrate ./cmd/app

linter-golangci: ## Run golangci-lint
	go tool golangci-lint run

test: ## Run unit tests
	go test -v -race -covermode atomic -coverprofile=coverage.txt ./internal/... ./pkg/...

mock: ## Generate mocks
	go generate ./internal/repo/... ./internal/usecase/...

migrate-create: ## Create new migration
	migrate create -ext sql -dir migrations "$(word 2,$(MAKECMDGOALS))"

migrate-up: ## Run database migrations up
	migrate -path migrations -database "$(PG_URL)?sslmode=disable" up

bin-deps: ## Install external CLI plugins (protoc plugins and migrate)
	go install google.golang.org/protobuf/cmd/protoc-gen-go
	go install google.golang.org/grpc/cmd/protoc-gen-go-grpc
	go install -tags 'postgres' github.com/golang-migrate/migrate/v4/cmd/migrate

pre-commit: deps swag-v1 proto-v1 mock format linter-golangci test ## Run pre-commit checks
