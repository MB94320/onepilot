[CmdletBinding()]
param(
  [string]$RepositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
)

$ErrorActionPreference = 'Stop'
$releaseName = 'ONEPILOT_V17_SUPERADMIN_FOUNDATION_S1'
$docsSource = Join-Path $RepositoryRoot 'docs\v17-superadmin-s1'
$testsSource = Join-Path $RepositoryRoot 'tests\v17-superadmin-s1'
$zipPath = Join-Path $RepositoryRoot ($releaseName + '.zip')
$hashPath = $zipPath + '.sha256'
$stageRoot = Join-Path ([IO.Path]::GetTempPath()) ($releaseName + '-' + [guid]::NewGuid().ToString('N'))
$packageRoot = Join-Path $stageRoot $releaseName

try {
  if (-not (Test-Path -LiteralPath $docsSource)) { throw "Missing docs source: $docsSource" }
  if (-not (Test-Path -LiteralPath $testsSource)) { throw "Missing tests source: $testsSource" }
  New-Item -ItemType Directory -Path $packageRoot -Force | Out-Null
  Copy-Item -LiteralPath $docsSource -Destination (Join-Path $packageRoot 'docs') -Recurse
  Copy-Item -LiteralPath $testsSource -Destination (Join-Path $packageRoot 'tests') -Recurse

  $forbiddenNames = @('.env', '.env.local', '.git', 'node_modules', '.next', 'private-evidence')
  $members = Get-ChildItem -LiteralPath $packageRoot -Recurse -Force
  $forbidden = $members | Where-Object {
    $name = $_.Name
    $forbiddenNames -contains $name -or
    $name -match '(?i)(credential|auth[-_]?dump|database[-_]?backup|\.dump$|\.backup$)'
  }
  if ($forbidden) { throw "Forbidden package member: $($forbidden.FullName -join ', ')" }

  $textFiles = Get-ChildItem -LiteralPath $packageRoot -Recurse -File |
    Where-Object { $_.Extension -in @('.md', '.sql', '.ts', '.json', '.txt', '.ps1') }
  $secretPatterns = @(
    '(?i)-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----',
    '(?i)postgres(?:ql)?://[^\s:/]+:[^\s@]+@',
    '(?i)(?:service[_-]?role[_-]?key|supabase[_-]?service[_-]?role|password|api[_-]?key|access[_-]?token|refresh[_-]?token)\s*[:=]\s*["''][^"'']{8,}["'']',
    'eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}',
    '(?i)[A-Z0-9._%+-]+@(?!test\.invalid\b)[A-Z0-9.-]+\.[A-Z]{2,}'
  )
  foreach ($file in $textFiles) {
    $content = Get-Content -Raw -LiteralPath $file.FullName
    foreach ($pattern in $secretPatterns) {
      if ($content -match $pattern) { throw "Secret scan match in $($file.FullName)" }
    }
  }

  $inventoryPath = Join-Path $packageRoot 'FILE_INVENTORY.tsv'
  $checksumsPath = Join-Path $packageRoot 'SHA256SUMS.txt'
  $files = Get-ChildItem -LiteralPath $packageRoot -Recurse -File |
    Where-Object { $_.FullName -notin @($inventoryPath, $checksumsPath) } |
    Sort-Object FullName
  $inventory = @('path`tbytes')
  $checksums = @()
  foreach ($file in $files) {
    $relative = $file.FullName.Substring($packageRoot.Length + 1).Replace('\', '/')
    $inventory += "$relative`t$($file.Length)"
    $checksums += "$((Get-FileHash -Algorithm SHA256 -LiteralPath $file.FullName).Hash)  $relative"
  }
  Set-Content -LiteralPath $inventoryPath -Value $inventory -Encoding utf8
  Set-Content -LiteralPath $checksumsPath -Value $checksums -Encoding ascii

  if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
  if (Test-Path -LiteralPath $hashPath) { Remove-Item -LiteralPath $hashPath -Force }
  Compress-Archive -Path (Join-Path $packageRoot '*') -DestinationPath $zipPath -CompressionLevel Optimal
  $zipHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $zipPath).Hash
  Set-Content -LiteralPath $hashPath -Value "$zipHash  $([IO.Path]::GetFileName($zipPath))" -Encoding ascii

  $archive = [IO.Compression.ZipFile]::OpenRead($zipPath)
  try {
    $entryNames = @($archive.Entries | ForEach-Object { $_.FullName })
  } finally { $archive.Dispose() }
  if ($entryNames | Where-Object { $_ -match '(^|/)(\.env(?:\.|$)|\.git|node_modules|\.next|private-evidence)(/|$)' }) {
    throw 'Archive member audit failed'
  }

  [pscustomobject]@{
    Zip = $zipPath
    Bytes = (Get-Item -LiteralPath $zipPath).Length
    Members = $entryNames.Count
    SecretScan = 'PASS'
    MemberAudit = 'PASS'
    SHA256 = $zipHash
  }
} finally {
  if (Test-Path -LiteralPath $stageRoot) {
    $resolvedTemp = [IO.Path]::GetFullPath($stageRoot)
    $tempBase = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
    if (-not $resolvedTemp.StartsWith($tempBase, [StringComparison]::OrdinalIgnoreCase)) {
      throw 'Refusing to remove a staging path outside the OS temp directory'
    }
    Remove-Item -LiteralPath $stageRoot -Recurse -Force
  }
}
