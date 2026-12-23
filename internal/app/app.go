// Package app configures and runs application.
package app

import (
	"cmp"
	"context"
	"fmt"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/evrone/go-clean-template/config"
	"github.com/evrone/go-clean-template/internal/cache"
	"github.com/evrone/go-clean-template/internal/controller/grpc"
	grpcmw "github.com/evrone/go-clean-template/internal/controller/grpc/middleware"
	"github.com/evrone/go-clean-template/internal/controller/restapi"
	"github.com/evrone/go-clean-template/internal/controller/restapi/middleware"
	restv1 "github.com/evrone/go-clean-template/internal/controller/restapi/v1"
	"github.com/evrone/go-clean-template/internal/entity"
	federationRepo "github.com/evrone/go-clean-template/internal/repo/persistent/federation"
	monitorRepo "github.com/evrone/go-clean-template/internal/repo/persistent/monitor"
	rbacRepo "github.com/evrone/go-clean-template/internal/repo/persistent/rbac"
	persistTaskRepo "github.com/evrone/go-clean-template/internal/repo/persistent/task"
	persistTranslationRepo "github.com/evrone/go-clean-template/internal/repo/persistent/translation"
	persistUserRepo "github.com/evrone/go-clean-template/internal/repo/persistent/user"
	"github.com/evrone/go-clean-template/internal/repo/webapi"
	external "github.com/evrone/go-clean-template/internal/repo/webapi/federation"
	"github.com/evrone/go-clean-template/internal/repo/webapi/hydra"
	"github.com/evrone/go-clean-template/internal/repo/webapi/media"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/evrone/go-clean-template/internal/usecase/federation"
	"github.com/evrone/go-clean-template/internal/usecase/monitor"
	"github.com/evrone/go-clean-template/internal/usecase/oidc"
	"github.com/evrone/go-clean-template/internal/usecase/rbac"
	"github.com/evrone/go-clean-template/internal/usecase/task"
	"github.com/evrone/go-clean-template/internal/usecase/translation"
	"github.com/evrone/go-clean-template/internal/usecase/user"
	"github.com/evrone/go-clean-template/pkg/grpcserver"
	"github.com/evrone/go-clean-template/pkg/httpserver"
	"github.com/evrone/go-clean-template/pkg/jwt"
	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/evrone/go-clean-template/pkg/postgres"
	"github.com/evrone/go-clean-template/pkg/redis"
	"github.com/evrone/go-clean-template/pkg/telemetry"
	"github.com/evrone/go-clean-template/pkg/tracing"
	"go.opentelemetry.io/contrib/instrumentation/google.golang.org/grpc/otelgrpc"
	pbgrpc "google.golang.org/grpc"
)

type useCases struct {
	federation  usecase.Federation
	oidc        usecase.OIDC
	monitor     usecase.Monitor
	rbac        usecase.RBAC
	translation usecase.Translation
	user        usecase.User
	task        usecase.Task
}

type servers struct {
	grpc *grpcserver.Server
	http *httpserver.Server
}

func permissions() []entity.Permission {
	catalog := restv1.Permissions()
	for method, code := range grpcmw.Permissions() {
		for i := range catalog {
			if catalog[i].Code == code {
				catalog[i].Endpoints = append(catalog[i].Endpoints, entity.Endpoint{Action: "GRPC", Path: method})

				break
			}
		}
	}

	return catalog
}

func initUseCases(ctx context.Context, pg *postgres.Postgres, jwtManager *jwt.Manager, cfg *config.Config, store *cache.Store, l *logger.Logger) useCases {
	translationRepo := store.Translations(persistTranslationRepo.New(pg))
	taskRepo := store.Tasks(persistTaskRepo.New(pg))
	userRepo := store.Users(persistUserRepo.New(pg))

	provider := hydra.New(cfg.OIDC.Admin)
	revoke := func(ctx context.Context, id int64) {
		if err := provider.Revoke(ctx, "", strconv.FormatInt(id, 10)); err != nil {
			l.Warn("OIDC session revocation: %v", err)
		}
	}
	rb := rbac.New(store.RBAC(rbacRepo.New(pg)), permissions(), initMedia(ctx, &cfg.Media, store, l), revoke)
	initialize(ctx, rb, l)

	if err := store.WarmUsernames(ctx, userRepo); err != nil {
		l.Warn("Username filter unavailable, using PostgreSQL: %v", err)
	}

	users := user.New(userRepo, jwtManager, revoke)

	providers, err := federationRepo.New(pg, cmp.Or(cfg.OIDC.ProviderKey, cfg.JWT.Secret))
	if err != nil {
		l.Fatal(fmt.Errorf("app - providers: %w", err))
	}

	return useCases{
		federation: federation.New(providers, store, external.New(), users, cfg.OIDC.Issuer),
		oidc: oidc.New(provider, userRepo, jwtManager, &oidc.Options{
			Issuer:    cfg.OIDC.Issuer,
			CookieKey: cfg.JWT.Secret,
			Remember:  cfg.OIDC.Remember,
			Mappings:  cfg.OIDC.Mappings,
			DevMode:   cfg.OIDC.DevMode,
		}),
		monitor:     monitor.New(store.Monitor(monitorRepo.New(pg))),
		rbac:        rb,
		user:        users,
		task:        task.New(taskRepo),
		translation: translation.New(translationRepo, webapi.New(cfg.TranslationProxy)),
	}
}

func initServers(cfg *config.Config, uc *useCases, l logger.Interface, prom *middleware.Prometheus) servers {
	// gRPC Server
	grpcServer := grpcserver.New(
		l,
		grpcserver.Port(cfg.GRPC.Port),
		grpcserver.ServerOptions(
			pbgrpc.ChainUnaryInterceptor(grpcmw.AuthInterceptor(uc.user.Authenticate), grpcmw.PermissionInterceptor(uc.rbac.Authorize, l)),
			pbgrpc.StatsHandler(otelgrpc.NewServerHandler()),
		),
	)
	grpc.NewRouter(grpcServer.App, uc.translation, uc.user, uc.task, l)

	// HTTP Server
	httpServer := httpserver.New(l, httpserver.Port(cfg.HTTP.Port), httpserver.Mode(cfg.HTTP.GinMode))
	restapi.NewRouter(httpServer.App, cfg, uc.translation, uc.user, uc.task, uc.rbac, uc.monitor, uc.oidc, uc.federation, l, prom)

	return servers{
		grpc: grpcServer,
		http: httpServer,
	}
}

func (s *servers) startServers() {
	s.grpc.Start()
	s.http.Start()
}

func (s *servers) waitForShutdown(l logger.Interface) {
	interrupt := make(chan os.Signal, 1)
	signal.Notify(interrupt, os.Interrupt, syscall.SIGTERM)

	var err error

	select {
	case sig := <-interrupt:
		l.Info("app - Run - signal: %s", sig.String())
	case err = <-s.http.Notify():
		l.Error(fmt.Errorf("app - Run - httpServer.Notify: %w", err))
	case err = <-s.grpc.Notify():
		l.Error(fmt.Errorf("app - Run - grpcServer.Notify: %w", err))
	}

	s.shutdownServers(l)
}

func (s *servers) shutdownServers(l logger.Interface) {
	if err := s.http.Shutdown(); err != nil {
		l.Error(fmt.Errorf("app - Run - httpServer.Shutdown: %w", err))
	}

	if err := s.grpc.Shutdown(); err != nil {
		l.Error(fmt.Errorf("app - Run - grpcServer.Shutdown: %w", err))
	}
}

// Run creates objects via constructors.
func Run(cfg *config.Config) {
	console := logger.New(cfg.Log.Level)

	ctx := context.Background()

	var prom *middleware.Prometheus
	if cfg.Metrics.Enabled {
		prom = middleware.NewPrometheus(cfg.App.Name)
	}

	providers, err := telemetry.New(ctx, &tracing.Config{
		Enabled:     cfg.Tracing.Enabled,
		ServiceName: cfg.App.Name,
		Version:     cfg.App.Version,
		Endpoint:    cfg.Tracing.OTLPEndpoint,
		Insecure:    cfg.Tracing.OTLPInsecure,
		Headers:     cfg.Tracing.Headers(),
		SampleRate:  cfg.Tracing.SampleRate,
	}, prom.Gatherer())
	if err != nil {
		console.Fatal(fmt.Errorf("app - Run - telemetry.New: %w", err))
	}
	defer func() {
		if err := providers.Shutdown(ctx); err != nil {
			console.Error(fmt.Errorf("app - Run - telemetry shutdown: %w", err))
		}
	}()

	l := console.WithTelemetry(providers.Logger)

	// Repository
	pg, err := postgres.New(cfg.PG.URL, postgres.MaxPoolSize(cfg.PG.PoolMax))
	if err != nil {
		l.Fatal(fmt.Errorf("app - Run - postgres.New: %w", err))
	}
	defer pg.Close()

	// JWT
	jwtManager := jwt.New(cfg.JWT.Secret, cfg.JWT.TokenExpiry)

	client := redis.New(cfg.Redis.Address, cfg.Redis.Password)
	defer func() {
		if err := client.Close(); err != nil {
			l.Error(err)
		}
	}()

	store := cache.New(client, cfg.App.Name, cfg.Redis.TTL, l)
	if err := store.ConfigureBloom(cfg.Bloom.Capacity, cfg.Bloom.Probability, cfg.Bloom.Generations); err != nil {
		l.Fatal(err)
	}

	uc := initUseCases(ctx, pg, jwtManager, cfg, store, l)

	stopArchive := scheduleArchive(ctx, uc.monitor, l)
	defer stopArchive()

	stopMedia := scheduleCleanup(ctx, uc.rbac, l)
	defer stopMedia()

	s := initServers(cfg, &uc, l, prom)
	s.startServers()
	s.waitForShutdown(l)
}

func initialize(ctx context.Context, rb usecase.RBAC, l *logger.Logger) {
	password, err := rb.Initialize(ctx)
	if err != nil {
		l.Fatal(fmt.Errorf("app - Run - RBAC.Initialize: %w", err))
	}

	if password != "" {
		l.LocalWarn("Initialized admin user [admin]. Temporary password: [%s]", password)
	}
}

func scheduleArchive(parent context.Context, mon usecase.Monitor, l logger.Interface) func() {
	ctx, cancel := context.WithCancel(parent)

	done := make(chan struct{})
	go func() {
		defer close(done)

		const delay = 5 * time.Minute

		for {
			if err := mon.Archive(ctx); err != nil && ctx.Err() == nil {
				l.Warn("Visitor archive: %v", err)
			}

			next := time.Now().UTC().Truncate(time.Hour).Add(time.Hour + delay)
			select {
			case <-ctx.Done():
				return
			case <-time.After(time.Until(next)):
			}
		}
	}()

	return func() { cancel(); <-done }
}

func initMedia(ctx context.Context, c *config.Media, store *cache.Store, l logger.Interface) *rbac.Media {
	storage := media.New(&media.Options{Endpoint: c.Endpoint, PublicBase: c.PublicBase(), Region: c.Region, Bucket: c.Bucket, AccessKey: c.AccessKey, SecretKey: c.SecretKey, Origins: c.Origins})
	if err := storage.Initialize(ctx); err != nil {
		l.Error(fmt.Errorf("app - initMedia: %w", err))
	}

	return &rbac.Media{Storage: storage, Queue: store.MediaQueue(), AvatarTTL: c.AvatarTTL, LogoTTL: c.LogoTTL, MaxSize: c.MaxSize, Grace: c.Grace}
}

func scheduleCleanup(parent context.Context, rb usecase.RBAC, l logger.Interface) func() {
	ctx, cancel := context.WithCancel(parent)

	done := make(chan struct{})
	go func() {
		defer close(done)

		ticker := time.NewTicker(time.Minute)
		defer ticker.Stop()

		for {
			if err := rb.CleanMedia(ctx); err != nil && ctx.Err() == nil {
				l.Warn("Media cleanup: %v", err)
			}

			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
			}
		}
	}()

	return func() { cancel(); <-done }
}
