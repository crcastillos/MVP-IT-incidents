param([string]$PostgresBin = 'C:/Program Files/PostgreSQL/17/bin')
$ErrorActionPreference = 'Stop'
$port = 55492
$dir = Join-Path ([IO.Path]::GetTempPath()) ('incidents-pg-' + [guid]::NewGuid().ToString('N'))
$root = Split-Path -Parent $PSScriptRoot
$started = $false
try {
  & "$PostgresBin/initdb.exe" -D $dir -A trust -U postgres -E UTF8 --locale=C
  if ($LASTEXITCODE) { throw 'No se pudo inicializar la base descartable.' }
  & "$PostgresBin/pg_ctl.exe" -D $dir -l (Join-Path $dir 'server.log') -o "-h 127.0.0.1 -p $port" -w start
  if ($LASTEXITCODE) { throw 'No se pudo iniciar la base descartable.' }
  $started = $true
  $env:INCIDENTS_PSQL = "$PostgresBin/psql.exe"
  $env:INCIDENTS_TEST_PORT = $port
  & $env:INCIDENTS_PSQL -X -q -h 127.0.0.1 -p $port -U postgres -v ON_ERROR_STOP=1 -f (Join-Path $PSScriptRoot 'postgres-fixture.sql') -f (Join-Path $root 'supabase/migrations/202612110001_incidents.sql')
  if ($LASTEXITCODE) { throw 'Falló la migración local.' }
  & node (Join-Path $PSScriptRoot 'postgres.test.mjs')
  if ($LASTEXITCODE) { throw 'Fallaron las pruebas de Postgres.' }
} finally {
  if ($started) { & "$PostgresBin/pg_ctl.exe" -D $dir -m fast -w stop }
  Remove-Item Env:INCIDENTS_PSQL,Env:INCIDENTS_TEST_PORT -ErrorAction SilentlyContinue
}

