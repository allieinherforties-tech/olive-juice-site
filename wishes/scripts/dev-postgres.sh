#!/usr/bin/env bash
# Local development Postgres for the 13 Wishes data layer (spec D2).
# Creates (if needed) and starts a postgres instance plus the wishes_test
# database, mirroring the CI service container. No Docker required.
set -euo pipefail

CLUSTER="${PG_CLUSTER:-17 main}"

# pg_lsclusters pads columns, so "17  main" (two spaces) is normal —
# build a regex from CLUSTER that tolerates runs of whitespace.
CLUSTER_RE=$(printf '%s' "$CLUSTER" | sed 's/ \+/[[:space:]]+/g')

if ! pg_lsclusters 2>/dev/null | grep -qE "$CLUSTER_RE"; then
  echo "PostgreSQL cluster '$CLUSTER' not found. Install with:"
  echo "  sudo apt-get install -y postgresql postgresql-contrib"
  exit 1
fi

sudo pg_ctlcluster $CLUSTER start 2>/dev/null || true

sudo -u postgres psql -tc "select 1 from pg_database where datname = 'wishes_test'" | grep -q 1 ||
  sudo -u postgres psql -c "create database wishes_test;"

sudo -u postgres psql -c "alter user postgres password 'postgres';" >/dev/null

echo "Postgres ready: ${TEST_DATABASE_URL:-postgresql://postgres:postgres@localhost:5432/wishes_test}"
echo "Run tests: cd wishes && WISH_ENCRYPTION_KEY='<32+ char key>' npm test"
