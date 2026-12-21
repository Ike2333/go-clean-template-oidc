package response

type Enrollment struct {
	ExpiresIn        int64 `json:"expiresIn"` // Seconds left until the original sign-in deadline.
	UsernameRequired bool  `json:"usernameRequired"`
}
