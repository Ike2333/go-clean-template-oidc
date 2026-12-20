package request

type OIDCClient struct {
	LogoutRedirects []string `json:"postLogoutRedirectUris" validate:"omitempty,max=100,dive,required,max=2048"`
	ID              string   `json:"clientId" validate:"required,max=254"`
	Secret          string   `json:"clientSecret" validate:"omitempty,max=72"`
	Redirects       []string `json:"redirectUris" validate:"required,min=1,max=100,dive,required,max=2048"`
}
type OIDCInteraction struct {
	Challenge string `json:"challenge" validate:"required,max=16384"`
	Stage     string `json:"stage" validate:"omitempty,oneof=LOGIN CONSENT"`
	Password  string `json:"password" validate:"omitempty,max=72"`
	Allow     *bool  `json:"allow"`
	Remember  bool   `json:"remember"`
}
