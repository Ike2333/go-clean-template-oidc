package request

type ReserveImage struct {
	ContentType string `json:"contentType" validate:"required,eq_ignore_case=image/jpeg"`
	Size        int    `json:"size" validate:"required,gt=0"`
}

type ConfirmImage struct {
	ObjectKey string `json:"objectKey" validate:"required,max=81"`
}
