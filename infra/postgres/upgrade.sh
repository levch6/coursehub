#!/usr/bin/env bash
# Moves the production data to the PostgreSQL major version that compose.prod.yaml names now.
# Run by the coursehub_core role (-e coursehub_core_postgres_upgrade=true) from the project
# folder; the role starts the stack afterwards.
#
# The new server is filled next to the old one, which keeps running: a dump goes from one into
# the other and every table is compared. Only then do the folders in the volume change places,
# the old one to old/<major>. Until that point a failure costs nothing: the same containers
# start again on the same data. To go back later: stop postgres, swap the two folders, deploy
# the previous commit (changes made since are lost).
set -euo pipefail
umask 077

next=coursehub-postgres-next
compose() { docker compose --file compose.prod.yaml "$@"; }
in_old() { compose exec -T postgres sh -c "$1"; }
in_new() { docker exec -i "$next" sh -c "$1"; }
in_volume() {
  compose run --rm --no-deps -T --workdir /var/lib/postgresql --entrypoint sh postgres -ec "$1"
}

# expanded inside the containers, each of which knows its own superuser
# shellcheck disable=SC2016
psql='psql -XqtA -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
# shellcheck disable=SC2016
major='echo "$PG_MAJOR"'
new=$(in_volume "$major")
old=$(in_old "$major")
dump=backups/pre-postgres-$new.dump
work=$(mktemp -d)
stopped=
finish() {
  status=$?
  rm -rf "$work"
  if [[ "$status" -ne 0 && -n "$stopped" ]]; then
    docker logs --tail 20 "$next" >&2 || true
    docker rm --force --volumes "$next" || true
    in_volume "rm -rf next; if [ -d old/$old ]; then rm -rf $new; mv old/$old $old; fi"
    # shellcheck disable=SC2086 # a list of ids
    docker start $stopped
    echo "upgrade to $new FAILED: the site is back on PostgreSQL $old, nothing was changed" >&2
  fi
}
trap finish EXIT

if [[ "$old" == "$new" ]]; then
  echo "PostgreSQL $new is running already" >&2
  exit 1
fi
in_volume "[ ! -e $new/docker/PG_VERSION ]" || { echo "the volume has data of $new already" >&2; exit 1; }
open=$(echo 'SELECT count(*) FROM scrape_runs WHERE finished_at IS NULL' | in_old "$psql")
if [[ "$open" != 0 ]]; then
  echo "$open sync run(s) open: wait for them to end" >&2
  exit 1
fi

# postgres first: it is also the first to start again
stopped=$(compose ps --quiet postgres; compose ps --quiet web api worker backup)
compose stop web api worker backup
in_old "$psql" < infra/postgres/table-checksums.sql > "$work/old"
[[ -s "$work/old" ]] || { echo 'the old database has no tables' >&2; exit 1; }
# shellcheck disable=SC2016
in_old 'pg_dump -U "$POSTGRES_USER" --format=custom "$POSTGRES_DB"' > "$dump"

in_volume 'rm -rf next'
compose run --detach --no-deps --name "$next" --env PGDATA=/var/lib/postgresql/next/docker postgres
# over TCP: the temporary server of the first start listens on the socket only
for _ in $(seq 60); do
  if in_new 'pg_isready -q -h 127.0.0.1' 2> /dev/null; then break; fi
  sleep 1
done
# as the site's own role: it then owns every table
# shellcheck disable=SC2016
in_new 'pg_restore -U "$APP_USER" -d "$POSTGRES_DB" --exit-on-error --single-transaction --no-owner --no-acl' < "$dump"
echo ANALYZE | in_new "$psql"
in_new "$psql" < infra/postgres/table-checksums.sql > "$work/new"
if ! diff "$work/old" "$work/new"; then
  echo 'the restored tables differ (old < > new)' >&2
  exit 1
fi

docker stop --time 60 "$next"
compose stop postgres
in_volume "rm -rf $new; mkdir -p old $new; mv $old old/$old; mv next/docker $new/docker; rmdir next"
docker rm --volumes "$next"
echo "PostgreSQL $old -> $new: $(wc -l < "$work/new") tables identical; the old data is in old/$old of the volume, its dump in $dump"
