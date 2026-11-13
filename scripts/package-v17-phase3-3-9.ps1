param(
  [Parameter(Mandatory = $false)]
  [string]$RepositoryRoot = "C:\projets\onepilot"
)

$ErrorActionPreference = "Stop"
$archiveName = "ONEPILOT_V17_PHASE3_3_9_FINAL_FUNCTIONAL_GOLDEN_CLOSURE.zip"
$archivePath = Join-Path $RepositoryRoot $archiveName
$hashPath = "$archivePath.sha256"
$tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
$stagePath = Join-Path $tempRoot ("onepilot-v17-phase339-" + [guid]::NewGuid().ToString("N"))
$stageFull = [System.IO.Path]::GetFullPath($stagePath)
if (-not $stageFull.StartsWith($tempRoot, [System.StringComparison]::OrdinalIgnoreCase) -or
    -not ([System.IO.Path]::GetFileName($stageFull) -match '^onepilot-v17-phase339-[0-9a-f]{32}$')) {
  throw "Unsafe staging path: $stageFull"
}

$files = @(
  "package.json",
  "README_RELEASE_V17_PHASE3_3_9.md",
  "src/components/golden/GoldenPage.tsx",
  "src/components/golden/golden.css",
  "src/components/projects/ProjectDetailPage.tsx",
  "src/components/projects/ProjectEntityForm.tsx",
  "src/components/projects/ProjectGanttBoard.tsx",
  "src/components/projects/ProjectManagementPage.tsx",
  "src/components/projects/ProjectReferenceUi.tsx",
  "src/components/projects/ProjectSkillRequirementsForm.tsx",
  "src/lib/projects/onepilotPdf.ts",
  "src/lib/projects/projectReport.ts",
  "src/lib/server/authorization/goldenCapabilities.ts",
  "tests/v17-phase3-3/contracts.test.ts",
  "tests/v17-phase3-3-5/contracts.test.ts",
  "tests/v17-phase3-3-6/contracts.test.ts",
  "tests/v17-phase3-3-8/closure.test.ts",
  "tests/v17-phase3-3-9/closure.test.ts",
  "scripts/verify-v17-phase3-3-9-exports.mjs",
  "scripts/package-v17-phase3-3-9.ps1"
)

$evidenceFiles = Get-ChildItem -LiteralPath (Join-Path $RepositoryRoot "docs/v17-phase3-3-9") -File -Recurse |
  ForEach-Object { [System.IO.Path]::GetRelativePath($RepositoryRoot, $_.FullName).Replace("\", "/") }
$files += $evidenceFiles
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
    New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
    Copy-Item -LiteralPath $source -Destination $destination
  }

  $secretPattern = '(?i)((?:SUPABASE_SERVICE_ROLE_KEY|SUPABASE_DB_PASSWORD)\s*[:=]\s*[''"]?[^''"\s]{12,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|postgres(?:ql)?://[^\s:]+:[^\s@]+@|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,})'
  $textExtensions = @('.ts','.tsx','.css','.md','.mjs','.json','.ps1','.txt','.csv')
  $secretHits = Get-ChildItem -LiteralPath $stageFull -File -Recurse |
    Where-Object { $textExtensions -contains $_.Extension.ToLowerInvariant() } |
    Select-String -Pattern $secretPattern
  if ($secretHits) { throw "Secret scan failed: $($secretHits.Path -join ', ')" }

  $inventoryRows = Get-ChildItem -LiteralPath $stageFull -File -Recurse |
    Sort-Object FullName |
    ForEach-Object {
      $relative = [System.IO.Path]::GetRelativePath($stageFull, $_.FullName).Replace("\", "/")
      "$relative$([char]9)$($_.Length)"
    }
  $inventory = @(
    "ONEPILOT V17 Phase 3.3.9 release inventory",
    "Secret scan: PASS",
    "Excluded: .env, secrets, backups, auth dumps, .git, node_modules, .next",
    "Members before inventory: $($inventoryRows.Count)",
    ""
  ) + $inventoryRows
  Set-Content -LiteralPath (Join-Path $stageFull "ZIP_INVENTORY.txt") -Value $inventory -Encoding utf8

  Compress-Archive -Path (Join-Path $stageFull "*") -DestinationPath $archivePath -CompressionLevel Optimal -Force
  $entries = [System.IO.Compression.ZipFile]::OpenRead($archivePath)
  try {
    $badMembers = $entries.Entries | Where-Object {
      $_.FullName -match '(^|/)(\.env(?:\.|$)|\.git|node_modules|\.next)(/|$)' -or
      $_.FullName -match '(?i)(backup|auth[-_]?dump|credentials?)' -or
      $_.FullName -match '(^|/)\.\.(/|$)'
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
        -not ([System.IO.Path]::GetFileName($verified) -match '^onepilot-v17-phase339-[0-9a-f]{32}$')) {
      throw "Refusing unsafe cleanup: $verified"
    }
    Remove-Item -LiteralPath $verified -Recurse -Force
  }
}
