$ErrorActionPreference = "Stop"
$docker = "C:\Users\moham\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe"
$container = "onepilot-pg17-admin-lifecycle-recovery"
$repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$proofFiles = @(
  "supabase\migrations\20260911000100_admin_user_access_operators.sql",
  "supabase\migrations\20260911000200_admin_v1_remote_completion.sql",
  "supabase\migrations\20260913000100_admin_resource_account_provisioning.sql",
  "supabase\migrations\20260913000200_admin_account_lifecycle_reconciliation.sql",
  "tests\v17-admin-security\admin_access_operator_pg17_harness.sql",
  "tests\v17-admin-security\admin_resource_provisioning_pg17_harness.sql",
  "tests\v17-admin-security\admin_account_lifecycle_reconciliation_pg17_harness.sql"
)

if (-not (Test-Path -LiteralPath $docker)) { throw "DOCKER_CLI_NOT_FOUND" }
foreach ($relativePath in $proofFiles) {
  if (-not (Test-Path -LiteralPath (Join-Path $repo $relativePath))) {
    throw "PROOF_FILE_NOT_FOUND=$relativePath"
  }
}

$existing = & $docker ps -a --filter "name=^/$container$" --format "{{.Names}}"
if ($existing -eq $container) { & $docker rm -f $container | Out-Null }

try {
  & $docker run --name $container -e POSTGRES_PASSWORD=onepilot_local_pg17 -d postgres:17.6 | Out-Null
  for ($i=0; $i -lt 40; $i++) {
    & $docker exec $container pg_isready -U postgres 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Milliseconds 500
  }
  if ($LASTEXITCODE -ne 0) { throw "PG17_NOT_READY" }

  $version = & $docker exec $container psql -U postgres -Atc "show server_version;"
  if ($version -notlike "17.6*") { throw "UNEXPECTED_POSTGRES_VERSION=$version" }

  & $docker exec $container mkdir -p /proof | Out-Null
  foreach ($relativePath in $proofFiles) {
    $source = Join-Path $repo $relativePath
    $target = "/proof/$(Split-Path -Leaf $relativePath)"
    & $docker cp $source "${container}:$target" | Out-Null
  }

  $runs = @(
    @{ Database = "access_operator"; Harness = "/proof/admin_access_operator_pg17_harness.sql"; Marker = "ADMIN_ACCESS_OPERATOR_PG17_PASS" },
    @{ Database = "resource_provisioning"; Harness = "/proof/admin_resource_provisioning_pg17_harness.sql"; Marker = "ADMIN_RESOURCE_PROVISIONING_PG17_PASS" },
    @{ Database = "lifecycle_reconciliation"; Harness = "/proof/admin_account_lifecycle_reconciliation_pg17_harness.sql"; Marker = "ADMIN_ACCOUNT_LIFECYCLE_RECONCILIATION_PG17_PASS" }
  )

  foreach ($run in $runs) {
    & $docker exec $container createdb -U postgres $run.Database
    $output = & $docker exec $container psql -U postgres -d $run.Database -v ON_ERROR_STOP=1 -f $run.Harness 2>&1
    if ($LASTEXITCODE -ne 0 -or ($output | Out-String) -notmatch [regex]::Escape($run.Marker)) {
      throw "HARNESS_FAILED=$($run.Database)`n$($output | Out-String)"
    }
    Write-Output $run.Marker
  }

  Write-Output "POSTGRES_VERSION=$version"
  Write-Output "ADMIN_LIFECYCLE_PG17_SUITE_PASS"
} finally {
  $present = & $docker ps -a --filter "name=^/$container$" --format "{{.Names}}"
  if ($present -eq $container) { & $docker rm -f $container | Out-Null }
}
