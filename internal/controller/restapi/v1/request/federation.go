package request

type Provider struct {
	ID               string   `json:"providerId" validate:"required,max=64"`
	Name             string   `json:"displayName" validate:"required,max=128"`
	Enabled          bool     `json:"enabled"`
	ConfigurationURL string   `json:"configurationUrl" validate:"required,max=1024,url"`
	ClientID         string   `json:"clientId" validate:"required,max=255"`
	Secret           string   `json:"clientSecret" validate:"max=4096"`
	Scopes           []string `json:"scopes" validate:"required,min=1,max=64,dive,required,max=255"`
	Audiences        []string `json:"otherAudiences" validate:"max=64,dive,required,max=255"`
	Dynamic          bool     `json:"dynamicRedirect"`
	RedirectURI      string   `json:"redirectUri" validate:"max=2048"`
	Revision         string   `json:"revision" validate:"omitempty,uuid4"`
}

type Callback struct {
	State string `json:"state" validate:"required,uuid4"`
	Code  string `json:"code" validate:"required,max=16384"`
}

type CompleteSignIn struct {
	State    string `json:"state" validate:"required,uuid4"`
	Username string `json:"username" validate:"required,max=64"`
}
