#!/usr/bin/env bash
# Runs schema.sql and the access-rule tests against a throwaway local Postgres.
# Usage:  PGHOST=localhost PGPORT=5432 PGUSER=postgres bash supabase/tests/run.sh
# It creates and drops a database called haazri_test, so it never touches your data.
set -euo pipefail
cd "$(dirname "$0")"
DB=haazri_test
psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
# roles are cluster-wide; ignore "already exists"
psql -q -d "$DB" -f supabase_shim.sql 2>&1 | grep -v 'already exists' || true
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f ../schema.sql
# test output (the "ok -" lines) arrives on stderr; query result tables are dropped
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f rls_test.sql 2>&1 >/dev/null | sed -e 's/^psql:[^ ]* //' -e 's/^NOTICE:  //'
psql -q -d postgres -c "drop database $DB"
echo "ALL ACCESS-RULE CHECKS PASSED"
