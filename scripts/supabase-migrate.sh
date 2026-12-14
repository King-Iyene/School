#!/usr/bin/env bash
# Dump the old Supabase database (roles, schema, data incl. auth users) and restore it into a new project.
# Usage:  OLD_DB_URL=... NEW_DB_URL=... ./scripts/supabase-migrate.sh dump|restore
# Needs the Supabase CLI and psql. Connection strings must never be committed.
set -euo pipefail
DIR="${MIGRATION_DIR:-./migration-dump}"

case "${1:-}" in
  dump)
    : "${OLD_DB_URL:?set OLD_DB_URL}"
    mkdir -p "$DIR"
    supabase db dump --db-url "$OLD_DB_URL" -f "$DIR/roles.sql" --role-only
    supabase db dump --db-url "$OLD_DB_URL" -f "$DIR/schema.sql"
    supabase db dump --db-url "$OLD_DB_URL" -f "$DIR/data.sql" --use-copy --data-only
    echo "Dump written to $DIR (contains user data and password hashes - keep it private, delete when done)."
    ;;
  restore)
    : "${NEW_DB_URL:?set NEW_DB_URL}"
    [ -f "$DIR/data.sql" ] || { echo "No dump in $DIR - run '$0 dump' first"; exit 1; }
    read -r -p "Restore into the NEW project now? This must be an empty project. [y/N] " ok
    [ "$ok" = "y" ] || exit 1
    psql --single-transaction --variable ON_ERROR_STOP=1 \
      --file "$DIR/roles.sql" \
      --file "$DIR/schema.sql" \
      --command 'SET session_replication_role = replica' \
      --file "$DIR/data.sql" \
      --dbname "$NEW_DB_URL"
    echo "Restore finished. Now check row counts (see docs/supabase-migration.md step 2)."
    ;;
  *)
    echo "Usage: $0 dump|restore"; exit 1 ;;
esac
