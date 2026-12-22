package tracing_test

import (
	"context"
	"net"
	"testing"

	"github.com/evrone/go-clean-template/pkg/tracing"
	"github.com/stretchr/testify/require"
	"go.opentelemetry.io/otel"
	collector "go.opentelemetry.io/proto/otlp/collector/trace/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/metadata"
)

type traceReceiver struct {
	collector.UnimplementedTraceServiceServer
	headers chan metadata.MD
}

func (r *traceReceiver) Export(ctx context.Context, _ *collector.ExportTraceServiceRequest) (*collector.ExportTraceServiceResponse, error) {
	md, _ := metadata.FromIncomingContext(ctx)

	select {
	case r.headers <- md.Copy():
	default:
	}

	return &collector.ExportTraceServiceResponse{}, nil
}

func startCaptureGRPCServer(t *testing.T) (endpoint string, received <-chan metadata.MD) {
	t.Helper()

	ch := make(chan metadata.MD, 1)
	srv := grpc.NewServer()
	collector.RegisterTraceServiceServer(srv, &traceReceiver{headers: ch})

	var lc net.ListenConfig

	lis, err := lc.Listen(t.Context(), "tcp", "127.0.0.1:0")
	require.NoError(t, err)

	serveErr := make(chan error, 1)

	go func() {
		serveErr <- srv.Serve(lis)
	}()

	t.Cleanup(func() {
		srv.Stop()
		require.NoError(t, <-serveErr)
	})

	return lis.Addr().String(), ch
}

func TestNewDisabled(t *testing.T) {
	t.Parallel()

	shutdown, err := tracing.New(t.Context(), &tracing.Config{Enabled: false})
	require.NoError(t, err)
	require.NoError(t, shutdown(t.Context()))
}

func TestNewSendsHeadersOverOTLPGRPC(t *testing.T) {
	t.Parallel()

	endpoint, received := startCaptureGRPCServer(t)

	const authHeader = "Basic dGVzdDp0ZXN0"

	shutdown, err := tracing.New(t.Context(), &tracing.Config{
		Enabled:     true,
		ServiceName: "go-clean-template",
		Version:     "1.0.0",
		Endpoint:    endpoint,
		Insecure:    true,
		Headers: map[string]string{
			"authorization": authHeader,
			"organization":  "default",
			"stream-name":   "default",
		},
		SampleRate: 1.0,
	})
	require.NoError(t, err)

	_, span := otel.Tracer("tracing-test").Start(t.Context(), "test-span")
	span.End()

	require.NoError(t, shutdown(t.Context()))

	// Shutdown waits for the exporter, so the request must already have arrived.
	select {
	case md := <-received:
		require.Equal(t, []string{authHeader}, md.Get("authorization"))
		require.Equal(t, []string{"default"}, md.Get("organization"))
		require.Equal(t, []string{"default"}, md.Get("stream-name"))
	default:
		t.Fatal("no OTLP trace request received before shutdown")
	}
}
