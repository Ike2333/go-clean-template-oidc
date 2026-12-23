# Step 1: Modules caching
FROM golang:1.27-alpine3.23 AS modules

COPY go.mod go.sum /modules/

WORKDIR /modules

ARG GOPROXY
RUN go mod download

# Step 2: Builder
FROM golang:1.27-alpine3.23 AS builder

COPY --from=modules /go/pkg /go/pkg
COPY . /app

WORKDIR /app

ARG GOPROXY
ENV CGO_ENABLED=0 GOOS=linux GOARCH=amd64

FROM builder AS migration-builder
RUN go build -o /bin/migration ./cmd/migration

FROM scratch AS migration
COPY --from=migration-builder /bin/migration /migration
COPY --from=migration-builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
ENTRYPOINT ["/migration"]

FROM builder AS app-builder
RUN go build -o /bin/app ./cmd/app

FROM scratch AS app

COPY --from=builder /app/config /config
COPY --from=app-builder /bin/app /app
COPY --from=builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/

CMD ["/app"]
