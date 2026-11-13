$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$zipName = 'ONEPILOT_PLATFORM_ADMIN_V1_FINAL_PASS.zip'
$zipPath = Join-Path $repo $zipName
$docs = 'docs/v17-admin-platform-final'
$files = @(
  'src/components/admin/AdminUsersPage.tsx',
  'src/components/admin/AdminSubscriptionsPage.tsx',
  'src/components/admin/AdminSaasControlPlane.tsx',
  'src/components/admin/AdministrationModulePage.tsx',
  'src/components/admin/AccessGrantOperatorDrawer.tsx',
  'src/components/profile/AccountSubscriptionPage.tsx',
  'src/components/profile/AccountPrivacyPage.tsx',
  'src/components/profile/AccountSectionTabs.tsx',
  'src/components/golden/GoldenAccessSelector.tsx',
  'src/app/[orgId]/(protected)/account/privacy/page.tsx',
  'src/app/[orgId]/(protected)/admin/layout.tsx',
  'src/components/authorization/RoleSimulationBanner.tsx',
  'src/components/golden/GoldenCells.tsx',
  'src/lib/admin/adminDirectory.ts',
  'src/lib/supabase/database.types.ts',
  'scripts/test-platform-admin-control-plane-pg17.ps1',
  'scripts/test-admin-lifecycle-pg17.ps1',
  'scripts/test-admin-saas-control-plane-pg17.ps1',
  'scripts/package-platform-admin-recovery.ps1',
  'tests/v17-admin-security/admin-directory.test.ts',
  'tests/v17-admin-security/platform-admin-final-closure.test.ts',
  'tests/v17-admin-security/admin-access-ui-closure.test.ts',
  'tests/v17-admin-security/admin-account-lifecycle-e2e.test.ts',
  'tests/v17-admin-security/admin-profile-operational-closure.test.ts',
  'tests/v17-admin-security/admin-golden-closure.test.ts',
  'tests/v17-admin-security/avatar-global-shell.test.ts',
  'tests/v17-admin-security/admin_access_operator_pg17_harness.sql',
  'tests/v17-admin-security/admin_resource_provisioning_pg17_harness.sql',
  'tests/v17-admin-security/admin_account_lifecycle_reconciliation_pg17_harness.sql',
  'tests/v17-admin-security/platform_admin_control_plane_pg17_scaffold.sql',
  'tests/v17-admin-security/platform_admin_control_plane_pg17_assertions.sql',
  'tests/v17-admin-security/admin_saas_control_plane_pg17_assertions.sql',
  'tests/v17-admin-security/admin_saas_control_plane_remote_postflight.sql',
  'tests/v17-admin-security/admin_saas_control_plane_remote_data_verification.sql',
  'supabase/migrations/20260911000100_admin_user_access_operators.sql',
  'supabase/migrations/20260911000200_admin_v1_remote_completion.sql',
  'supabase/migrations/20260913000100_admin_resource_account_provisioning.sql',
  'supabase/migrations/20260913000200_admin_account_lifecycle_reconciliation.sql',
  'supabase/migrations/20260920000100_admin_saas_control_plane_v1.sql',
  'supabase/migrations/20260920000110_admin_account_subscription_summary.sql',
  'docs/00-master/ONEPILOT_GOLDEN_UI_CONTRACT.md',
  "$docs/candidates/20260919000100_platform_admin_control_plane.sql",
  "$docs/candidates/20260919000100_platform_admin_control_plane.rollback.sql",
  "$docs/ONEPILOT_PLATFORM_ADMIN_RECOVERY_REPORT.md",
  "$docs/ONEPILOT_IDENTITY_INTEGRITY_REPORT.md",
  "$docs/ONEPILOT_ADMIN_CONTROL_INVENTORY.md",
  "$docs/ONEPILOT_ADMIN_ROLE_MODEL.md",
  "$docs/ONEPILOT_FOUNDER_CONTROL_PLANE_REPORT.md",
  "$docs/ONEPILOT_SEAT_MODEL_REPORT.md",
  "$docs/ONEPILOT_PLATFORM_ADMIN_REMOTE_CUTOVER_PLAN.md",
  "$docs/ONEPILOT_PLATFORM_ADMIN_FINAL_DIFF_SUMMARY.md",
  "$docs/ONEPILOT_PLATFORM_ADMIN_FINAL_ROLLBACK.md",
  "$docs/README_ONEPILOT_PLATFORM_ADMIN_RECOVERY.md",
  "$docs/LOCAL_COMPLETION_DELTA_20260920.md",
  "$docs/REMOTE_CUTOVER_EVIDENCE_20260920.md",
  "$docs/ONEPILOT_PLATFORM_ADMIN_V1_FINAL_CLOSURE_RESULT.md",
  "$docs/RECOVERY_VALIDATION_EVIDENCE.json"
)
$forbiddenName = '(?i)(^|/)(\.env[^/]*|\.git|node_modules|\.next|ONEPILOT_PRIVATE)(/|$)|(^|/)[^/]*(dump|backup)[^/]*$'
$secretPattern = '(?i)(eyJ[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}|sb_secret_[a-zA-Z0-9_-]{15,}|sbp_[a-zA-Z0-9]{20,}|sk_[a-zA-Z0-9]{20,}|BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY|postgres(?:ql)?://[^\s:]+:[^\s@]+@)'
$manifest = @()
foreach ($relative in $files) {
  if ($relative -match $forbiddenName) { throw "FORBIDDEN_MEMBER=$relative" }
  $full = [IO.Path]::GetFullPath((Join-Path $repo $relative))
  if (-not $full.StartsWith($repo + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'PATH_OUTSIDE_REPO' }
  if (-not (Test-Path -LiteralPath $full -PathType Leaf)) { throw "MISSING_MEMBER=$relative" }
  $content = [IO.File]::ReadAllText($full)
  if ($content -match $secretPattern) { throw "SECRET_SCAN_FAILED=$relative" }
  $manifest += [pscustomobject]@{ path=$relative; bytes=(Get-Item -LiteralPath $full).Length; sha256=(Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash.ToLowerInvariant() }
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (Test-Path -LiteralPath $zipPath) { throw "OUTPUT_ALREADY_EXISTS=$zipPath" }
$stream = [IO.File]::Open($zipPath,[IO.FileMode]::CreateNew)
try {
  $archive = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create,$false)
  try {
    foreach ($relative in $files) {
      [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,(Join-Path $repo $relative),$relative,[IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
    $entry = $archive.CreateEntry('RECOVERY_MANIFEST.json')
    $writer = [IO.StreamWriter]::new($entry.Open(),[Text.UTF8Encoding]::new($false))
    try { $writer.Write(($manifest | ConvertTo-Json -Depth 3)) } finally { $writer.Dispose() }
  } finally { $archive.Dispose() }
} finally { $stream.Dispose() }

# Independent verification of the actual archive, including its embedded hashes.
$archive = [IO.Compression.ZipFile]::OpenRead($zipPath)
try {
  $names = @($archive.Entries | ForEach-Object FullName)
  if ($names.Count -ne $files.Count+1 -or ($names | Sort-Object -Unique).Count -ne $names.Count) { throw 'ZIP_MEMBER_COUNT_FAILED' }
  foreach ($entry in $archive.Entries) {
    if ($entry.FullName -match $forbiddenName) { throw "ZIP_FORBIDDEN_MEMBER=$($entry.FullName)" }
    if ($entry.FullName -ne 'RECOVERY_MANIFEST.json' -and $entry.FullName -notin $files) { throw 'ZIP_UNEXPECTED_MEMBER' }
    $entryStream = $entry.Open()
    $reader = [IO.StreamReader]::new($entryStream)
    try { $content = $reader.ReadToEnd() } finally { $reader.Dispose() }
    if ($content -match $secretPattern) { throw "ZIP_SECRET_SCAN_FAILED=$($entry.FullName)" }
    if ($entry.FullName -ne 'RECOVERY_MANIFEST.json') {
      $entryStream = $entry.Open(); $digest = [Security.Cryptography.SHA256]::Create()
      try { $entryHash = [Convert]::ToHexString($digest.ComputeHash($entryStream)).ToLowerInvariant() }
      finally { $entryStream.Dispose(); $digest.Dispose() }
      $expected = $manifest | Where-Object path -EQ $entry.FullName
      if ($entryHash -ne $expected.sha256) { throw "ZIP_HASH_MISMATCH=$($entry.FullName)" }
    }
  }
} finally { $archive.Dispose() }
$hash = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$zipPath.sha256","$hash  $zipName`n",[Text.UTF8Encoding]::new($false))
Write-Output "ZIP=$zipPath"
Write-Output "SHA256=$hash"
Write-Output "MEMBERS=$($files.Count+1)"
Write-Output "BYTES=$((Get-Item -LiteralPath $zipPath).Length)"
Write-Output 'SECRET_SCAN_PASS'
Write-Output 'ZIP_MEMBER_HASH_VERIFICATION_PASS'
