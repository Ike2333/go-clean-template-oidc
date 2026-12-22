package middleware

import (
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/collectors"
	"github.com/prometheus/client_golang/prometheus/promhttp"
)

const _metricsPath = "/metrics"

// Prometheus holds HTTP metrics collectors backed by a dedicated registry.
type Prometheus struct {
	registry           *prometheus.Registry
	requestsTotal      *prometheus.CounterVec
	requestDuration    *prometheus.HistogramVec
	requestsInProgress *prometheus.GaugeVec
}

// NewPrometheus creates a Prometheus metrics middleware and handler with a private registry.
func NewPrometheus(serviceName string) *Prometheus {
	constLabels := prometheus.Labels{}
	if serviceName != "" {
		constLabels["service"] = serviceName
	}

	registry := prometheus.NewRegistry()

	requestsTotal := prometheus.NewCounterVec(
		prometheus.CounterOpts{
			Namespace:   "http",
			Name:        "requests_total",
			Help:        "Total number of HTTP requests.",
			ConstLabels: constLabels,
		},
		[]string{"status_code", "method", "path"},
	)

	requestDuration := prometheus.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace:   "http",
			Name:        "request_duration_seconds",
			Help:        "HTTP request duration in seconds.",
			Buckets:     prometheus.DefBuckets,
			ConstLabels: constLabels,
		},
		[]string{"status_code", "method", "path"},
	)

	requestsInProgress := prometheus.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace:   "http",
			Name:        "requests_in_progress",
			Help:        "Number of HTTP requests currently in progress.",
			ConstLabels: constLabels,
		},
		[]string{"method"},
	)

	registry.MustRegister(
		collectors.NewGoCollector(),
		collectors.NewProcessCollector(collectors.ProcessCollectorOpts{}),
		requestsTotal,
		requestDuration,
		requestsInProgress,
	)

	return &Prometheus{
		registry:           registry,
		requestsTotal:      requestsTotal,
		requestDuration:    requestDuration,
		requestsInProgress: requestsInProgress,
	}
}

// Gatherer shares the HTTP and runtime collectors with the OTLP reader.
func (p *Prometheus) Gatherer() prometheus.Gatherer {
	if p == nil {
		return nil
	}

	return p.registry
}

// Middleware records HTTP request metrics for matched routes, excluding /metrics.
func (p *Prometheus) Middleware() gin.HandlerFunc {
	return func(ctx *gin.Context) {
		if ctx.Request.URL.Path == _metricsPath {
			ctx.Next()

			return
		}

		method := ctx.Request.Method
		p.requestsInProgress.WithLabelValues(method).Inc()

		start := time.Now()

		defer func() {
			p.requestsInProgress.WithLabelValues(method).Dec()

			path := ctx.FullPath()
			if path == "" {
				return
			}

			status := strconv.Itoa(ctx.Writer.Status())
			p.requestsTotal.WithLabelValues(status, method, path).Inc()
			p.requestDuration.WithLabelValues(status, method, path).Observe(time.Since(start).Seconds())
		}()

		ctx.Next()
	}
}

// Handler returns a Gin handler that exposes Prometheus metrics.
func (p *Prometheus) Handler() gin.HandlerFunc {
	return gin.WrapH(promhttp.HandlerFor(p.registry, promhttp.HandlerOpts{}))
}
