// Package telemetry exports application logs, Prometheus metrics and traces over OTLP.
package telemetry

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/evrone/go-clean-template/pkg/tracing"
	"github.com/prometheus/client_golang/prometheus"
	bridge "go.opentelemetry.io/contrib/bridges/prometheus"
	"go.opentelemetry.io/otel/exporters/otlp/otlplog/otlploggrpc"
	"go.opentelemetry.io/otel/exporters/otlp/otlpmetric/otlpmetricgrpc"
	"go.opentelemetry.io/otel/log"
	sdklog "go.opentelemetry.io/otel/sdk/log"
	"go.opentelemetry.io/otel/sdk/metric"
	"go.opentelemetry.io/otel/sdk/resource"
)

const (
	_metricInterval  = 15 * time.Second
	_shutdownTimeout = 5 * time.Second
)

// Providers owns all background exporters for one application.
type Providers struct {
	Logger  log.Logger
	logs    *sdklog.LoggerProvider
	metrics *metric.MeterProvider
	traces  tracing.ShutdownFunc
}

// New uses the same collector credentials and service identity for all signals.
func New(ctx context.Context, cfg *tracing.Config, gatherer prometheus.Gatherer) (*Providers, error) {
	shutdown, err := tracing.New(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("telemetry - tracing: %w", err)
	}

	p := &Providers{traces: shutdown}
	if cfg == nil || !cfg.Enabled {
		return p, nil
	}

	if err = p.start(ctx, cfg, gatherer); err != nil {
		return nil, errors.Join(err, p.Shutdown(ctx))
	}

	return p, nil
}

func (p *Providers) start(ctx context.Context, cfg *tracing.Config, gatherer prometheus.Gatherer) error {
	res, err := cfg.Resource(ctx)
	if err != nil {
		return err
	}

	opts := []otlploggrpc.Option{otlploggrpc.WithEndpoint(cfg.Endpoint), otlploggrpc.WithHeaders(cfg.Headers)}
	if cfg.Insecure {
		opts = append(opts, otlploggrpc.WithInsecure())
	}

	exporter, err := otlploggrpc.New(ctx, opts...)
	if err != nil {
		return fmt.Errorf("telemetry - logs: %w", err)
	}

	p.logs = sdklog.NewLoggerProvider(sdklog.WithResource(res), sdklog.WithProcessor(sdklog.NewBatchProcessor(exporter)))
	p.Logger = p.logs.Logger(cfg.ServiceName)

	if gatherer == nil {
		return nil
	}

	return p.startMetrics(ctx, cfg, res, gatherer)
}

func (p *Providers) startMetrics(ctx context.Context, cfg *tracing.Config, res *resource.Resource, gatherer prometheus.Gatherer) error {
	opts := []otlpmetricgrpc.Option{otlpmetricgrpc.WithEndpoint(cfg.Endpoint), otlpmetricgrpc.WithHeaders(cfg.Headers)}
	if cfg.Insecure {
		opts = append(opts, otlpmetricgrpc.WithInsecure())
	}

	exporter, err := otlpmetricgrpc.New(ctx, opts...)
	if err != nil {
		return fmt.Errorf("telemetry - metrics: %w", err)
	}

	producer := bridge.NewMetricProducer(bridge.WithGatherer(gatherer))
	reader := metric.NewPeriodicReader(exporter, metric.WithInterval(_metricInterval), metric.WithProducer(producer))
	p.metrics = metric.NewMeterProvider(metric.WithResource(res), metric.WithReader(reader))

	return nil
}

// Shutdown flushes every provider, even when an earlier flush fails.
func (p *Providers) Shutdown(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, _shutdownTimeout)
	defer cancel()

	var err error
	if p.logs != nil {
		err = p.logs.Shutdown(ctx)
	}

	if p.metrics != nil {
		err = errors.Join(err, p.metrics.Shutdown(ctx))
	}

	return errors.Join(err, p.traces(ctx))
}
