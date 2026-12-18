package rbac

import (
	"context"
	"fmt"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
)

const _batchSize = 100

type Media struct {
	Storage                   repo.MediaStorage
	Queue                     repo.MediaQueue
	MaxSize                   int64
	AvatarTTL, LogoTTL, Grace time.Duration
}

func mayEditImage(a *entity.Access, orgID int64) bool {
	if orgID == 0 {
		return a.Actor.Personal
	}

	org := a.Organization(orgID)

	return org != nil && a.Actor.Permission == entity.OrgModify && a.Manage(orgID) && (org.Code != entity.GlobalCode || a.InGlobal())
}

func (uc *UseCase) Image(ctx context.Context, key string) ([]byte, error) {
	data, err := uc.repo.Image(ctx, key)
	if err != nil {
		return nil, fmt.Errorf("RBAC - Image: %w", err)
	}

	return data, nil
}

func imageTarget(owner, orgID int64) entity.MediaObject {
	if orgID != 0 {
		return entity.MediaObject{Scene: entity.Logo, TargetID: orgID}
	}

	return entity.MediaObject{Scene: entity.Avatar, TargetID: owner}
}

func (uc *UseCase) Reserve(ctx context.Context, a *entity.Access, orgID int64, size int) (*entity.Upload, error) {
	m := uc.media
	if size <= 0 || int64(size) > m.MaxSize {
		return nil, entity.ErrInvalidInput
	}

	obj := imageTarget(a.Actor.ID, orgID)
	obj.Key = obj.NewKey(a.Actor.ID)
	obj.Size = int64(size)

	ttl := m.AvatarTTL
	if orgID != 0 {
		ttl = m.LogoTTL
	}

	var target *entity.Upload

	err := uc.mutate(ctx, a.Actor, func(_ repo.RBACRepo, access *entity.Access) error {
		if !mayEditImage(access, orgID) {
			return entity.ErrForbidden
		}

		signed, err := m.Storage.Presign(ctx, &obj, ttl)
		if err != nil {
			return fmt.Errorf("RBAC - presign: %w", err)
		}

		target = signed

		return m.Queue.Register(ctx, &obj, signed.ExpiresAt.Add(m.Grace))
	})
	if err != nil {
		return nil, fmt.Errorf("RBAC - reserve: %w", err)
	}

	return target, nil
}

func (uc *UseCase) Attach(ctx context.Context, actor entity.Actor, orgID int64, key string) error {
	obj := imageTarget(actor.ID, orgID)

	obj.Key = key
	if key != "" && !obj.ValidKey(actor.ID) {
		return entity.ErrInvalidInput
	}

	err := uc.mutate(ctx, actor, func(tx repo.RBACRepo, a *entity.Access) error {
		if !mayEditImage(a, orgID) {
			return entity.ErrForbidden
		}

		current := a.Account.Avatar
		if orgID != 0 {
			current = a.Organization(orgID).Logo
		}

		if attachedKey(current, key) {
			return nil
		}

		if err := uc.media.prepare(ctx, &obj, current); err != nil {
			return err
		}

		return tx.Attach(ctx, &obj)
	})
	if err != nil {
		return fmt.Errorf("RBAC - attach: %w", err)
	}
	// If the process dies here the worker rechecks PostgreSQL before deletion.
	if obj.Size > 0 {
		if err := uc.media.Queue.Confirmed(context.WithoutCancel(ctx), &obj); err != nil {
			return fmt.Errorf("RBAC - finish confirmation: %w", err)
		}
	}

	return nil
}

func (m *Media) prepare(ctx context.Context, obj *entity.MediaObject, current *string) error {
	if obj.Key == "" {
		return m.remove(ctx, obj, current)
	}

	expected, err := m.Queue.Pending(ctx, obj)
	if err != nil {
		return err
	}

	obj.Size = expected

	matches, err := m.Storage.Matches(ctx, obj)
	if err != nil {
		return fmt.Errorf("RBAC - verify upload: %w", err)
	}

	if !matches {
		return entity.ErrConflict
	}

	return m.schedule(ctx, *obj, current)
}

func (m *Media) remove(ctx context.Context, obj *entity.MediaObject, current *string) error {
	if err := m.Queue.Invalidate(ctx, obj); err != nil {
		return err
	}

	return m.schedule(ctx, *obj, current)
}

func (m *Media) schedule(ctx context.Context, obj entity.MediaObject, current *string) error {
	if current == nil {
		return nil
	}

	obj.Key = *current
	if !obj.ValidKey(0) {
		return nil
	}

	return m.Queue.Schedule(ctx, &obj)
}

func (uc *UseCase) detachDeleted(ctx context.Context, tx repo.RBACRepo, code string, ids []int64) error {
	var scene entity.MediaScene

	switch code {
	case entity.UserRemove:
		scene = entity.Avatar
	case entity.OrgRemove:
		scene = entity.Logo
	default:
		return nil
	}

	refs, err := tx.References(ctx, scene, ids)
	if err != nil {
		return err
	}

	for _, id := range ids {
		obj := entity.MediaObject{TargetID: id, Scene: scene}

		key := refs[id]
		if err := uc.media.remove(ctx, &obj, &key); err != nil {
			return err
		}
	}

	return nil
}

// Each claimed batch is leased for one minute. Failed deletions remain in the
// sorted set so another worker can retry them even after a process restart.
func (uc *UseCase) CleanMedia(ctx context.Context) error {
	deadline := time.Now().Add(time.Minute)
	for time.Now().Before(deadline) {
		items, err := uc.media.Queue.Claim(ctx, _batchSize)
		if err != nil {
			return fmt.Errorf("RBAC - clean media - claim: %w", err)
		}

		if len(items) == 0 {
			return nil
		}

		if err := uc.cleanBatch(ctx, items); err != nil {
			return fmt.Errorf("RBAC - clean media: %w", err)
		}

		if len(items) < _batchSize {
			return nil
		}
	}

	return nil
}

func (uc *UseCase) cleanBatch(ctx context.Context, items []entity.MediaObject) error {
	var detached []entity.MediaObject

	err := uc.repo.Mutate(ctx, func(tx repo.RBACRepo) error {
		attached, pending, err := classify(ctx, tx, items)
		if err != nil {
			return err
		}

		detached = pending

		return uc.media.Queue.Acknowledge(ctx, attached)
	})
	if err != nil || len(detached) == 0 {
		return err
	}

	keys := make([]string, len(detached))
	for i := range detached {
		keys[i] = detached[i].Key
	}

	failed, err := uc.media.Storage.Delete(ctx, keys)
	if err != nil {
		return err
	}

	done := make([]entity.MediaObject, 0, len(keys))

	for _, obj := range detached {
		if !failed[obj.Key] {
			done = append(done, obj)
		}
	}

	return uc.media.Queue.Acknowledge(ctx, done)
}

func classify(ctx context.Context, tx repo.RBACRepo, items []entity.MediaObject) (attached, detached []entity.MediaObject, failure error) {
	ids := make(map[entity.MediaScene][]int64)

	for _, obj := range items {
		if !obj.ValidKey(0) {
			return nil, nil, entity.ErrInvalidInput
		}

		ids[obj.Scene] = append(ids[obj.Scene], obj.TargetID)
	}

	refs := make(map[entity.MediaScene]map[int64]string)

	for scene, targets := range ids {
		current, err := tx.References(ctx, scene, targets)
		if err != nil {
			return nil, nil, err
		}

		refs[scene] = current
	}

	for _, obj := range items {
		if refs[obj.Scene][obj.TargetID] == obj.Key {
			attached = append(attached, obj)
		} else {
			detached = append(detached, obj)
		}
	}

	return attached, detached, nil
}

func (m *Media) clear(ctx context.Context, tx repo.RBACRepo, obj entity.MediaObject, current *string) error {
	if err := m.remove(ctx, &obj, current); err != nil {
		return err
	}

	return tx.Attach(ctx, &obj)
}

func attachedKey(current *string, key string) bool {
	return key != "" && current != nil && *current == key
}
