package usecase_test

import (
	"context"
	"errors"
	"slices"
	"testing"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/evrone/go-clean-template/internal/usecase/translation"
	"github.com/stretchr/testify/require"
	"go.uber.org/mock/gomock"
)

var errInternalServErr = errors.New("internal server error")

func newTranslationUseCase(t *testing.T) (usecase.Translation, *MockTranslationRepo, *MockTranslationWebAPI) {
	t.Helper()

	ctrl := gomock.NewController(t)

	repo := NewMockTranslationRepo(ctrl)
	webAPI := NewMockTranslationWebAPI(ctrl)

	useCase := translation.New(repo, webAPI)

	return useCase, repo, webAPI
}

func TestHistory(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name                  string
		limit, offset         int
		wantLimit, wantOffset int
		rows                  []entity.Translation
		total                 int
		err                   error
	}{
		{name: "default page", wantLimit: 10},
		{name: "negative values", limit: -1, offset: -2, wantLimit: 10},
		{
			name: "partial page", limit: 2, offset: 4, wantLimit: 2, wantOffset: 4,
			rows: []entity.Translation{{Original: "hello"}}, total: 5,
		},
		{name: "past last page", limit: 2, offset: 6, wantLimit: 2, wantOffset: 6, total: 5},
		{name: "repository error", wantLimit: 10, err: errInternalServErr},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()

			uc, repo, _ := newTranslationUseCase(t)
			repo.EXPECT().GetHistory(gomock.Any(), _testUserID, tt.wantLimit, tt.wantOffset).
				Return(tt.rows, tt.total, tt.err)

			got, err := uc.History(t.Context(), _testUserID, tt.limit, tt.offset)
			if !errors.Is(err, tt.err) || got.Total != tt.total || !slices.Equal(got.History, tt.rows) {
				t.Errorf("History(%d, %d, %d) = (%+v, %v), want (%v, total %d, %v)",
					_testUserID, tt.limit, tt.offset, got, err, tt.rows, tt.total, tt.err)
			}
		})
	}
}

func TestTranslate(t *testing.T) {
	t.Parallel()

	t.Run("empty result", func(t *testing.T) {
		t.Parallel()

		uc, repo, webAPI := newTranslationUseCase(t)
		webAPI.EXPECT().Translate(gomock.Any(), entity.Translation{}).Return(entity.Translation{}, nil)
		repo.EXPECT().Store(gomock.Any(), _testUserID, entity.Translation{}).Return(nil)

		res, err := uc.Translate(context.Background(), _testUserID, entity.Translation{})

		require.EqualValues(t, entity.Translation{}, res)
		require.NoError(t, err)
	})

	t.Run("web API error", func(t *testing.T) {
		t.Parallel()

		uc, _, webAPI := newTranslationUseCase(t)
		webAPI.EXPECT().Translate(gomock.Any(), entity.Translation{}).Return(entity.Translation{}, errInternalServErr)

		res, err := uc.Translate(context.Background(), _testUserID, entity.Translation{})

		require.EqualValues(t, entity.Translation{}, res)
		require.ErrorIs(t, err, errInternalServErr)
	})

	t.Run("repo error", func(t *testing.T) {
		t.Parallel()

		uc, repo, webAPI := newTranslationUseCase(t)
		webAPI.EXPECT().Translate(gomock.Any(), entity.Translation{}).Return(entity.Translation{}, nil)
		repo.EXPECT().Store(gomock.Any(), _testUserID, entity.Translation{}).Return(errInternalServErr)

		res, err := uc.Translate(context.Background(), _testUserID, entity.Translation{})

		require.EqualValues(t, entity.Translation{}, res)
		require.ErrorIs(t, err, errInternalServErr)
	})
}
