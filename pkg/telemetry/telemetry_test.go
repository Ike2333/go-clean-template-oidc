package telemetry_test

import (
	"net"
	"sync"
	"testing"

	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/evrone/go-clean-template/pkg/telemetry"
	"github.com/evrone/go-clean-template/pkg/tracing"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/stretchr/testify/require"
	"go.opentelemetry.io/otel"
	logs "go.opentelemetry.io/proto/otlp/collector/logs/v1"
	metrics "go.opentelemetry.io/proto/otlp/collector/metrics/v1"
	traces "go.opentelemetry.io/proto/otlp/collector/trace/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/metadata"
	"google.golang.org/protobuf/types/known/emptypb"
)

type receiver struct {
	mu            sync.Mutex
	messages      []string
	instruments   []string
	operations    []string
	organizations []string
}

func (r *receiver) receive(_ any, stream grpc.ServerStream) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	md, _ := metadata.FromIncomingContext(stream.Context())
	r.organizations = append(r.organizations, md.Get("organization")...)

	method, _ := grpc.MethodFromServerStream(stream)
	switch method {
	case logs.LogsService_Export_FullMethodName:
		var req logs.ExportLogsServiceRequest
		if err := stream.RecvMsg(&req); err != nil {
			return err
		}

		for _, rec := range req.GetResourceLogs()[0].GetScopeLogs()[0].GetLogRecords() {
			r.messages = append(r.messages, rec.GetBody().GetStringValue())
		}
	case metrics.MetricsService_Export_FullMethodName:
		var req metrics.ExportMetricsServiceRequest
		if err := stream.RecvMsg(&req); err != nil {
			return err
		}

		for _, m := range req.GetResourceMetrics()[0].GetScopeMetrics()[0].GetMetrics() {
			r.instruments = append(r.instruments, m.GetName())
		}
	case traces.TraceService_Export_FullMethodName:
		var req traces.ExportTraceServiceRequest
		if err := stream.RecvMsg(&req); err != nil {
			return err
		}

		for _, span := range req.GetResourceSpans()[0].GetScopeSpans()[0].GetSpans() {
			r.operations = append(r.operations, span.GetName())
		}
	}

	return stream.SendMsg(&emptypb.Empty{})
}

func TestShutdownExportsAllSignals(t *testing.T) {
	t.Parallel()

	receiver := new(receiver)
	server := grpc.NewServer(grpc.UnknownServiceHandler(receiver.receive))

	var lc net.ListenConfig

	lis, err := lc.Listen(t.Context(), "tcp", "127.0.0.1:0")
	require.NoError(t, err)

	done := make(chan error, 1)
	go func() { done <- server.Serve(lis) }()

	t.Cleanup(func() {
		server.Stop()
		require.NoError(t, <-done)
	})

	registry := prometheus.NewRegistry()
	gauge := prometheus.NewGauge(prometheus.GaugeOpts{Name: "active_requests", Help: "Active requests."})
	registry.MustRegister(gauge)
	gauge.Set(1)

	p, err := telemetry.New(t.Context(), &tracing.Config{
		Enabled: true, ServiceName: "server", Endpoint: lis.Addr().String(), Insecure: true,
		Headers: map[string]string{"organization": "default"}, SampleRate: 1,
	}, registry)
	require.NoError(t, err)

	l := logger.New("info").WithTelemetry(p.Logger)
	l.Debug("hidden")
	l.Info("hello")

	_, span := otel.Tracer("app").Start(t.Context(), "read")
	span.End()

	require.NoError(t, p.Shutdown(t.Context()))

	receiver.mu.Lock()
	defer receiver.mu.Unlock()

	require.Equal(t, []string{"hello"}, receiver.messages)
	require.Contains(t, receiver.instruments, "active_requests")
	require.Equal(t, []string{"read"}, receiver.operations)
	require.GreaterOrEqual(t, len(receiver.organizations), 3)
}

func TestDisabled(t *testing.T) {
	t.Parallel()

	p, err := telemetry.New(t.Context(), nil, nil)
	require.NoError(t, err)
	require.Nil(t, p.Logger)
	require.NoError(t, p.Shutdown(t.Context()))
}
