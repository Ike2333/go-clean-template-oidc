package v1

import (
	"context"
	"fmt"

	"github.com/evrone/go-clean-template/internal/controller/amqp_rpc/v1/request"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/pkg/rabbitmq/rmq_rpc/server"
	"github.com/goccy/go-json"
	amqp "github.com/rabbitmq/amqp091-go"
)

func (r *V1) getHistory() server.CallHandler {
	return func(ctx context.Context, d *amqp.Delivery) (any, error) {
		userID, data, err := extractUserID(d, r.j)
		if err != nil {
			return nil, fmt.Errorf("amqp_rpc - V1 - getHistory - auth: %w", err)
		}

		var req request.Pagination

		if len(data) > 0 {
			if err = json.Unmarshal(data, &req); err != nil {
				return nil, fmt.Errorf("amqp_rpc - V1 - getHistory - json.Unmarshal: %w", err)
			}
		}

		if err = r.v.Struct(req); err != nil {
			return nil, fmt.Errorf("amqp_rpc - V1 - getHistory - validation: %w", err)
		}

		translationHistory, err := r.t.History(ctx, userID, req.Limit, req.Offset)
		if err != nil {
			r.l.Error(err, "amqp_rpc - V1 - getHistory")

			return nil, fmt.Errorf("amqp_rpc - V1 - getHistory: %w", err)
		}

		return translationHistory, nil
	}
}

func (r *V1) translate() server.CallHandler {
	return func(ctx context.Context, d *amqp.Delivery) (any, error) {
		userID, data, err := extractUserID(d, r.j)
		if err != nil {
			return nil, fmt.Errorf("amqp_rpc - V1 - translate - auth: %w", err)
		}

		var req request.Translate

		err = json.Unmarshal(data, &req)
		if err != nil {
			return nil, fmt.Errorf("amqp_rpc - V1 - translate - json.Unmarshal: %w", err)
		}

		if err = r.v.Struct(req); err != nil {
			return nil, fmt.Errorf("amqp_rpc - V1 - translate - validation: %w", err)
		}

		translation, err := r.t.Translate(ctx, userID, entity.Translation{
			Source:      req.Source,
			Destination: req.Destination,
			Original:    req.Original,
		})
		if err != nil {
			r.l.Error(err, "amqp_rpc - V1 - translate")

			return nil, fmt.Errorf("amqp_rpc - V1 - translate: %w", err)
		}

		return translation, nil
	}
}
