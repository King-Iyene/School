# Windows PowerShell version of supabase-migrate.sh
# Dump the old Supabase database (roles, schema, data incl. auth users) and restore it into a new project.
#
#   $env:OLD_DB_URL = '<old connection string>'
#   $env:NEW_DB_URL = '<new connection string>'
#   .\scripts\supabase-migrate.ps1 dump
#   .\scripts\supabase-migrate.ps1 restore
#
# Needs: Docker Desktop (running) for `supabase db dump`, Node.js (uses npx supabase) and psql (PostgreSQL client tools) on PATH.
# Use the "Session pooler" connection string from Dashboard -> Connect (the direct db.<ref>.supabase.co host is IPv6-only and often fails).
# Connection strings contain passwords: never paste them into chat or commit them.
param([Parameter(Mandatory = $true)][ValidateSet('dump', 'restore')][string]$Action)
$ErrorActionPreference = 'Stop'
$dir = if ($env:MIGRATION_DIR) { $env:MIGRATION_DIR } else { '.\migration-dump' }

if ($Action -eq 'dump') {
  if (-not $env:OLD_DB_URL) { throw 'Set $env:OLD_DB_URL first' }
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  npx supabase db dump --db-url $env:OLD_DB_URL -f "$dir\roles.sql" --role-only
  if ($LASTEXITCODE) { throw 'roles dump failed' }
  npx supabase db dump --db-url $env:OLD_DB_URL -f "$dir\schema.sql"
  if ($LASTEXITCODE) { throw 'schema dump failed' }
  npx supabase db dump --db-url $env:OLD_DB_URL -f "$dir\data.sql" --use-copy --data-only
  if ($LASTEXITCODE) { throw 'data dump failed' }
  Write-Host "Dump written to $dir (contains user data and password hashes - keep it private, delete when done)."
}
else {
  if (-not $env:NEW_DB_URL) { throw 'Set $env:NEW_DB_URL first' }
  if (-not (Test-Path "$dir\data.sql")) { throw "No dump in $dir - run '.\scripts\supabase-migrate.ps1 dump' first" }
  $ok = Read-Host 'Restore into the NEW project now? It must be an empty project. [y/N]'
  if ($ok -ne 'y') { exit 1 }
  psql --single-transaction --variable ON_ERROR_STOP=1 `
    --file "$dir\roles.sql" --file "$dir\schema.sql" `
    --command 'SET session_replication_role = replica' --file "$dir\data.sql" `
    --dbname $env:NEW_DB_URL
  if ($LASTEXITCODE) { throw 'restore failed' }
  Write-Host 'Restore finished. Now check row counts (see docs/supabase-migration.md step 2).'
}
