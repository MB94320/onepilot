param([string]$Repository = 'C:\projets\onepilot')
$ErrorActionPreference = 'Stop'
$stageRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$outputRoot = Split-Path -Parent $stageRoot
$name = 'ONEPILOT_V17_PHASE3_3_GOLDEN_TEMPLATE_PROJECT_RECOVERY.zip'
$destination = Join-Path $outputRoot $name
if (Test-Path -LiteralPath $destination) { throw 'Archive already exists; do not overwrite release evidence.' }
$sourceRoot = [IO.Path]::GetFullPath($Repository).TrimEnd('\')
$members = [Collections.Generic.SortedDictionary[string,string]]::new()
function AddMember([string]$relative) {
  $path = [IO.Path]::GetFullPath((Join-Path $sourceRoot $relative))
  if (-not $path.StartsWith($sourceRoot + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Member escaped source root' }
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing member: $relative" }
  $entry = $relative.Replace('\','/')
  if ($entry -match '(^|/)(\.git|\.next|node_modules|local-source-before|backups?)(/|$)|(^|/)\.env|\.(pem|p12|key|zip|bak|dump)$') { throw "Forbidden member: $entry" }
  $members[$entry] = $path
}
foreach ($directory in @('src','tests','docs/v16-security/phase1a5/candidates','docs/v17-phase3/migrations-candidates','docs/v17-phase3-1/candidates','docs/v17-phase3-2/candidates','docs/v17-phase3-2/fixtures')) {
  foreach ($file in Get-ChildItem -LiteralPath (Join-Path $sourceRoot $directory) -Recurse -File) {
    if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Reparse points are not allowed in the archive.' }
    AddMember ([IO.Path]::GetRelativePath($sourceRoot, $file.FullName))
  }
}
foreach ($file in Get-ChildItem -LiteralPath (Join-Path $sourceRoot 'docs/v17-phase3-3') -File) {
  if ($file.Extension -in @('.md','.sql')) { AddMember ([IO.Path]::GetRelativePath($sourceRoot, $file.FullName)) }
}
foreach ($relative in @(
  'package.json','package-lock.json','tsconfig.json','next.config.ts','postcss.config.mjs','eslint.config.mjs',
  'README_RELEASE_V17_PHASE3_3.md','public/logo.png','public/logo_Onepilot_texte.png',
  'scripts/package-v17-phase3-3.ps1',
  'docs/v17-phase3-3/evidence/final-checks.json','docs/v17-phase3-3/evidence/browser-qa.json',
  'docs/v17-phase3-3/evidence/tests-final.tap',
  'docs/v17-phase3-3/screenshots/login-light.png','docs/v17-phase3-3/screenshots/login-dark.png',
  'docs/v17-phase3-3/screenshots/login-mobile.png',
  'docs/v17-phase3-3/screenshots/golden-filtered-light.png','docs/v17-phase3-3/screenshots/golden-filtered-dark.png'
)) { AddMember $relative }
# No raw lint JSON (contains copies of historical source), sync manifest, credentials,
# business exports or unredacted authenticated screenshots are packaged.
$hashes = [Collections.Generic.SortedDictionary[string,string]]::new()
$secretPatterns = @(
  '-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----',
  'eyJ[A-Za-z0-9_-]{25,}\.[A-Za-z0-9_-]{25,}\.[A-Za-z0-9_-]{20,}',
  '(?i)(service_role|SUPABASE_SERVICE_ROLE_KEY|NEXT_PUBLIC_SUPABASE_ANON_KEY)\s*[:=]\s*["''][A-Za-z0-9_-]{32,}',
  'postgres(?:ql)?://[^\s:]+:[^\s@]+@'
)
foreach ($entry in $members.GetEnumerator()) {
  $bytes = [IO.File]::ReadAllBytes($entry.Value)
  if ([IO.Path]::GetExtension($entry.Value) -notin @('.png','.jpg','.jpeg','.ico','.woff','.woff2')) {
    $body = [Text.Encoding]::UTF8.GetString($bytes)
    foreach ($pattern in $secretPatterns) { if ($body -match $pattern) { throw "Potential secret detected; review privately: $($entry.Key)" } }
  }
  $hashes[$entry.Key] = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()
}
$partial = Join-Path $outputRoot ('phase3-3-' + [Guid]::NewGuid().ToString('N') + '.partial.zip')
$stream = [IO.File]::Open($partial, [IO.FileMode]::CreateNew)
$zip = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($entry in $members.GetEnumerator()) {
    $bytes = [IO.File]::ReadAllBytes($entry.Value)
    if ([Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant() -ne $hashes[$entry.Key]) { throw "Concurrent source change: $($entry.Key)" }
    $item = $zip.CreateEntry($entry.Key, [IO.Compression.CompressionLevel]::Optimal)
    $targetStream = $item.Open()
    try { $targetStream.Write($bytes, 0, $bytes.Length) } finally { $targetStream.Dispose() }
  }
  $checksums = ($hashes.GetEnumerator() | ForEach-Object { "$($_.Value)  $($_.Key)" }) -join "`n"
  $bytes = [Text.Encoding]::UTF8.GetBytes($checksums + "`n")
  $targetStream = $zip.CreateEntry('CHECKSUMS.sha256').Open()
  try { $targetStream.Write($bytes, 0, $bytes.Length) } finally { $targetStream.Dispose() }
} finally { $zip.Dispose(); $stream.Dispose() }
$verified = [IO.Compression.ZipFile]::OpenRead($partial)
try {
  if ($verified.Entries.Count -ne $members.Count + 1) { throw 'Archive member count mismatch' }
  foreach ($entry in $verified.Entries) {
    if ($entry.FullName -eq 'CHECKSUMS.sha256') { continue }
    if (-not $hashes.ContainsKey($entry.FullName)) { throw 'Unexpected archive member' }
    $entryStream = $entry.Open()
    try {
      $actual = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($entryStream)).ToLowerInvariant()
      if ($actual -ne $hashes[$entry.FullName]) { throw "Checksum mismatch: $($entry.FullName)" }
    } finally { $entryStream.Dispose() }
  }
} finally { $verified.Dispose() }
if (-not ([IO.Path]::GetFullPath($partial)).StartsWith($outputRoot + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Invalid temporary archive target' }
Move-Item -LiteralPath $partial -Destination $destination
$sha = (Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash.ToLowerInvariant()
"$sha  $name" | Set-Content -LiteralPath ($destination + '.sha256') -Encoding utf8
$audit = [ordered]@{ archive=$name; sha256=$sha; members=$members.Count + 1; bytes=(Get-Item -LiteralPath $destination).Length; perFileChecksumsVerified=$true; forbiddenMembers=0; secretPatternFindings=0; excluded=@('env','secrets','credentials','business dumps','node_modules','.next','.git','backups','raw lint snapshots'); files=@($members.Keys) }
$audit | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath ($destination + '.audit.json') -Encoding utf8
$audit | Select-Object archive,sha256,members,bytes,perFileChecksumsVerified,forbiddenMembers,secretPatternFindings | Format-List
