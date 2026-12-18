//go:build !linux

package runtimeinfo

import "time"

func read() sample { return sample{at: time.Now(), load: -1} }
