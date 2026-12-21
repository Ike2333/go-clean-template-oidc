-- +goose Up
CREATE TABLE oidc_provider (
    id varchar(64) PRIMARY KEY,
    name varchar(128) NOT NULL,
    enabled boolean NOT NULL,
    configuration_url varchar(1024) NOT NULL,
    client_id varchar(255) NOT NULL,
    secret bytea NOT NULL,
    scopes jsonb NOT NULL,
    audiences jsonb NOT NULL,
    dynamic boolean NOT NULL,
    redirect_uri text NOT NULL,
    revision uuid NOT NULL
);

-- A provider may be disabled, renamed or removed without releasing a binding.
CREATE TABLE oidc_identity (
    issuer varchar(1024) NOT NULL,
    subject varchar(255) NOT NULL,
    user_id bigint NOT NULL UNIQUE REFERENCES sys_user(id) ON DELETE CASCADE,
    PRIMARY KEY (issuer, subject)
);
