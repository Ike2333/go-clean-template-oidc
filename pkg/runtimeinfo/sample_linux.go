package runtimeinfo

import (
	"time"

	"github.com/prometheus/procfs"
)

func read() sample {
	result := sample{at: time.Now(), load: -1}

	fs, err := procfs.NewDefaultFS()
	if err != nil {
		return result
	}

	if load, err := fs.LoadAvg(); err == nil {
		result.load = load.Load1
	}

	if host, err := fs.Stat(); err == nil {
		cpu := host.CPUTotal
		result.busy = cpu.User + cpu.Nice + cpu.System + cpu.IRQ + cpu.SoftIRQ + cpu.Steal
		result.total = result.busy + cpu.Idle + cpu.Iowait
	}

	self, err := fs.Self()
	if err != nil {
		return result
	}

	if process, err := self.Stat(); err == nil {
		result.process = process.CPUTime()
	}

	return result
}
