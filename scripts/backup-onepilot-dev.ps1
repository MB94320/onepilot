[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [ValidateSet('Development', 'Production')]
    [string]$Environment = 'Development',
    [string]$Workdir = 'C:\projets\onepilot',
    [string]$DestinationRoot = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'ONEPILOT_BACKUPS\development'),
    [switch]$AllowCloudSyncedDestination
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Get-NormalizedPath([string]$Path) {
    return [IO.Path]::GetFullPath($Path).TrimEnd([IO.Path]::DirectorySeparatorChar, [IO.Path]::AltDirectorySeparatorChar)
}

function Test-IsSameOrChild([string]$Candidate, [string]$Parent) {
    $candidatePath = Get-NormalizedPath $Candidate
    $parentPath = Get-NormalizedPath $Parent
    return $candidatePath.Equals($parentPath, [StringComparison]::OrdinalIgnoreCase) -or
        $candidatePath.StartsWith($parentPath + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)
}

if ($Environment -eq 'Production') {
    throw 'This development script refuses Production. Use the production backup gate and managed backup procedure.'
}

$repo = Get-NormalizedPath $Workdir
$destination = Get-NormalizedPath $DestinationRoot
$destinationRoot = [IO.Path]::GetPathRoot($destination).TrimEnd([IO.Path]::DirectorySeparatorChar)
$profileRoot = Get-NormalizedPath ([Environment]::GetFolderPath('UserProfile'))
$documentsRoot = Get-NormalizedPath ([Environment]::GetFolderPath('MyDocuments'))

if (-not (Test-Path -LiteralPath (Join-Path $repo 'supabase\.temp\project-ref')) -and
    -not (Test-Path -LiteralPath (Join-Path $repo 'supabase\config.toml'))) {
    throw "Linked Supabase metadata or config not found under the requested workdir: $repo"
}
if ($destination -eq $destinationRoot -or $destination -eq $profileRoot -or $destination -eq $documentsRoot) {
    throw 'Destination is too broad. Use a dedicated ONEPILOT backup subdirectory.'
}
if (Test-IsSameOrChild $destination $repo) {
    throw 'Destination must be outside the active ONEPILOT repository.'
}
if ($destination -match '(?i)(^|[\\/])(\.git|node_modules|\.next)([\\/]|$)') {
    throw 'Destination is inside a forbidden repository/build directory.'
}
if (-not $AllowCloudSyncedDestination -and $destination -match '(?i)(OneDrive|Dropbox|Google Drive)') {
    throw 'Cloud-synced destinations are refused by default for sensitive development data. Choose a private off-repository path or pass -AllowCloudSyncedDestination deliberately.'
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw 'Node.js is required. Install project dependencies before running this script.'
}
$supabaseCli = Join-Path $repo 'node_modules\supabase\dist\supabase.js'
if (-not (Test-Path -LiteralPath $supabaseCli)) {
    throw "Supabase CLI dependency not found: $supabaseCli"
}

$timestamp = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
$backupDirectory = Join-Path $destination $timestamp
if (Test-Path -LiteralPath $backupDirectory) {
    throw "Timestamped backup directory already exists: $backupDirectory"
}

Write-Host 'Prerequisites: linked Supabase project, authenticated CLI, stored database credential, Docker running, and free disk space.'
Write-Host 'This command performs linked read-only dumps. It never runs db push, migration repair, DDL, DML, or deploy.'
Write-Host "Private destination: $backupDirectory"

if (-not $PSCmdlet.ShouldProcess($backupDirectory, 'Create ONEPILOT development logical backup')) {
    return
}

New-Item -ItemType Directory -Path $backupDirectory -Force | Out-Null
[IO.File]::WriteAllText(
    (Join-Path $backupDirectory 'SENSITIVE_BACKUP_DO_NOT_COMMIT.txt'),
    "ONEPILOT development logical backup`nCaptured UTC: $timestamp`nContains sensitive database data. Do not commit, publish, or include in an evidence ZIP.`n",
    [Text.UTF8Encoding]::new($false)
)

function Invoke-SupabaseDump([string[]]$Arguments) {
    & node $supabaseCli db dump @Arguments --workdir $repo
    if ($LASTEXITCODE -ne 0) {
        throw "Supabase dump failed with exit code $LASTEXITCODE. No backup-complete marker was written."
    }
}

Invoke-SupabaseDump @('--linked', '--role-only', '--file', (Join-Path $backupDirectory 'roles.sql'))
Invoke-SupabaseDump @('--linked', '--file', (Join-Path $backupDirectory 'schema.sql'))
Invoke-SupabaseDump @('--linked', '--schema', 'public', '--file', (Join-Path $backupDirectory 'public-schema.sql'))
Invoke-SupabaseDump @('--linked', '--schema', 'public', '--keep-comments', '--file', (Join-Path $backupDirectory 'public-schema-with-comments.sql'))
Invoke-SupabaseDump @('--linked', '--schema', 'auth,storage', '--file', (Join-Path $backupDirectory 'auth-storage-schema.sql'))
Invoke-SupabaseDump @(
    '--linked', '--data-only', '--use-copy',
    '--exclude', 'storage.buckets_vectors',
    '--exclude', 'storage.vector_indexes',
    '--file', (Join-Path $backupDirectory 'data.sql')
)
Invoke-SupabaseDump @('--linked', '--schema', 'supabase_migrations', '--file', (Join-Path $backupDirectory 'migration-history-schema.sql'))
Invoke-SupabaseDump @('--linked', '--schema', 'supabase_migrations', '--data-only', '--use-copy', '--file', (Join-Path $backupDirectory 'migration-history-data.sql'))

$classifications = @{
    'roles.sql' = @{ purpose = 'roles and non-secret role settings'; sensitive = $false }
    'schema.sql' = @{ purpose = 'portable schema, extensions and grants'; sensitive = $false }
    'public-schema.sql' = @{ purpose = 'public schema T0'; sensitive = $false }
    'public-schema-with-comments.sql' = @{ purpose = 'public schema and pg_dump server header'; sensitive = $false }
    'auth-storage-schema.sql' = @{ purpose = 'Auth and Storage schema definitions'; sensitive = $false }
    'data.sql' = @{ purpose = 'Auth, public and Storage metadata data'; sensitive = $true }
    'migration-history-schema.sql' = @{ purpose = 'migration-history schema'; sensitive = $false }
    'migration-history-data.sql' = @{ purpose = 'migration-history records'; sensitive = $false }
}

$files = @(
    foreach ($name in $classifications.Keys | Sort-Object) {
        $path = Join-Path $backupDirectory $name
        [ordered]@{
            name = $name
            purpose = $classifications[$name].purpose
            containsSensitiveData = $classifications[$name].sensitive
            bytes = (Get-Item -LiteralPath $path).Length
            sha256 = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
        }
    }
)

$manifest = [ordered]@{
    formatVersion = 1
    environment = 'development'
    capturedAtUtc = $timestamp
    source = 'Supabase linked read-only logical dumps'
    remoteMutationPerformed = $false
    completeMarker = $true
    files = $files
    limitations = @(
        'Storage object binaries are not included; only database metadata is exported.',
        'Edge Functions, project settings, network settings and external secrets are not included.',
        'This logical backup is not a managed physical backup or PITR.'
    )
}
$manifestPath = Join-Path $backupDirectory 'manifest.json'
[IO.File]::WriteAllText($manifestPath, (($manifest | ConvertTo-Json -Depth 8) + "`n"), [Text.UTF8Encoding]::new($false))

$hashLines = foreach ($file in (Get-ChildItem -LiteralPath $backupDirectory -File | Sort-Object Name)) {
    if ($file.Name -eq 'SHA256SUMS.txt') { continue }
    '{0}  {1}' -f (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant(), $file.Name
}
[IO.File]::WriteAllLines((Join-Path $backupDirectory 'SHA256SUMS.txt'), $hashLines, [Text.UTF8Encoding]::new($false))

Write-Host "Backup complete: $backupDirectory"
Write-Host "Files hashed: $($hashLines.Count)"
Write-Host 'Keep this directory private and outside the active environment. Do not add data.sql to Git or evidence ZIPs.'
