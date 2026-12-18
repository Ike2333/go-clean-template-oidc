package request

import (
	"net/url"
	"strconv"
)

// Pagination selects a page of tasks or translation history.
type Pagination struct {
	Limit  int
	Offset int
}

// NewPagination keeps the v1 fallback for malformed numbers independent for each parameter.
func NewPagination(query url.Values) Pagination {
	return Pagination{
		Limit:  intOrZero(query.Get("limit")),
		Offset: intOrZero(query.Get("offset")),
	}
}

func intOrZero(value string) int {
	n, err := strconv.Atoi(value)
	if err != nil {
		return 0
	}

	return n
}
