package model

type Provider struct {
	ID               string   `gorm:"primaryKey;size:64"`
	Name             string   `gorm:"not null;size:128"`
	Enabled          bool     `gorm:"not null"`
	ConfigurationURL string   `gorm:"not null;size:1024"`
	ClientID         string   `gorm:"not null;size:255"`
	Secret           []byte   `gorm:"not null" json:"-"`
	Scopes           []string `gorm:"not null;serializer:json;type:jsonb"`
	Audiences        []string `gorm:"not null;serializer:json;type:jsonb"`
	Dynamic          bool     `gorm:"not null"`
	RedirectURI      string   `gorm:"not null"`
	Revision         string   `gorm:"not null;type:uuid"`
}

func (Provider) TableName() string { return "oidc_provider" }

type Identity struct {
	Issuer  string   `gorm:"primaryKey;size:1024"`
	Subject string   `gorm:"primaryKey;size:255"`
	UserID  int64    `gorm:"not null;unique"`
	User    *SysUser `gorm:"foreignKey:UserID;constraint:OnDelete:CASCADE"`
}

func (Identity) TableName() string { return "oidc_identity" }
