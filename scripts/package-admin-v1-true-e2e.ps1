[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$archivePath = Join-Path $repoRoot 'ONEPILOT_ADMIN_V1_TRUE_E2E_PASS.zip'
$hashPath = "$archivePath.sha256"
$stagePath = Join-Path ([IO.Path]::GetTempPath()) ("onepilot-admin-v1-e2e-" + [guid]::NewGuid().ToString('N'))

$files = @(
  'docs/v17-admin-final/ONEPILOT_ADMIN_V1_TRUE_E2E_REPORT.md',
  'docs/v17-admin-final/ONEPILOT_ADMIN_V1_TRUE_E2E_DIFF_SUMMARY.md',
  'docs/v17-admin-final/README_ONEPILOT_ADMIN_V1_TRUE_E2E.md',
  'src/app/select-organization/page.tsx',
  'src/components/admin/AdminUsersPage.tsx',
  'supabase/migrations/20260913000200_admin_account_lifecycle_reconciliation.sql',
  'supabase/functions/admin-user-lifecycle/index.ts',
  'tests/v17-admin-security/admin-account-lifecycle-e2e.test.ts',
  'tests/v17-admin-security/admin_account_lifecycle_reconciliation_pg17_harness.sql',
  'scripts/package-admin-v1-true-e2e.ps1'
)

$secretPattern = '(' +
  'sb_' + 'secret_|' +
  'sb_' + 'publishable_|' +
  'eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.|' +
  'SUPABASE_SERVICE_' + 'ROLE_KEY\s*=|' +
  'SUPABASE_' + 'ANON_KEY\s*=)'

try {
  New-Item -ItemType Directory -Path $stagePath | Out-Null

  foreach ($relativePath in $files) {
    $source = Join-Path $repoRoot $relativePath
    if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
      throw "Package source missing: $relativePath"
    }

    $content = Get-Content -LiteralPath $source -Raw
    if ($content -match $secretPattern) {
      throw "Secret-like material detected in: $relativePath"
    }

    $destination = Join-Path $stagePath $relativePath
    New-Item -ItemType Directory -Path (Split-Path $destination -Parent) -Force | Out-Null
    Copy-Item -LiteralPath $source -Destination $destination
  }

  if (Test-Path -LiteralPath $archivePath) {
    throw "Archive already exists: $archivePath"
  }

  Compress-Archive -Path (Join-Path $stagePath '*') -DestinationPath $archivePath -CompressionLevel Optimal
  $archiveHash = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant()
  Set-Content -LiteralPath $hashPath -Value "$archiveHash  ONEPILOT_ADMIN_V1_TRUE_E2E_PASS.zip" -Encoding ascii

  [pscustomobject]@{
    Archive = $archivePath
    Sha256 = $archiveHash
    Files = $files.Count
    Size = (Get-Item -LiteralPath $archivePath).Length
  } | Format-List
}
finally {
  if (Test-Path -LiteralPath $stagePath) {
    $resolvedStage = (Resolve-Path -LiteralPath $stagePath).Path
    $tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
    if (-not $resolvedStage.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase)) {
      throw "Refusing to remove non-temporary staging path: $resolvedStage"
    }
    Remove-Item -LiteralPath $resolvedStage -Recurse -Force
  }
}
