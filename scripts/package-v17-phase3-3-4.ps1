param(
  [Parameter(Mandatory = $false)]
  [string]$RepositoryRoot = "C:\projets\onepilot"
)

$ErrorActionPreference = "Stop"
$archiveName = "ONEPILOT_V17_PHASE3_3_4_FINAL_GOLDEN_PRIMITIVE_CLOSURE.zip"
$archivePath = Join-Path $RepositoryRoot $archiveName
$hashPath = "$archivePath.sha256"
$stagePath = Join-Path ([System.IO.Path]::GetTempPath()) ("onepilot-v17-phase334-" + [guid]::NewGuid().ToString("N"))

$files = @(
  "package.json",
  "README_RELEASE_V17_PHASE3_3_4.md",
  "src/components/golden/GoldenAlertsShell.tsx",
  "src/components/golden/GoldenCells.tsx",
  "src/components/golden/GoldenForms.tsx",
  "src/components/golden/GoldenPage.tsx",
  "src/components/golden/GoldenProjectAlerts.tsx",
  "src/components/golden/GoldenProjectPage.tsx",
  "src/components/golden/GoldenSpecializedGrid.tsx",
  "src/components/golden/GoldenTable.tsx",
  "src/components/ui/ActionMenu.tsx",
  "src/components/layout/AppShell.tsx",
  "src/components/layout/Sidebar.tsx",
  "src/components/layout/Topbar.tsx",
  "src/components/projects/ProjectAccessPanel.tsx",
  "src/components/projects/ProjectAnalyticsPanel.tsx",
  "src/components/projects/ProjectChartPanel.tsx",
  "src/components/projects/ProjectDetailPage.tsx",
  "src/components/projects/ProjectGanttBoard.tsx",
  "src/components/projects/ProjectManagementPage.tsx",
  "src/components/projects/ProjectReferenceUi.tsx",
  "src/components/projects/ProjectRiskMatrix.tsx",
  "src/components/projects/ProjectSkillRequirementsForm.tsx",
  "src/components/projects/ProjectSpecializedUi.tsx",
  "src/components/projects/ProjectTaskEditDrawer.tsx",
  "src/components/projects/ProjectVisualActions.tsx",
  "src/components/projects/ProjectWbsBoard.tsx",
  "src/lib/projects/actionMenuContract.ts",
  "tests/v17-phase3-3-1/contracts.test.ts",
  "tests/v17-phase3-3-2/contracts.test.ts",
  "tests/v17-phase3-3-3/contracts.test.ts",
  "tests/v17-phase3-3-4/contracts.test.ts",
  "docs/v17-phase3-3-3/V17_PROJECT_GOLDEN_CONFORMANCE_MATRIX.md",
  "docs/v17-phase3-3-3/V17_COMPONENT_UNIFICATION_MAP.md",
  "docs/v17-phase3-3-3/component-unification-map.json",
  "docs/v17-phase3-3-3/V17_SHARED_TABLE_CONTRACT.md",
  "docs/v17-phase3-3-3/V17_SHARED_CHART_CONTRACT.md",
  "docs/v17-phase3-3-3/V17_PROJECT_ACTIONMENU_RESULT.md",
  "docs/v17-phase3-3-3/V17_PORTFOLIO_CONFORMANCE_RESULT.md",
  "docs/v17-phase3-3-3/V17_PROJECT_DETAIL_CONFORMANCE_RESULT.md",
  "docs/v17-phase3-3-3/V17_RESPONSIVE_SIDEBAR_RESULT.md",
  "docs/v17-phase3-3-3/V17_DARK_MODE_FINAL_PROJECT_QA.md",
  "docs/v17-phase3-3-3/V17_GOLDEN_FREEZE_FINAL_VERDICT.md",
  "docs/v17-phase3-3-4/V17_PHASE3_3_4_EXECUTIVE_SUMMARY.md",
  "docs/v17-phase3-3-4/V17_FINAL_TABLE_CLASSIFICATION.md",
  "docs/v17-phase3-3-4/V17_FINAL_GOLDEN_CONFORMANCE_MATRIX.md",
  "docs/v17-phase3-3-4/V17_ALERTS_UNIFICATION_RESULT.md",
  "docs/v17-phase3-3-4/V17_FORMS_UNIFICATION_RESULT.md",
  "docs/v17-phase3-3-4/V17_DRAWER_UNIFICATION_RESULT.md",
  "docs/v17-phase3-3-4/V17_SPECIALIZED_GRID_JUSTIFICATIONS.md",
  "docs/v17-phase3-3-4/V17_ACTIONMENU_PERMISSION_RESULT.md",
  "docs/v17-phase3-3-4/V17_FINAL_PROJECT_BROWSER_QA.md",
  "docs/v17-phase3-3-4/V17_PHASE3_3_4_TEST_RESULTS.md",
  "docs/v17-phase3-3-4/V17_GOLDEN_FREEZE_GATE_RESULT.md",
  "scripts/package-v17-phase3-3-4.ps1"
)

$routeFiles = Get-ChildItem -LiteralPath (Join-Path $RepositoryRoot "src/app/[orgId]/(protected)/projects") -File -Recurse |
  ForEach-Object { [System.IO.Path]::GetRelativePath($RepositoryRoot, $_.FullName).Replace("\", "/") }
$files += $routeFiles
$files = $files | Sort-Object -Unique

New-Item -ItemType Directory -Path $stagePath | Out-Null
try {
  foreach ($relative in $files) {
    if ($relative -match '(^|/)(\.env(?:\.|$)|\.git|node_modules|\.next)(/|$)') {
      throw "Excluded member requested: $relative"
    }
    $source = Join-Path $RepositoryRoot $relative
    if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
      throw "Missing release member: $relative"
    }
    $destination = Join-Path $stagePath $relative
    $parent = Split-Path -Parent $destination
    New-Item -ItemType Directory -Path $parent -Force | Out-Null
    Copy-Item -LiteralPath $source -Destination $destination
  }

  $secretPattern = '(?i)((?:SUPABASE_SERVICE_ROLE_KEY|SUPABASE_DB_PASSWORD)\s*[:=]\s*[''"]?[^''"\s]{12,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|postgres(?:ql)?://[^\s:]+:[^\s@]+@|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,})'
  $secretHits = Get-ChildItem -LiteralPath $stagePath -File -Recurse |
    Select-String -Pattern $secretPattern
  if ($secretHits) {
    throw "Secret scan failed: $($secretHits.Path -join ', ')"
  }

  $inventoryRows = Get-ChildItem -LiteralPath $stagePath -File -Recurse |
    Sort-Object FullName |
    ForEach-Object {
      $relative = [System.IO.Path]::GetRelativePath($stagePath, $_.FullName).Replace("\", "/")
      "$relative$([char]9)$($_.Length)"
    }
  $inventory = @(
    "ONEPILOT V17 Phase 3.3.4 release inventory"
    "Secret scan: PASS"
    "Excluded: .env, credentials, auth dumps, private backups, .git, node_modules, .next"
    "Members before inventory: $($inventoryRows.Count)"
    ""
  ) + $inventoryRows
  Set-Content -LiteralPath (Join-Path $stagePath "ZIP_INVENTORY.txt") -Value $inventory -Encoding utf8

  Compress-Archive -Path (Join-Path $stagePath "*") -DestinationPath $archivePath -CompressionLevel Optimal -Force
  $entries = [System.IO.Compression.ZipFile]::OpenRead($archivePath)
  try {
    $badMembers = $entries.Entries | Where-Object { $_.FullName -match '(^|/)(\.env(?:\.|$)|\.git|node_modules|\.next)(/|$)' }
    if ($badMembers) { throw "Archive member audit failed." }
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
  if (Test-Path -LiteralPath $stagePath) {
    Remove-Item -LiteralPath $stagePath -Recurse -Force
  }
}
