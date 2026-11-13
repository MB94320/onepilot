$ErrorActionPreference = "Stop"

$repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$zipName = "ONEPILOT_ADMIN_PRODUCT_ACCEPTANCE_V1_FINAL_CUTOVER.zip"
$zip = Join-Path $repo $zipName
$sha = "$zip.sha256"

$files = @(
  "supabase/migrations/20260920000120_admin_product_acceptance_v1.sql",
  "supabase/functions/admin-user-lifecycle/index.ts",
  "src/components/admin/AccessGrantOperatorDrawer.tsx",
  "src/components/admin/AdminSaasControlPlane.tsx",
  "src/components/admin/AdminSubscriptionsPage.tsx",
  "src/components/admin/AdminUsersPage.tsx",
  "src/components/profile/AccountSubscriptionPage.tsx",
  "src/lib/admin/adminDirectory.ts",
  "src/lib/supabase/database.types.ts",
  "tests/v17-admin-security/admin-access-ui-closure.test.ts",
  "tests/v17-admin-security/admin-directory.test.ts",
  "tests/v17-admin-security/admin-product-acceptance-v1.test.ts",
  "tests/v17-admin-security/admin_product_acceptance_v1_pg17_assertions.sql",
  "tests/v17-admin-security/platform_admin_control_plane_pg17_scaffold.sql",
  "scripts/test-admin-saas-control-plane-pg17.ps1",
  "docs/v17-admin-platform-final/ADMIN_PRODUCT_ACCEPTANCE_V1_FINAL_CUTOVER.md",
  "scripts/package-admin-product-acceptance-final-cutover.ps1"
)

foreach ($relative in $files) {
  $full = Join-Path $repo $relative
  if (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
    throw "Missing package member: $relative"
  }
  $content = Get-Content -LiteralPath $full -Raw
  if ($content -match '(?i)(eyJ[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}|sk_[a-zA-Z0-9]{20,}|supabase[_-]service[_-]role\s*[=:]\s*[A-Za-z0-9._-]{20,}|BEGIN (RSA |EC )?PRIVATE KEY|postgres(?:ql)?://[^\s]+:[^\s]+@)') {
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
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
        $archive,
        $full,
        $relative.Replace('\', '/'),
        [System.IO.Compression.CompressionLevel]::Optimal
      ) | Out-Null
    }
  } finally { $archive.Dispose() }
} finally { $stream.Dispose() }

$hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath $sha -Value "$hash  $zipName" -Encoding utf8
Write-Output "ZIP=$zip"
Write-Output "SHA256=$hash"
Write-Output "FILES=$($files.Count)"
