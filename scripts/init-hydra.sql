-- The official Postgres entrypoint runs this only for an empty data directory.
-- Use psql's literal quoting for the password, including on manual upgrades.
\set ON_ERROR_STOP on
\getenv hydra_password HYDRA_DB_PASSWORD

SELECT format('CREATE ROLE hydra LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD %L', :'hydra_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hydra')
\gexec

SELECT 'CREATE DATABASE hydra OWNER hydra'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'hydra')
\gexec

REVOKE CONNECT ON DATABASE hydra FROM PUBLIC;
