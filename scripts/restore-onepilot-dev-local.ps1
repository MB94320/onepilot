[CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'High')]
param(
    [Parameter(Mandatory = $true)][string]$BackupDirectory,
    [Parameter(Mandatory = $true)][string]$LocalWorkdir,
    [Parameter(Mandatory = $true)][switch]$ConfirmLocalRestore,
    [string]$RepositoryRoot = 'C:\projets\onepilot',
    [string]$EvidenceDirectory,
    [string]$PsqlPath
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

if (-not $ConfirmLocalRestore) {
    throw 'Pass -ConfirmLocalRestore to acknowledge destructive changes in the disposable local database only.'
}

$backup = [IO.Path]::GetFullPath($BackupDirectory)
$workdir = [IO.Path]::GetFullPath($LocalWorkdir)
$repository = [IO.Path]::GetFullPath($RepositoryRoot)
$supabaseCli = Join-Path $repository 'node_modules\supabase\dist\supabase.js'
if (-not (Test-Path -LiteralPath $supabaseCli)) {
    throw "Supabase CLI dependency not found: $supabaseCli"
}
if (-not (Test-Path -LiteralPath (Join-Path $workdir 'supabase\config.toml'))) {
    throw 'LocalWorkdir must contain supabase\config.toml.'
}
if (-not $EvidenceDirectory) {
    $EvidenceDirectory = Join-Path $workdir ('restore-evidence-' + (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ'))
}
$evidence = [IO.Path]::GetFullPath($EvidenceDirectory)

$requiredFiles = @(
    'roles.sql',
    'schema.sql',
    'auth-storage-schema.sql',
    'data.sql',
    'migration-history-schema.sql',
    'migration-history-data.sql'
)
foreach ($name in $requiredFiles) {
    if (-not (Test-Path -LiteralPath (Join-Path $backup $name))) {
        throw "Required backup file is missing: $name"
    }
}

$manifestPath = Join-Path $backup 'manifest.json'
if (Test-Path -LiteralPath $manifestPath) {
    $manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
    if (-not $manifest.completeMarker -or $manifest.remoteMutationPerformed) {
        throw 'Backup manifest is not marked complete and read-only.'
    }
    foreach ($file in $manifest.files) {
        $path = Join-Path $backup $file.name
        $actual = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($actual -cne $file.sha256) {
            throw "SHA-256 mismatch for $($file.name). Restore aborted before database changes."
        }
    }
}

if (-not $PsqlPath) {
    $candidates = @(
        'C:\Program Files\PostgreSQL\17\bin\psql.exe',
        'C:\Program Files\PostgreSQL\18\bin\psql.exe'
    )
    $PsqlPath = $candidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if (-not $PsqlPath) {
        $command = Get-Command psql -ErrorAction SilentlyContinue
        if ($command) { $PsqlPath = $command.Source }
    }
}
if (-not $PsqlPath -or -not (Test-Path -LiteralPath $PsqlPath)) {
    throw 'psql was not found. Install a PostgreSQL 17 or compatible client.'
}

$statusOutput = & node $supabaseCli status -o env --workdir $workdir 2>$null
if ($LASTEXITCODE -ne 0) {
    throw 'The local Supabase stack is not available. Start the disposable local workdir first.'
}
$dbUrlLine = $statusOutput | Where-Object { $_ -match '^DB_URL=' } | Select-Object -First 1
if (-not $dbUrlLine) {
    throw 'Local Supabase status did not provide DB_URL.'
}
$dbUrl = ($dbUrlLine -replace '^DB_URL=', '').Trim('"')
$uri = [Uri]$dbUrl
if ($uri.Scheme -notin @('postgres', 'postgresql') -or $uri.Host -notin @('127.0.0.1', 'localhost', '::1')) {
    throw 'Restore target must be a loopback PostgreSQL URL. Linked or remote targets are refused.'
}
$userInfo = $uri.UserInfo -split ':', 2
if ($userInfo.Count -ne 2) {
    throw 'Local DB_URL does not contain the expected local credential shape.'
}
$localPassword = [Uri]::UnescapeDataString($userInfo[1])
$database = $uri.AbsolutePath.TrimStart('/')
$port = $uri.Port

$env:PGPASSWORD = $localPassword
$serverVersion = & $PsqlPath -X -h $uri.Host -p $port -U supabase_admin -d $database -t -A -v ON_ERROR_STOP=1 -c "select current_setting('server_version');"
if ($LASTEXITCODE -ne 0) {
    throw 'Cannot connect as the local Supabase administrative role.'
}
if (($serverVersion.Trim() -split '\.')[0] -ne '17') {
    throw "Restore target must run PostgreSQL 17; detected $($serverVersion.Trim())."
}

Write-Host "Verified local-only target: $($uri.Host):$port/$database, PostgreSQL $($serverVersion.Trim())."
Write-Host 'This operation drops and recreates auth, storage, public, and supabase_migrations on the disposable local target.'
if (-not $PSCmdlet.ShouldProcess("$($uri.Host):$port/$database", 'Restore ONEPILOT logical backup into disposable PostgreSQL 17')) {
    return
}

New-Item -ItemType Directory -Path $evidence -Force | Out-Null
$preludePath = Join-Path $evidence 'restore-prelude.sql'
$prelude = @'
DROP SCHEMA IF EXISTS auth CASCADE;
DROP SCHEMA IF EXISTS storage CASCADE;
DROP SCHEMA IF EXISTS public CASCADE;
DROP SCHEMA IF EXISTS supabase_migrations CASCADE;
CREATE SCHEMA public AUTHORIZATION pg_database_owner;
COMMENT ON SCHEMA public IS 'standard public schema';

-- Prevent target-side defaults from adding grants absent from the dump.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;
'@
[IO.File]::WriteAllText($preludePath, ($prelude + "`n"), [Text.UTF8Encoding]::new($false))

$restoreLog = Join-Path $evidence 'restore.log'
$arguments = @(
    '-X', '-1', '-h', $uri.Host, '-p', $port, '-U', 'supabase_admin', '-d', $database,
    '-v', 'ON_ERROR_STOP=1',
    '-f', (Join-Path $backup 'roles.sql'),
    '-f', $preludePath,
    '-f', (Join-Path $backup 'auth-storage-schema.sql'),
    '-f', (Join-Path $backup 'schema.sql'),
    '-c', 'SET session_replication_role = replica;',
    '-f', (Join-Path $backup 'data.sql'),
    '-c', 'RESET session_replication_role;',
    '-f', (Join-Path $backup 'migration-history-schema.sql'),
    '-f', (Join-Path $backup 'migration-history-data.sql')
)
& $PsqlPath @arguments *> $restoreLog
if ($LASTEXITCODE -ne 0) {
    throw "Transactional restore failed and rolled back. Inspect the local log: $restoreLog"
}

$verificationSql = @"
select json_build_object(
  'verifiedAtUtc', to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'localOnly', true,
  'serverVersion', current_setting('server_version'),
  'migrationHistoryRows', (select count(*) from supabase_migrations.schema_migrations),
  'migrationHistoryDistinctVersions', (select count(distinct version) from supabase_migrations.schema_migrations),
  'publicRelations', (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p','v','m','S')),
  'authUsersTableExists', to_regclass('auth.users') is not null,
  'storageBucketsTableExists', to_regclass('storage.buckets') is not null
);
"@
$summaryJson = & $PsqlPath -X -h $uri.Host -p $port -U supabase_admin -d $database -t -A -v ON_ERROR_STOP=1 -c $verificationSql
if ($LASTEXITCODE -ne 0) { throw 'Post-restore verification query failed.' }
$summaryPath = Join-Path $evidence 'restore-summary.json'
[IO.File]::WriteAllText($summaryPath, ($summaryJson.Trim() + "`n"), [Text.UTF8Encoding]::new($false))

$logHash = (Get-FileHash -LiteralPath $restoreLog -Algorithm SHA256).Hash.ToLowerInvariant()
Write-Host "Restore PASS. Summary: $summaryPath"
Write-Host "Restore log SHA-256: $logHash"
Write-Host 'Run catalogue comparison, COPY-row hash comparison, typegen, security tests, integrations, ACL/default-privilege tests, and build before declaring readiness.'
