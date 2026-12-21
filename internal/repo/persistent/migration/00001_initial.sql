-- +goose Up
-- This forward-only baseline also adopts databases previously initialized by GORM.
-- Never drop existing application data when adopting the schema.

CREATE TABLE IF NOT EXISTS api_permission (
    id bigserial NOT NULL,
    code varchar(128) NOT NULL,
    PRIMARY KEY (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_permission_code ON api_permission (code);

CREATE TABLE IF NOT EXISTS sys_organization (
    id bigserial NOT NULL,
    version bigint DEFAULT 0 NOT NULL,
    code varchar(64) NOT NULL,
    name varchar(128) NOT NULL,
    logo varchar(81),
    description varchar(512),
    status varchar(16) DEFAULT 'ENABLED' NOT NULL,
    parent_id bigint,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT chk_sys_organization_status CHECK (status IN ('ENABLED', 'DISABLED')),
    PRIMARY KEY (id),
    CONSTRAINT fk_organization_parent FOREIGN KEY (parent_id) REFERENCES sys_organization(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_organization_parent ON sys_organization (parent_id);
CREATE INDEX IF NOT EXISTS idx_organization_status ON sys_organization (status);
CREATE UNIQUE INDEX IF NOT EXISTS uk_organization_code ON sys_organization (code);

CREATE TABLE IF NOT EXISTS sys_role (
    id bigserial NOT NULL,
    version bigint DEFAULT 0 NOT NULL,
    name varchar(64) NOT NULL,
    code varchar(129) NOT NULL,
    description varchar(512) DEFAULT '',
    status varchar(16) DEFAULT 'ENABLED' NOT NULL,
    disabled_by_org boolean DEFAULT false NOT NULL,
    organization_id bigint NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT chk_sys_role_status CHECK (status IN ('ENABLED', 'DISABLED')),
    PRIMARY KEY (id),
    CONSTRAINT fk_role_organization FOREIGN KEY (organization_id) REFERENCES sys_organization(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_roles_organization ON sys_role (organization_id);
CREATE INDEX IF NOT EXISTS idx_roles_status ON sys_role (status);
CREATE UNIQUE INDEX IF NOT EXISTS uk_role_code ON sys_role (code);

CREATE TABLE IF NOT EXISTS sys_user (
    id bigserial NOT NULL,
    version bigint DEFAULT 0 NOT NULL,
    username varchar(255) NOT NULL,
    password_hash varchar(255) NOT NULL,
    alias varchar(128),
    bio varchar(512),
    avatar varchar(81),
    email varchar(256),
    default_password boolean DEFAULT false NOT NULL,
    status varchar(16) DEFAULT 'ENABLED' NOT NULL,
    created_by varchar(255),
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT chk_sys_user_status CHECK (status IN ('ENABLED', 'DISABLED')),
    PRIMARY KEY (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_user_email ON sys_user (email);
CREATE UNIQUE INDEX IF NOT EXISTS uk_user_username ON sys_user (username);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id bigint NOT NULL,
    permission_id bigint NOT NULL,
    PRIMARY KEY (role_id, permission_id),
    CONSTRAINT fk_role_permissions_api_permission FOREIGN KEY (permission_id) REFERENCES api_permission(id) ON DELETE RESTRICT,
    CONSTRAINT fk_role_permissions_sys_role FOREIGN KEY (role_id) REFERENCES sys_role(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id bigint NOT NULL,
    role_id bigint NOT NULL,
    PRIMARY KEY (user_id, role_id),
    CONSTRAINT fk_user_roles_sys_role FOREIGN KEY (role_id) REFERENCES sys_role(id) ON DELETE RESTRICT,
    CONSTRAINT fk_user_roles_sys_user FOREIGN KEY (user_id) REFERENCES sys_user(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS media (
    key varchar(36) NOT NULL,
    owner bigint NOT NULL,
    organization_id bigint NOT NULL,
    digest varchar(64) NOT NULL,
    size bigint NOT NULL,
    expires_at timestamptz NOT NULL,
    data bytea,
    confirmed boolean NOT NULL,
    PRIMARY KEY (key)
);
CREATE INDEX IF NOT EXISTS idx_media_expires_at ON media (expires_at);
CREATE INDEX IF NOT EXISTS idx_media_organization_id ON media (organization_id);
CREATE INDEX IF NOT EXISTS idx_media_owner ON media (owner);

CREATE TABLE IF NOT EXISTS sessions (
    id varchar(36) NOT NULL,
    family varchar(36) NOT NULL,
    user_id bigint NOT NULL,
    digest varchar(64) NOT NULL,
    spent boolean,
    expires_at timestamptz,
    deadline timestamptz,
    PRIMARY KEY (id),
    CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES sys_user(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sessions_deadline ON sessions (deadline);
CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_digest ON sessions (digest);
CREATE INDEX IF NOT EXISTS idx_sessions_family ON sessions (family);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions (user_id);

CREATE TABLE IF NOT EXISTS login_logs (
    id bigserial NOT NULL,
    user_id bigint NOT NULL,
    username varchar(255) NOT NULL,
    login_method varchar(20) NOT NULL,
    login_at timestamptz NOT NULL,
    ip text,
    user_agent text,
    PRIMARY KEY (id)
);
CREATE INDEX IF NOT EXISTS idx_login_logs_login_at ON login_logs (login_at);
CREATE INDEX IF NOT EXISTS idx_login_logs_user_id ON login_logs (user_id);

CREATE TABLE IF NOT EXISTS monitor_visitor_hour (
    hour_start timestamptz NOT NULL,
    visits bigint,
    total_visitors bigint,
    merged_at timestamptz,
    PRIMARY KEY (hour_start)
);

CREATE TABLE IF NOT EXISTS tasks (
    id uuid NOT NULL,
    user_id bigint NOT NULL,
    title varchar(255) NOT NULL,
    description text DEFAULT '',
    status varchar(20) DEFAULT 'todo' NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_tasks_user FOREIGN KEY (user_id) REFERENCES sys_user(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks (user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_user_status ON tasks (user_id, status);

CREATE TABLE IF NOT EXISTS history (
    id serial NOT NULL,
    user_id bigint NOT NULL,
    source varchar(255),
    destination varchar(255),
    original varchar(255),
    translation varchar(255),
    created_at timestamp DEFAULT now() NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_history_user FOREIGN KEY (user_id) REFERENCES sys_user(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_history_user_id ON history (user_id);
