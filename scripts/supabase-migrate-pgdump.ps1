# Windows PowerShell migration WITHOUT Docker: uses pg_dump + psql only.
# Copies: public schema (tables, RLS policies, functions, triggers) + all public data, auth users + identities (same UUIDs and
# password hashes), storage RLS policies and the triggers on auth.users. Storage FILES are copied separately (migrate-storage.mjs).
#
#   $env:OLD_DB_URL = '<old Session pooler connection string>'
#   $env:NEW_DB_URL = '<new Session pooler connection string>'
#   .\scripts\supabase-migrate-pgdump.ps1 dump
#   .\scripts\supabase-migrate-pgdump.ps1 restore
#
# Needs pg_dump and psql on PATH (PostgreSQL "Command Line Tools"; use version 15 or newer, at least your Supabase Postgres version).
# Connection strings contain passwords: never paste them into chat or commit them.
param([Parameter(Mandatory = $true)][ValidateSet('dump', 'restore')][string]$Action)
$ErrorActionPreference = 'Stop'
$dir = if ($env:MIGRATION_DIR) { $env:MIGRATION_DIR } else { '.\migration-dump' }
# Optional: read OLD_DB_URL / NEW_DB_URL from a local, git-ignored file named .migration-urls (one KEY=value per line, no quotes needed)
$cfgFile = Join-Path (Get-Location).Path '.migration-urls'
if (Test-Path $cfgFile) {
  foreach ($line in [IO.File]::ReadAllLines($cfgFile)) {
    if ($line -match '^\s*(OLD_DB_URL|NEW_DB_URL)\s*=\s*(.+?)\s*$') {
      [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim('"', "'"), 'Process')
    }
  }
}
# .NET file calls resolve relative paths against the process folder, not PowerShell's current folder -> use an absolute path
if (-not [IO.Path]::IsPathRooted($dir)) { $dir = Join-Path (Get-Location).Path $dir }
$utf8 = New-Object System.Text.UTF8Encoding($false)

# Find the PostgreSQL tools even when they are not on PATH (default Windows install locations, newest version first)
if (-not (Get-Command pg_dump -ErrorAction SilentlyContinue)) {
  $bin = Get-ChildItem 'C:\Program Files\PostgreSQL', 'C:\Program Files (x86)\PostgreSQL' -Directory -ErrorAction SilentlyContinue |
    Sort-Object { [int]($_.Name -replace '\D', '') } -Descending |
    ForEach-Object { Join-Path $_.FullName 'bin' } | Where-Object { Test-Path (Join-Path $_ 'pg_dump.exe') } | Select-Object -First 1
  if ($bin) { $env:Path += ";$bin"; Write-Host "Using PostgreSQL tools from $bin" }
}
foreach ($tool in 'pg_dump', 'psql') {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool not found on PATH - install the PostgreSQL command line tools and reopen PowerShell" }
}
# Prompts for a value without echoing it (so a password is not left on screen)
function Read-Secret([string]$prompt) {
  $secure = Read-Host $prompt -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
# A usable connection string looks like postgresql://user:password@host:port/postgres (no quotes, no spaces, no [YOUR-PASSWORD] placeholder)
function Test-DbUrl([string]$u) { return ($u -match '^postgres(ql)?://[^\s''"]+@[^\s''"]+/[^\s''"]+$') -and ($u -notmatch '\[YOUR-PASSWORD\]') }
function Get-DbUrl([string]$name, [string]$label) {
  $cur = [Environment]::GetEnvironmentVariable($name, 'Process')
  if ($cur -and (Test-DbUrl $cur)) { return $cur }
  if ($cur) { Write-Host "$name is set but is not a valid connection string - ignoring it." }
  $v = Read-Secret "Paste the $label project connection string (input is hidden), then press Enter"
  if (-not (Test-DbUrl $v)) { throw "That is not a valid connection string. It must look like postgresql://postgres.<ref>:<password>@<host>:5432/postgres - with your real password instead of [YOUR-PASSWORD], and no quotes." }
  [Environment]::SetEnvironmentVariable($name, $v, 'Process')
  return $v
}
function Run([string]$what, [scriptblock]$cmd) {
  & $cmd
  if ($LASTEXITCODE -ne 0) { throw "$what failed (exit $LASTEXITCODE)" }
}

if ($Action -eq 'dump') {
  $null = Get-DbUrl 'OLD_DB_URL' 'OLD'
  New-Item -ItemType Directory -Force -Path $dir | Out-Null

  # SQL that writes CREATE POLICY / CREATE TRIGGER statements for objects living outside the public schema.
  [IO.File]::WriteAllText("$dir\q-storage-policies.sql", @'
select format('create policy %I on %I.%I as %s for %s to %s%s%s;', policyname, schemaname, tablename, permissive, cmd, array_to_string(roles, ', '), coalesce(' using (' || qual || ')', ''), coalesce(' with check (' || with_check || ')', '')) from pg_policies where schemaname = 'storage' order by tablename, policyname;
'@, $utf8)
  [IO.File]::WriteAllText("$dir\q-auth-triggers.sql", @'
select pg_get_triggerdef(t.oid) || ';' from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'auth' and c.relname = 'users' and not t.tgisinternal;
'@, $utf8)

  Run 'schema dump'      { pg_dump --dbname $env:OLD_DB_URL --schema-only --schema=public --no-owner --no-privileges --file "$dir\schema.sql" }
  # the public schema already exists in a new project
  $schema = [IO.File]::ReadAllLines("$dir\schema.sql") | Where-Object { $_ -ne 'CREATE SCHEMA public;' }
  [IO.File]::WriteAllLines("$dir\schema.sql", $schema, $utf8)
  Run 'public data dump' { pg_dump --dbname $env:OLD_DB_URL --data-only --schema=public --no-owner --file "$dir\data-public.sql" }
  Run 'auth users dump'  { pg_dump --dbname $env:OLD_DB_URL --data-only --table=auth.users --table=auth.identities --no-owner --file "$dir\data-auth.sql" }
  Run 'storage policies' { psql --dbname $env:OLD_DB_URL -At -f "$dir\q-storage-policies.sql" -o "$dir\storage-policies.sql" }
  Run 'auth triggers'    { psql --dbname $env:OLD_DB_URL -At -f "$dir\q-auth-triggers.sql" -o "$dir\auth-triggers.sql" }
  Write-Host "Dump written to $dir (contains user data and password hashes - keep it private, delete when done)."
}
else {
  $null = Get-DbUrl 'NEW_DB_URL' 'NEW'
  if (-not (Test-Path "$dir\data-public.sql")) { throw "No dump in $dir - run '.\scripts\supabase-migrate-pgdump.ps1 dump' first" }
  $ok = Read-Host 'Restore into the NEW project now? It must be a new, empty project. [y/N]'
  if ($ok -ne 'y') { exit 1 }

  [IO.File]::WriteAllText("$dir\pre.sql", "create extension if not exists pgcrypto with schema extensions;`n", $utf8)
  Run 'restore schema + data' {
    psql --dbname $env:NEW_DB_URL --variable ON_ERROR_STOP=1 --single-transaction `
      --file "$dir\pre.sql" --file "$dir\schema.sql" `
      --command 'SET session_replication_role = replica' `
      --file "$dir\data-public.sql" --file "$dir\data-auth.sql"
  }
  Run 'restore storage policies' { psql --dbname $env:NEW_DB_URL --variable ON_ERROR_STOP=1 --file "$dir\storage-policies.sql" }
  Run 'restore auth triggers'    { psql --dbname $env:NEW_DB_URL --variable ON_ERROR_STOP=1 --file "$dir\auth-triggers.sql" }
  Write-Host 'Restore finished. Check row counts next (docs/supabase-migration.md step 2).'
}
