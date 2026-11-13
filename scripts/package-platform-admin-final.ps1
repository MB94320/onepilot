$ErrorActionPreference = "Stop"

$repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$zip = Join-Path $repo "ONEPILOT_PLATFORM_ADMIN_V1_FINAL_FAIL.zip"
$sha = "$zip.sha256"
$files = @(
  "src/components/admin/AdminUsersPage.tsx",
  "src/components/admin/AdminSubscriptionsPage.tsx",
  "src/components/authorization/RoleSimulationBanner.tsx",
  "src/components/golden/GoldenCells.tsx",
  "src/lib/admin/adminDirectory.ts",
  "tests/v17-admin-security/admin-directory.test.ts",
  "tests/v17-admin-security/platform-admin-final-closure.test.ts",
  "docs/v17-admin-platform-final/ONEPILOT_ADMIN_PLATFORM_FINAL_CLOSURE_REPORT.md",
  "docs/v17-admin-platform-final/ONEPILOT_IDENTITY_INTEGRITY_REPORT.md",
  "docs/v17-admin-platform-final/ONEPILOT_ADMIN_CONTROL_INVENTORY.md",
  "docs/v17-admin-platform-final/ONEPILOT_ADMIN_ROLE_MODEL.md",
  "docs/v17-admin-platform-final/ONEPILOT_FOUNDER_CONTROL_PLANE_REPORT.md",
  "docs/v17-admin-platform-final/ONEPILOT_ADMIN_FINAL_DIFF_SUMMARY.md",
  "docs/v17-admin-platform-final/ONEPILOT_ADMIN_FINAL_ROLLBACK.md",
  "docs/v17-admin-platform-final/README_ONEPILOT_ADMIN_PLATFORM_FINAL.md",
  "docs/v17-admin-platform-final/candidates/20260919000100_platform_admin_control_plane.sql"
)

foreach ($relative in $files) {
  $full = Join-Path $repo $relative
  if (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
    throw "Missing package member: $relative"
  }
  $content = Get-Content -LiteralPath $full -Raw
  if ($content -match '(?i)(eyJ[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}|sk_[a-zA-Z0-9]{20,}|supabase[_-]service[_-]role\s*[=:]\s*[A-Za-z0-9._-]{20,}|BEGIN (RSA |EC )?PRIVATE KEY)') {
    throw "Secret-like value detected in $relative"
  }
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip -Force }
$stream = [System.IO.File]::Open($zip, [System.IO.FileMode]::CreateNew)
try {
  $archive = [System.IO.Compression.ZipArchive]::new($stream, [System.IO.Compression.ZipArchiveMode]::Create, $false)
  try {
    foreach ($relative in $files) {
      $full = Join-Path $repo $relative
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $full, $relative.Replace('\', '/'), [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
  } finally { $archive.Dispose() }
} finally { $stream.Dispose() }

$hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath $sha -Value "$hash  ONEPILOT_PLATFORM_ADMIN_V1_FINAL_FAIL.zip" -Encoding utf8
Write-Output "ZIP=$zip"
Write-Output "SHA256=$hash"
Write-Output "FILES=$($files.Count)"
