package response

// Token -.
type Token struct {
	Access    string `json:"accessToken"`
	Type      string `json:"tokenType"`
	ExpiresIn int64  `json:"expiresIn"`
	// Token preserves compatibility with existing REST clients.
	Token string `json:"token" example:"eyJhbGciOiJIUzI1NiIs..."`
} // @name v1.Token

type Username struct {
	Username  string `json:"username"`
	Available bool   `json:"available"`
}
