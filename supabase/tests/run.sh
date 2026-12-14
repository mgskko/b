#!/usr/bin/env bash
# 로컬 Postgres(15+)에서 마이그레이션 + 시드 + 규칙 테스트를 실행합니다.
#   사용: PGHOST=... PGPORT=... PGUSER=postgres ./supabase/tests/run.sh
# 매번 임시 DB(awards_test)를 새로 만들고 지웁니다. 실제 Supabase 프로젝트에는 실행하지 마세요.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=awards_test
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
trap 'psql -q -d postgres -c "drop database if exists $DB" >/dev/null' EXIT
run() { psql -q -X -v ON_ERROR_STOP=1 -d $DB -f "$1"; }
run supabase/tests/supabase_stub.sql
for f in supabase/migrations/*.sql; do run "$f"; done
run supabase/seed.sql
psql -q -X -v ON_ERROR_STOP=1 -o /dev/null -d $DB -f supabase/tests/vote_rules.test.sql 2>&1 | sed -E "s/^psql:[^ ]+ NOTICE: +//"
