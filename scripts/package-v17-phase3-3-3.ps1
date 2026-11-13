param(
  [Parameter(Mandatory = $true)][string]$RepositoryRoot,
  [Parameter(Mandatory = $true)][string]$StagingRoot
)

$ErrorActionPreference = "Stop"
$repo = [IO.Path]::GetFullPath($RepositoryRoot)
$stage = [IO.Path]::GetFullPath($StagingRoot)
$expectedLeaf = "release-staging-v17-phase3-3-3"
if ([IO.Path]::GetFileName($stage) -ne $expectedLeaf) { throw "Unexpected staging leaf: $stage" }
if ($stage -eq $repo -or $stage.Length -lt 20) { throw "Unsafe staging target: $stage" }
if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
New-Item -ItemType Directory -Path $stage | Out-Null

$allowlist = @(
  "package.json",
  "README_RELEASE_V17_PHASE3_3_3.md",
  "docs/v17-phase3-3-3",
  "tests/v17-phase3-3-3",
  "src/app/[orgId]/layout.tsx",
  "src/app/globals.css",
  "src/components/golden",
  "src/components/hr/HrReferenceUi.tsx",
  "src/components/layout/AppShell.tsx",
  "src/components/layout/Sidebar.tsx",
  "src/components/layout/Topbar.tsx",
  "src/components/platform/OperationalModulePage.tsx",
  "src/components/projects/ProjectAccessPanel.tsx",
  "src/components/projects/ProjectAnalyticsPanel.tsx",
  "src/components/projects/ProjectChartPanel.tsx",
  "src/components/projects/ProjectDetailPage.tsx",
  "src/components/projects/ProjectManagementPage.tsx",
  "src/components/projects/ProjectReferenceUi.tsx",
  "src/components/projects/ProjectRiskMatrix.tsx",
  "src/components/projects/ProjectSpecializedUi.tsx",
  "src/components/projects/ProjectVisualActions.tsx",
  "src/components/projects/ProjectWbsBoard.tsx",
  "src/components/ui/ActionMenu.tsx",
  "src/components/ui/DataExportMenu.tsx",
  "src/components/ui/PageHelp.tsx",
  "src/components/ui/PageModeTabs.tsx",
  "src/components/ui/ViewSwitcher.tsx",
  "src/lib/projects/goldenModel.ts",
  "src/lib/projects/loadGoldenProjects.ts",
  "src/lib/projects/projectSemantics.ts",
  "scripts/package-v17-phase3-3-3.ps1"
)

function Copy-AllowlistedItem([string]$relativePath) {
  $source = [IO.Path]::GetFullPath((Join-Path $repo $relativePath))
  if (-not $source.StartsWith($repo + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw "Allowlist path escapes repository: $relativePath" }
  if (-not (Test-Path -LiteralPath $source)) { throw "Missing allowlisted item: $relativePath" }
  if ((Get-Item -LiteralPath $source).PSIsContainer) {
    Get-ChildItem -LiteralPath $source -Recurse -File | ForEach-Object {
      $relativeFile = $_.FullName.Substring($repo.Length).TrimStart('\', '/')
      $destination = Join-Path $stage $relativeFile
      New-Item -ItemType Directory -Force -Path ([IO.Path]::GetDirectoryName($destination)) | Out-Null
      Copy-Item -LiteralPath $_.FullName -Destination $destination -Force
    }
  } else {
    $destination = Join-Path $stage $relativePath
    New-Item -ItemType Directory -Force -Path ([IO.Path]::GetDirectoryName($destination)) | Out-Null
    Copy-Item -LiteralPath $source -Destination $destination -Force
  }
}

$allowlist | ForEach-Object { Copy-AllowlistedItem $_ }

$forbiddenNames = @(".env", ".env.local", ".git", "node_modules", ".next", "backups")
$forbidden = Get-ChildItem -LiteralPath $stage -Recurse -Force | Where-Object {
  $forbiddenNames -contains $_.Name -or $_.Name -match '(?i)(auth.*dump|remote.*schema|backup.*\.sql)'
}
if ($forbidden) { throw "Forbidden archive members detected: $($forbidden.FullName -join ', ')" }

$textExtensions = @(".md", ".txt", ".ts", ".tsx", ".css", ".json", ".sql", ".ps1")
$secretPatterns = @(
  '(?i)(SUPABASE_SERVICE_ROLE_KEY|SUPABASE_DB_PASSWORD|DATABASE_URL|PASSWORD)\s*=',
  'eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}'
)
$secretHits = @()
Get-ChildItem -LiteralPath $stage -Recurse -File | Where-Object { $textExtensions -contains $_.Extension } | ForEach-Object {
  foreach ($pattern in $secretPatterns) {
    if (Select-String -LiteralPath $_.FullName -Pattern $pattern -Quiet) { $secretHits += $_.FullName.Substring($stage.Length).TrimStart('\', '/'); break }
  }
}
if ($secretHits.Count -gt 0) { throw "Potential secrets detected in: $($secretHits -join ', ')" }

$payloadFiles = Get-ChildItem -LiteralPath $stage -Recurse -File | Sort-Object FullName
$totalBytes = ($payloadFiles | Measure-Object -Property Length -Sum).Sum
$inventoryLines = @(
  "ONEPILOT V17 Phase 3.3.3 Golden Conformance Enforcement",
  "Generated: $([DateTimeOffset]::Now.ToString('o'))",
  "Verdict: NOT_READY",
  "Allowlisted files: $($payloadFiles.Count)",
  "Allowlisted bytes: $totalBytes",
  "Secret scan: PASS",
  "Excluded by construction: secrets, passwords, .env, auth dumps, confidential dumps, .git, node_modules, .next, backups, remote schema dumps",
  "",
  "MEMBERS"
)
$inventoryLines += $payloadFiles | ForEach-Object { $_.FullName.Substring($stage.Length).TrimStart('\', '/').Replace('\', '/') }
Set-Content -LiteralPath (Join-Path $stage "RELEASE_INVENTORY.txt") -Value $inventoryLines -Encoding utf8NoBOM

$checksumFiles = Get-ChildItem -LiteralPath $stage -Recurse -File | Where-Object { $_.Name -ne "CHECKSUMS_SHA256.txt" } | Sort-Object FullName
$checksumLines = $checksumFiles | ForEach-Object {
  $relative = $_.FullName.Substring($stage.Length).TrimStart('\', '/').Replace('\', '/')
  "{0}  {1}" -f (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant(), $relative
}
Set-Content -LiteralPath (Join-Path $stage "CHECKSUMS_SHA256.txt") -Value $checksumLines -Encoding ascii

$zipPath = Join-Path $repo "ONEPILOT_V17_PHASE3_3_3_GOLDEN_CONFORMANCE_ENFORCEMENT.zip"
$sidecarPath = "$zipPath.sha256"
if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
if (Test-Path -LiteralPath $sidecarPath) { Remove-Item -LiteralPath $sidecarPath -Force }
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zipPath -CompressionLevel Optimal
$zipHash = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath $sidecarPath -Value "$zipHash  $([IO.Path]::GetFileName($zipPath))" -Encoding ascii

[pscustomobject]@{
  Zip = $zipPath
  Sha256 = $zipHash
  MemberCount = (Get-ChildItem -LiteralPath $stage -Recurse -File).Count
  SizeBytes = (Get-Item -LiteralPath $zipPath).Length
  SecretScan = "PASS"
  Verdict = "NOT_READY"
} | Format-List
