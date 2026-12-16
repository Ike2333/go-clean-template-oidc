// Package httpserver implements HTTP server.
package httpserver

import (
	"context"
	"errors"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/gin-gonic/gin"
	"golang.org/x/sync/errgroup"
)

const (
	_defaultAddr            = ":80"
	_defaultMode            = gin.DebugMode
	_defaultShutdownTimeout = 3 * time.Second
)

// Server -.
type Server struct {
	eg *errgroup.Group

	App    *gin.Engine
	server *http.Server
	notify chan error

	address         string
	mode            string
	shutdownTimeout time.Duration

	logger logger.Interface
}

// New -.
func New(l logger.Interface, opts ...Option) *Server {
	var eg errgroup.Group
	eg.SetLimit(1) // Run only one goroutine

	s := &Server{
		eg:              &eg,
		App:             nil,
		notify:          make(chan error, 1),
		address:         _defaultAddr,
		mode:            os.Getenv(gin.EnvGinMode),
		shutdownTimeout: _defaultShutdownTimeout,
		logger:          l,
	}

	// Custom options
	for _, opt := range opts {
		opt(s)
	}

	mode := strings.ToLower(strings.TrimSpace(s.mode))
	if mode == "" {
		mode = _defaultMode
	}

	gin.SetMode(mode)

	app := gin.New()
	s.App = app
	s.server = &http.Server{ //nolint:gosec // G112: read/write timeouts are intentionally not configured.
		Addr:    s.address,
		Handler: app,
	}

	return s
}

// Start -.
func (s *Server) Start() {
	s.eg.Go(func() error {
		err := s.server.ListenAndServe()
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			s.notify <- err

			close(s.notify)

			return err
		}

		return nil
	})

	s.logger.Info("restapi server - Server - Started")
}

// Notify -.
func (s *Server) Notify() <-chan error {
	return s.notify
}

// Shutdown -.
func (s *Server) Shutdown() error {
	var shutdownErrors []error

	ctx, cancel := context.WithTimeout(context.Background(), s.shutdownTimeout)
	defer cancel()

	err := s.server.Shutdown(ctx)
	if err != nil && !errors.Is(err, context.Canceled) {
		s.logger.Error(err, "restapi server - Server - Shutdown - s.server.Shutdown")

		shutdownErrors = append(shutdownErrors, err)
	}

	// Wait for all goroutines to finish and get any error
	err = s.eg.Wait()
	if err != nil && !errors.Is(err, context.Canceled) {
		s.logger.Error(err, "restapi server - Server - Shutdown - s.eg.Wait")

		shutdownErrors = append(shutdownErrors, err)
	}

	s.logger.Info("restapi server - Server - Shutdown")

	return errors.Join(shutdownErrors...)
}
