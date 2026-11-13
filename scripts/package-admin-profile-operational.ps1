$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$zipPath = Join-Path $repoRoot 'ONEPILOT_ADMIN_PROFILE_V1_OPERATIONAL_PASS.zip'
$hashPath = "$zipPath.sha256"

$allowlist = @(
  'src/components/golden/GoldenCells.tsx',
  'src/components/admin/AccessGrantOperatorDrawer.tsx',
  'src/components/admin/AdminUsersPage.tsx',
  'src/app/api/account/profile/route.ts',
  'src/components/profile/UserSettingsPage.tsx',
  'tests/v17-admin-security/admin-profile-operational-closure.test.ts',
  'tests/v17-admin-security/admin-account-lifecycle-e2e.test.ts',
  'tests/v17-admin-security/admin_access_operator_pg17_harness.sql',
  'tests/v17-admin-security/admin_account_lifecycle_reconciliation_pg17_harness.sql',
  'supabase/migrations/20260911000200_admin_v1_remote_completion.sql',
  'supabase/migrations/20260913000100_admin_resource_account_provisioning.sql',
  'supabase/migrations/20260913000200_admin_account_lifecycle_reconciliation.sql',
  'supabase/functions/admin-user-lifecycle/index.ts',
  'docs/00-master/ONEPILOT_GOLDEN_UI_CONTRACT.md',
  'docs/v17-admin-final/ONEPILOT_ADMIN_PROFILE_OPERATIONAL_CLOSURE_REPORT.md',
  'docs/v17-admin-final/ONEPILOT_ADMIN_PROFILE_DATA_RECONCILIATION.md',
  'docs/v17-admin-final/ONEPILOT_ADMIN_PROFILE_DIFF_SUMMARY.md',
  'docs/v17-admin-final/ONEPILOT_ADMIN_PROFILE_ROLLBACK.md',
  'docs/v17-admin-final/README_ADMIN_PROFILE_OPERATIONAL_CLOSURE.md',
  'scripts/package-admin-profile-operational.ps1'
)

$missing = @($allowlist | Where-Object { -not (Test-Path -LiteralPath (Join-Path $repoRoot $_)) })
if ($missing.Count -gt 0) {
  throw "Missing package members: $($missing -join ', ')"
}

$forbiddenName = [regex]'(^|[\\/])(?:\.env(?:\.|$)|node_modules|\.next|\.git)([\\/]|$)'
$secretPattern = [regex]'(?i)(service_role\s*[=:]\s*[A-Za-z0-9._-]{20,}|supabase_service_role_key\s*[=:]|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|postgres(?:ql)?://[^\s]+:[^\s]+@)'

foreach ($relative in $allowlist) {
  if ($forbiddenName.IsMatch($relative)) {
    throw "Forbidden package member: $relative"
  }
  $fullPath = Join-Path $repoRoot $relative
  $content = [System.IO.File]::ReadAllText($fullPath)
  if ($secretPattern.IsMatch($content)) {
    throw "Potential secret detected in $relative"
  }
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

if (Test-Path -LiteralPath $zipPath) {
  [System.IO.File]::Delete($zipPath)
}

$archive = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($relative in $allowlist) {
    $fullPath = Join-Path $repoRoot $relative
    $entryName = $relative.Replace('\\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
      $archive,
      $fullPath,
      $entryName,
      [System.IO.Compression.CompressionLevel]::Optimal
    ) | Out-Null
  }
}
finally {
  $archive.Dispose()
}

$hash = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
[System.IO.File]::WriteAllText($hashPath, "$hash  $([System.IO.Path]::GetFileName($zipPath))`r`n")

$check = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
try {
  if ($check.Entries.Count -ne $allowlist.Count) {
    throw "Archive member count mismatch"
  }
  foreach ($entry in $check.Entries) {
    if ($forbiddenName.IsMatch($entry.FullName)) {
      throw "Forbidden archive entry: $($entry.FullName)"
    }
  }
}
finally {
  $check.Dispose()
}

Write-Output "PACKAGE_PASS entries=$($allowlist.Count) sha256=$hash"
