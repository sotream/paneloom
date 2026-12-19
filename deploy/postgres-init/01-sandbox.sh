#!/bin/sh
# Runs once, on a fresh data volume (docker-entrypoint-initdb.d). Creates the CSV sandbox database and its two
# roles: a writer that only the CSV loader uses, and a reader that only selects. Neither can connect to the
# application database. Passwords come from the environment of the postgres service (required variables of compose.yaml).
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  -v app_db="$POSTGRES_DB" -v writer_pw="$SANDBOX_WRITER_PASSWORD" -v reader_pw="$SANDBOX_READER_PASSWORD" <<'SQL'
CREATE ROLE paneloom_sandbox_writer LOGIN PASSWORD :'writer_pw';
CREATE ROLE paneloom_sandbox_reader LOGIN PASSWORD :'reader_pw';
CREATE DATABASE paneloom_sandbox;
REVOKE CONNECT ON DATABASE paneloom_sandbox FROM PUBLIC;
GRANT CONNECT, CREATE ON DATABASE paneloom_sandbox TO paneloom_sandbox_writer;
GRANT CONNECT ON DATABASE paneloom_sandbox TO paneloom_sandbox_reader;
REVOKE CONNECT ON DATABASE :"app_db" FROM PUBLIC;
REVOKE CONNECT ON DATABASE postgres FROM PUBLIC;
SQL
