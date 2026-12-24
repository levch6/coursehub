#!/bin/sh
# Runs once, on the first start with an empty data folder: the site gets a role that owns its
# database and has no rights over the server, instead of connecting as the superuser.
set -eu
psql --no-psqlrc --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  --set role="$APP_USER" --set password="$APP_PASSWORD" --set db="$POSTGRES_DB" <<'SQL'
CREATE ROLE :"role" LOGIN PASSWORD :'password';
ALTER DATABASE :"db" OWNER TO :"role";
SQL
