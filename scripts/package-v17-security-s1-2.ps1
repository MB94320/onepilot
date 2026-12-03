param(
  [string]$RepositoryRoot = (Split-Path -Parent $PSScriptRoot),
  [string]$OutputDirectory = 'C:\Users\moham\OneDrive\Documents\ChatGPT\V17 SECURITY S1.2 — Final Security Gate Closure'
)

$ErrorActionPreference = 'Stop'
$repository = (Resolve-Path -LiteralPath $RepositoryRoot).Path
[IO.Directory]::CreateDirectory($OutputDirectory) | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmssfff'
$stage = Join-Path $OutputDirectory "s12-release-staging-$stamp"
[IO.Directory]::CreateDirectory($stage) | Out-Null

$files = [Collections.Generic.List[string]]::new()
Get-ChildItem -LiteralPath (Join-Path $repository 'docs/v17-security-s1-2') -File -Recurse |
  ForEach-Object { $files.Add($_.FullName) }
Get-ChildItem -LiteralPath (Join-Path $repository 'tests/v17-security-s1-2') -File -Recurse |
  ForEach-Object { $files.Add($_.FullName) }

$explicit = @(
  'scripts/prepare-v17-security-s1-2.ps1',
  'scripts/package-v17-security-s1-2.ps1',
  'src/lib/server/authorization/requireServerMutation.ts',
  'src/lib/server/authorization/requireOrganizationAccessCore.ts',
  'src/lib/server/authorization/goldenCapabilities.ts',
  'src/lib/projects/projectMutationContract.ts',
  'src/lib/projects/projectMutations.ts',
  'src/lib/projects/projectLifecycle.ts',
  'src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts',
  'src/app/[orgId]/(protected)/projects/[id]/page.tsx',
  'src/app/[orgId]/(protected)/projects/actions/page.tsx',
  'src/app/[orgId]/(protected)/(project-planning-access)/projects/gantt/page.tsx',
  'src/app/[orgId]/(protected)/projects/page.tsx',
  'src/app/[orgId]/(protected)/projects/performance/page.tsx',
  'src/app/[orgId]/(protected)/projects/timeline/page.tsx',
  'src/components/golden/GoldenProjectPage.tsx',
  'src/components/projects/ProjectManagementPage.tsx',
  'src/components/projects/ProjectDetailPage.tsx',
  'src/components/projects/ProjectEntityForm.tsx',
  'src/components/projects/ProjectTaskEditDrawer.tsx',
  'src/components/projects/ProjectSkillRequirementsForm.tsx',
  'src/components/projects/ProjectSpecializedUi.tsx'
)
foreach ($relative in $explicit) {
  $source = Join-Path $repository $relative
  if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw "Missing allowlisted file: $relative" }
  $files.Add($source)
}

$uniqueFiles = $files | Sort-Object -Unique
foreach ($source in $uniqueFiles) {
  $relative = [IO.Path]::GetRelativePath($repository, $source)
  if ($relative -match '(^|[\\/])(\.env|\.git|node_modules|\.next)([\\/]|$)' -or $relative -match '\.(dump|backup)$') {
    throw "Forbidden member: $relative"
  }
  $destination = Join-Path $stage $relative
  [IO.Directory]::CreateDirectory((Split-Path -Parent $destination)) | Out-Null
  Copy-Item -LiteralPath $source -Destination $destination
}

$secretPatterns = @(
  'eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}',
  'sb_secret_[A-Za-z0-9_-]{12,}',
  'gh[pousr]_[A-Za-z0-9]{20,}',
  'AKIA[0-9A-Z]{16}',
  '(?i)SUPABASE_SERVICE_ROLE_KEY\s*=\s*\S+',
  '(?i)SUPABASE_ACCESS_TOKEN\s*=\s*\S+'
)
foreach ($file in Get-ChildItem -LiteralPath $stage -File -Recurse) {
  $text = [IO.File]::ReadAllText($file.FullName)
  foreach ($pattern in $secretPatterns) {
    if ($text -match $pattern) { throw "Secret scan failed: $($file.FullName)" }
  }
}

$manifestPath = Join-Path $stage 'PACKAGE_AUDIT.txt'
$memberPaths = Get-ChildItem -LiteralPath $stage -File -Recurse |
  ForEach-Object { [IO.Path]::GetRelativePath($stage, $_.FullName).Replace('\\','/') } |
  Sort-Object
$totalBytes = (Get-ChildItem -LiteralPath $stage -File -Recurse | Measure-Object -Property Length -Sum).Sum
@(
  'ONEPILOT V17 SECURITY S1.2 FINAL GATE',
  'SECRET_SCAN=PASS',
  'FORBIDDEN_MEMBER_SCAN=PASS',
  "MEMBER_COUNT_BEFORE_AUDIT=$($memberPaths.Count)",
  "TOTAL_BYTES_BEFORE_AUDIT=$totalBytes",
  'PRIVATE_T0_INCLUDED=NO',
  'REMOTE_WRITE_PERFORMED=NO',
  '--- MEMBERS ---'
) + $memberPaths | Set-Content -LiteralPath $manifestPath -Encoding utf8

$zip = Join-Path $OutputDirectory 'ONEPILOT_V17_SECURITY_S1_2_FINAL_GATE.zip'
$stageItems = Get-ChildItem -LiteralPath $stage
Compress-Archive -Path $stageItems.FullName -DestinationPath $zip -Force
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
  $members = @($archive.Entries | Where-Object { $_.Name })
  if (-not ($members.FullName -contains 'PACKAGE_AUDIT.txt')) { throw 'Archive audit member missing.' }
  foreach ($member in $members) {
    if ($member.FullName -match '(^|/)(\.env|\.git|node_modules|\.next)(/|$)' -or $member.FullName -match '\.(dump|backup)$') {
      throw "Forbidden archive member: $($member.FullName)"
    }
  }
} finally { $archive.Dispose() }

$hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
$sidecar = "$zip.sha256"
Set-Content -LiteralPath $sidecar -Value "$hash  ONEPILOT_V17_SECURITY_S1_2_FINAL_GATE.zip" -Encoding ascii
Write-Output "ZIP=$zip"
Write-Output "SHA256=$hash"
Write-Output "MEMBERS=$($members.Count)"
Write-Output 'SECRET_SCAN=PASS'
Write-Output 'FORBIDDEN_MEMBER_SCAN=PASS'
