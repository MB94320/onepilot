param(
  [string]$RepositoryRoot = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = 'Stop'
$releaseName = 'ONEPILOT_V17_PHASE3_CANONICAL_VISIBLE_FOUNDATION'
$archivePath = Join-Path $RepositoryRoot "$releaseName.zip"
$shaPath = "$archivePath.sha256"
$stageRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("onepilot-v17-phase3-" + [guid]::NewGuid().ToString('N'))

$explicitFiles = @(
  'README_RELEASE_V17_PHASE3.md',
  'package.json',
  'tsconfig.json',
  'scripts/package-v17-phase3.ps1',
  'src/lib/canonical/models.ts',
  'src/lib/canonical/adapters.ts',
  'src/components/ui/CompactHelp.tsx',
  'src/components/commerce/ThirdPartiesPage.tsx',
  'src/components/profile/ProfileFoundationPage.tsx',
  'src/components/projects/ProjectManagementPage.tsx',
  'src/components/layout/Topbar.tsx',
  'src/config/navigation.ts',
  'src/config/translations.ts',
  'src/app/[orgId]/(protected)/commerce/tiers/page.tsx',
  'src/app/[orgId]/(protected)/qualite/actions/page.tsx',
  'src/app/[orgId]/(protected)/profil/page.tsx'
)
$explicitDirectories = @('docs/v17-phase3', 'tests/v17-phase3')

function Copy-ReleaseItem([string]$relativePath) {
  $source = Join-Path $RepositoryRoot $relativePath
  if (-not (Test-Path -LiteralPath $source)) { throw "Missing release member: $relativePath" }
  $destination = Join-Path $stageRoot $relativePath
  $parent = Split-Path -Parent $destination
  New-Item -ItemType Directory -Force -Path $parent | Out-Null
  Copy-Item -LiteralPath $source -Destination $destination -Recurse -Force
}

try {
  New-Item -ItemType Directory -Force -Path $stageRoot | Out-Null
  foreach ($file in $explicitFiles) { Copy-ReleaseItem $file }
  foreach ($directory in $explicitDirectories) { Copy-ReleaseItem $directory }

  $forbiddenMember = '(?i)(^|[\\/])(\.env($|\.)|\.git|node_modules|\.next|backups?|dumps?)([\\/]|$)'
  $members = Get-ChildItem -LiteralPath $stageRoot -File -Recurse
  $badMembers = $members | Where-Object { $_.FullName.Substring($stageRoot.Length + 1) -match $forbiddenMember }
  if ($badMembers) { throw "Forbidden archive members: $($badMembers.FullName -join ', ')" }

  $textExtensions = @('.md','.ts','.tsx','.sql','.json','.ps1','.mjs')
  $secretPattern = '(?i)(sb_secret_[A-Za-z0-9_-]+|-----BEGIN [A-Z ]*PRIVATE KEY-----|sk-[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,})'
  foreach ($member in $members) {
    if ($textExtensions -contains $member.Extension) {
      $match = Select-String -LiteralPath $member.FullName -Pattern $secretPattern -Quiet
      if ($match) { throw "Potential secret in $($member.FullName)" }
    }
  }

  $docsRoot = Join-Path $stageRoot 'docs/v17-phase3'
  $inventoryPath = Join-Path $docsRoot 'V17_PHASE3_FILE_INVENTORY.md'
  $inventoryMembers = Get-ChildItem -LiteralPath $stageRoot -File -Recurse | Sort-Object FullName
  $inventoryLines = @(
    "# V17 — Inventaire de l'archive",
    '',
    "Fichiers avant manifeste de checksums : $($inventoryMembers.Count)",
    "Taille non compressée : $(($inventoryMembers | Measure-Object Length -Sum).Sum) octets",
    '',
    '## Membres',
    ''
  )
  $inventoryLines += $inventoryMembers | ForEach-Object {
    $relative = $_.FullName.Substring($stageRoot.Length + 1).Replace('\\','/')
    "- ``$relative`` — $($_.Length) octets"
  }
  Set-Content -LiteralPath $inventoryPath -Value $inventoryLines -Encoding utf8

  $checksumPath = Join-Path $docsRoot 'V17_PHASE3_CHECKSUMS.sha256'
  $checksumMembers = Get-ChildItem -LiteralPath $stageRoot -File -Recurse | Sort-Object FullName
  $checksumLines = $checksumMembers | ForEach-Object {
    $relative = $_.FullName.Substring($stageRoot.Length + 1).Replace('\\','/')
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLowerInvariant()
    "$hash  $relative"
  }
  Set-Content -LiteralPath $checksumPath -Value $checksumLines -Encoding ascii

  Compress-Archive -Path (Join-Path $stageRoot '*') -DestinationPath $archivePath -CompressionLevel Optimal -Force

  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = [System.IO.Compression.ZipFile]::OpenRead($archivePath)
  try {
    $entries = @($zip.Entries | Where-Object { $_.Name })
    $badEntries = $entries | Where-Object { $_.FullName -match $forbiddenMember -or $_.FullName.StartsWith('/') -or $_.FullName -match '^[A-Za-z]:' }
    if ($badEntries) { throw "ZIP member audit failed: $($badEntries.FullName -join ', ')" }
    $entryCount = $entries.Count
  } finally {
    $zip.Dispose()
  }

  $archive = Get-Item -LiteralPath $archivePath
  $sha = (Get-FileHash -Algorithm SHA256 -LiteralPath $archivePath).Hash.ToLowerInvariant()
  Set-Content -LiteralPath $shaPath -Value "$sha  $($archive.Name)" -Encoding ascii
  [pscustomobject]@{ Path=$archive.FullName; Files=$entryCount; Bytes=$archive.Length; SHA256=$sha; SecretScan='PASS'; MemberAudit='PASS' }
} finally {
  $tempBase = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
  $resolvedStage = [System.IO.Path]::GetFullPath($stageRoot)
  if ($resolvedStage.StartsWith($tempBase, [System.StringComparison]::OrdinalIgnoreCase) -and (Split-Path -Leaf $resolvedStage).StartsWith('onepilot-v17-phase3-')) {
    Remove-Item -LiteralPath $resolvedStage -Recurse -Force -ErrorAction SilentlyContinue
  }
}
