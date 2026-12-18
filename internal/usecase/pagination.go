package usecase

const _defaultLimit = 10

// NormalizePagination applies the same defaults to task lists and translation history.
func NormalizePagination(limit, offset int) (pageLimit, pageOffset int) {
	if limit <= 0 {
		limit = _defaultLimit
	}

	return limit, max(0, offset)
}
