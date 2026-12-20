package request

type Register struct {
	Username string `json:"username" validate:"required,max=64"`
	Email    string `json:"email" validate:"omitempty,email,max=256"`
	Password string `json:"password" validate:"required,min=8,max=72"`
} // @name v1.Register

type Login struct {
	LoginChallenge string `json:"loginChallenge" validate:"omitempty,max=16384"`
	Username       string `json:"username" validate:"required_without=Email,max=64"`
	Email          string `json:"email" validate:"required_without=Username,omitempty,email"`
	Password       string `json:"password" validate:"required,max=72"`
} // @name v1.Login

type Username struct {
	Name string `form:"username" validate:"required,max=64"`
}

type Password struct {
	Old string `json:"originalPwd" validate:"required,max=72"`
	New string `json:"newPwd" validate:"required,min=8,max=72"`
}
