package request

// Pagination selects a page of tasks or translation history.
type Pagination struct {
	Limit  int `json:"limit"`
	Offset int `json:"offset"`
}
