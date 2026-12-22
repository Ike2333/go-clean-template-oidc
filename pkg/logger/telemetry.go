package logger

import (
	"time"

	"github.com/rs/zerolog"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/log"
)

type telemetryHook struct {
	sink log.Logger
}

func (h telemetryHook) Run(e *zerolog.Event, level zerolog.Level, message string) {
	var record log.Record

	record.SetTimestamp(time.Now())
	record.SetSeverityText(level.String())
	record.SetSeverity(severity(level))
	record.SetBody(attribute.StringValue(message))
	h.sink.Emit(e.GetCtx(), record)
}

func severity(level zerolog.Level) log.Severity {
	switch level {
	case zerolog.TraceLevel:
		return log.SeverityTrace
	case zerolog.DebugLevel:
		return log.SeverityDebug
	case zerolog.InfoLevel:
		return log.SeverityInfo
	case zerolog.WarnLevel:
		return log.SeverityWarn
	case zerolog.ErrorLevel:
		return log.SeverityError
	case zerolog.FatalLevel, zerolog.PanicLevel:
		return log.SeverityFatal
	case zerolog.NoLevel, zerolog.Disabled:
		return log.SeverityUndefined
	}

	return log.SeverityUndefined
}
