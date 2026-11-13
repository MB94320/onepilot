param(
  [Parameter(Mandatory = $false)]
  [string]$RepositoryRoot = "C:\projets\onepilot"
)

$ErrorActionPreference = "Stop"
$archiveName = "ONEPILOT_V17_PHASE3_3_5_GOLDEN_VISUAL_ACCEPTANCE_LOCK.zip"
$archivePath = Join-Path $RepositoryRoot $archiveName
$hashPath = "$archivePath.sha256"
$tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
$stagePath = Join-Path $tempRoot ("onepilot-v17-phase335-" + [guid]::NewGuid().ToString("N"))
$stageFull = [System.IO.Path]::GetFullPath($stagePath)
if (-not $stageFull.StartsWith($tempRoot, [System.StringComparison]::OrdinalIgnoreCase) -or
    -not ([System.IO.Path]::GetFileName($stageFull) -match '^onepilot-v17-phase335-[0-9a-f]{32}$')) {
  throw "Unsafe staging path: $stageFull"
}

$files = @(
  "package.json",
  "README_RELEASE_V17_PHASE3_3_5.md",
  "src/app/[orgId]/(protected)/projects/overview/page.tsx",
  "src/components/golden/GoldenAlertsShell.tsx",
  "src/components/golden/GoldenCells.tsx",
  "src/components/golden/GoldenForms.tsx",
  "src/components/golden/GoldenPage.tsx",
  "src/components/golden/GoldenProjectAlerts.tsx",
  "src/components/golden/GoldenProjectPage.tsx",
  "src/components/golden/GoldenSpecializedGrid.tsx",
  "src/components/golden/GoldenTable.tsx",
  "src/components/golden/golden.css",
  "src/components/projects/ProjectAccessPanel.tsx",
  "src/components/projects/ProjectAnalyticsPanel.tsx",
  "src/components/projects/ProjectAuditArrow.tsx",
  "src/components/projects/ProjectChartPanel.tsx",
  "src/components/projects/ProjectDetailPage.tsx",
  "src/components/projects/ProjectManagementPage.tsx",
  "src/components/projects/ProjectReferenceUi.tsx",
  "src/components/projects/ProjectRiskMatrix.tsx",
  "src/components/projects/ProjectSkillRequirementsForm.tsx",
  "src/components/projects/ProjectSpecializedUi.tsx",
  "src/components/projects/ProjectVisualActions.tsx",
  "src/components/projects/ProjectWbsBoard.tsx",
  "src/components/quality/AuditComplianceBoard.tsx",
  "src/components/ui/ActionMenu.tsx",
  "src/components/ui/DataExportMenu.tsx",
  "src/lib/server/authorization/goldenCapabilities.ts",
  "tests/v17-phase3-3-3/contracts.test.ts",
  "tests/v17-phase3-3-4/contracts.test.ts",
  "tests/v17-phase3-3-5/contracts.test.ts",
  "docs/v17-phase3-3-5/V17_PHASE3_3_5_EXECUTIVE_SUMMARY.md",
  "docs/v17-phase3-3-5/V17_OVERVIEW_CRASH_ROOT_CAUSE.md",
  "docs/v17-phase3-3-5/V17_GOLDEN_VISUAL_ACCEPTANCE_CONTRACT.md",
  "docs/v17-phase3-3-5/V17_PROJECT_PAGE_COMPOSITION_MATRIX.md",
  "docs/v17-phase3-3-5/V17_PROJECT_TABLE_TYPOGRAPHY_CONTRACT.md",
  "docs/v17-phase3-3-5/V17_PROJECT_FIXED_SIZE_CONTRACT.md",
  "docs/v17-phase3-3-5/V17_PROJECT_TAB_LABELS_FINAL.md",
  "docs/v17-phase3-3-5/V17_PORTFOLIO_FINAL_VISUAL_RESULT.md",
  "docs/v17-phase3-3-5/V17_PROJECT_DETAIL_FINAL_VISUAL_RESULT.md",
  "docs/v17-phase3-3-5/V17_FINAL_BROWSER_SIDE_BY_SIDE_QA.md",
  "docs/v17-phase3-3-5/V17_PHASE3_3_5_TEST_RESULTS.md",
  "docs/v17-phase3-3-5/V17_GOLDEN_FREEZE_USER_GATE.md",
  "docs/v17-phase3-3-5/QA_SCREENSHOT_INDEX.md",
  "docs/v17-phase3-3-5/side-by-side-desktop.html",
  "scripts/package-v17-phase3-3-5.ps1"
)

$shots = Get-ChildItem -LiteralPath (Join-Path $RepositoryRoot "docs/v17-phase3-3-5/qa-screenshots") -File |
  ForEach-Object { [System.IO.Path]::GetRelativePath($RepositoryRoot, $_.FullName).Replace("\", "/") }
$files += $shots
$files = $files | Sort-Object -Unique

New-Item -ItemType Directory -Path $stageFull | Out-Null
try {
  foreach ($relative in $files) {
    if ($relative -match '(^|/)(\.env(?:\.|$)|\.git|node_modules|\.next)(/|$)' -or
        $relative -match '(?i)(backup|auth[-_]?dump|credentials?)') {
      throw "Excluded member requested: $relative"
    }
    $source = Join-Path $RepositoryRoot $relative
    if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
      throw "Missing release member: $relative"
    }
    $destination = Join-Path $stageFull $relative
    $parent = Split-Path -Parent $destination
    New-Item -ItemType Directory -Path $parent -Force | Out-Null
    Copy-Item -LiteralPath $source -Destination $destination
  }

  $secretPattern = '(?i)((?:SUPABASE_SERVICE_ROLE_KEY|SUPABASE_DB_PASSWORD)\s*[:=]\s*[''"]?[^''"\s]{12,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|postgres(?:ql)?://[^\s:]+:[^\s@]+@|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,})'
  $secretHits = Get-ChildItem -LiteralPath $stageFull -File -Recurse | Select-String -Pattern $secretPattern
  if ($secretHits) { throw "Secret scan failed: $($secretHits.Path -join ', ')" }

  $inventoryRows = Get-ChildItem -LiteralPath $stageFull -File -Recurse |
    Sort-Object FullName |
    ForEach-Object {
      $relative = [System.IO.Path]::GetRelativePath($stageFull, $_.FullName).Replace("\", "/")
      "$relative$([char]9)$($_.Length)"
    }
  $inventory = @(
    "ONEPILOT V17 Phase 3.3.5 release inventory"
    "Secret scan: PASS"
    "Excluded: .env, secrets, backups, auth dumps, .git, node_modules, .next"
    "Members before inventory: $($inventoryRows.Count)"
    ""
  ) + $inventoryRows
  Set-Content -LiteralPath (Join-Path $stageFull "ZIP_INVENTORY.txt") -Value $inventory -Encoding utf8

  Compress-Archive -Path (Join-Path $stageFull "*") -DestinationPath $archivePath -CompressionLevel Optimal -Force
  $entries = [System.IO.Compression.ZipFile]::OpenRead($archivePath)
  try {
    $badMembers = $entries.Entries | Where-Object {
      $_.FullName -match '(^|/)(\.env(?:\.|$)|\.git|node_modules|\.next)(/|$)' -or
      $_.FullName -match '(?i)(backup|auth[-_]?dump|credentials?)'
    }
    if ($badMembers) { throw "Archive member audit failed: $($badMembers.FullName -join ', ')" }
    $memberCount = $entries.Entries.Count
  } finally {
    $entries.Dispose()
  }

  $hash = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant()
  Set-Content -LiteralPath $hashPath -Value "$hash *$archiveName" -Encoding ascii
  Write-Output "ARCHIVE=$archivePath"
  Write-Output "MEMBERS=$memberCount"
  Write-Output "BYTES=$((Get-Item -LiteralPath $archivePath).Length)"
  Write-Output "SECRET_SCAN=PASS"
  Write-Output "MEMBER_AUDIT=PASS"
  Write-Output "SHA256=$hash"
} finally {
  if (Test-Path -LiteralPath $stageFull) {
    $verified = [System.IO.Path]::GetFullPath($stageFull)
    if (-not $verified.StartsWith($tempRoot, [System.StringComparison]::OrdinalIgnoreCase) -or
        -not ([System.IO.Path]::GetFileName($verified) -match '^onepilot-v17-phase335-[0-9a-f]{32}$')) {
      throw "Refusing unsafe cleanup: $verified"
    }
    Remove-Item -LiteralPath $verified -Recurse -Force
  }
}
