// Package redis configures the shared Redis client.
package redis

import (
	"time"

	goredis "github.com/redis/go-redis/v9"
)

const (
	_resp2   = 2
	_timeout = 500 * time.Millisecond
)

func New(address, password string) *goredis.Client {
	return goredis.NewClient(&goredis.Options{Addr: address, Password: password, DialTimeout: _timeout, ReadTimeout: _timeout, WriteTimeout: _timeout, MaxRetries: -1, ContextTimeoutEnabled: true, Protocol: _resp2})
}
