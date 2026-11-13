$ErrorActionPreference = 'Stop'

$docker = 'C:\Users\moham\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe'
$container = 'onepilot-pg17-admin-saas-control-plane'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$scaffold = Join-Path $repo 'tests\v17-admin-security\platform_admin_control_plane_pg17_scaffold.sql'
$controlPlane = Join-Path $repo 'docs\v17-admin-platform-final\candidates\20260919000100_platform_admin_control_plane.sql'
$candidate = Join-Path $repo 'supabase\migrations\20260920000100_admin_saas_control_plane_v1.sql'
$summaryCandidate = Join-Path $repo 'supabase\migrations\20260920000110_admin_account_subscription_summary.sql'
$acceptanceCandidate = Join-Path $repo 'supabase\migrations\20260920000120_admin_product_acceptance_v1.sql'
$assertions = Join-Path $repo 'tests\v17-admin-security\admin_saas_control_plane_pg17_assertions.sql'
$acceptanceAssertions = Join-Path $repo 'tests\v17-admin-security\admin_product_acceptance_v1_pg17_assertions.sql'

if (-not (Test-Path -LiteralPath $docker)) { throw 'DOCKER_CLI_NOT_FOUND' }
$existing = & $docker ps -a --filter "name=^/$container$" --format '{{.Names}}'
if ($existing -eq $container) { & $docker rm -f $container | Out-Null }

try {
  & $docker run --name $container -e POSTGRES_PASSWORD=onepilot_local_pg17 -d postgres:17.6 | Out-Null
  for ($i=0; $i -lt 40; $i++) {
    & $docker exec $container pg_isready -U postgres 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Milliseconds 500
  }
  if ($LASTEXITCODE -ne 0) { throw 'PG17_NOT_READY' }

  $version = & $docker exec $container psql -U postgres -Atc 'show server_version;'
  if ($version -notlike '17.6*') { throw "UNEXPECTED_POSTGRES_VERSION=$version" }

  & $docker cp $scaffold "${container}:/tmp/scaffold.sql" | Out-Null
  & $docker cp $controlPlane "${container}:/tmp/control-plane.sql" | Out-Null
  & $docker cp $candidate "${container}:/tmp/candidate.sql" | Out-Null
  & $docker cp $summaryCandidate "${container}:/tmp/summary-candidate.sql" | Out-Null
  & $docker cp $acceptanceCandidate "${container}:/tmp/acceptance-candidate.sql" | Out-Null
  & $docker cp $assertions "${container}:/tmp/assertions.sql" | Out-Null
  & $docker cp $acceptanceAssertions "${container}:/tmp/acceptance-assertions.sql" | Out-Null

  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/scaffold.sql
  if ($LASTEXITCODE -ne 0) { throw 'SCAFFOLD_REPLAY_FAILED' }
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -c "CREATE TABLE public.authorization_audit_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), occurred_at timestamptz NOT NULL DEFAULT statement_timestamp(), user_id uuid REFERENCES auth.users(id), target_user_id uuid REFERENCES auth.users(id), organization_id uuid REFERENCES public.organizations(id), module_key text NOT NULL, submodule_key text, action_key text NOT NULL, resource_type text, resource_id uuid, decision text NOT NULL, reason text NOT NULL, decision_source text NOT NULL, metadata jsonb NOT NULL DEFAULT '{}'::jsonb);"
  if ($LASTEXITCODE -ne 0) { throw 'AUDIT_SCAFFOLD_FAILED' }
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/control-plane.sql
  if ($LASTEXITCODE -ne 0) { throw 'CONTROL_PLANE_REPLAY_FAILED' }
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/candidate.sql
  if ($LASTEXITCODE -ne 0) { throw 'CANDIDATE_REPLAY_FAILED' }
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/summary-candidate.sql
  if ($LASTEXITCODE -ne 0) { throw 'SUMMARY_CANDIDATE_REPLAY_FAILED' }
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/assertions.sql
  if ($LASTEXITCODE -ne 0) { throw 'ASSERTIONS_FAILED' }
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/acceptance-candidate.sql
  if ($LASTEXITCODE -ne 0) { throw 'ACCEPTANCE_CANDIDATE_REPLAY_FAILED' }
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/acceptance-assertions.sql
  if ($LASTEXITCODE -ne 0) { throw 'ACCEPTANCE_ASSERTIONS_FAILED' }
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/candidate.sql
  if ($LASTEXITCODE -ne 0) { throw 'EXACT_REAPPLY_FAILED' }
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/summary-candidate.sql
  if ($LASTEXITCODE -ne 0) { throw 'SUMMARY_EXACT_REAPPLY_FAILED' }
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/acceptance-candidate.sql
  if ($LASTEXITCODE -ne 0) { throw 'ACCEPTANCE_EXACT_REAPPLY_FAILED' }

  $summary = & $docker exec $container psql -U postgres -Atc "select concat((select count(*) from public.platform_plans),'|',(select count(*) from public.platform_plan_versions),'|',(select count(*) from public.platform_subscriptions),'|',(select count(*) from public.account_privacy_requests));"
  if ($summary -ne '5|7|5|1') { throw "IDEMPOTENCE_OR_DATA_PRESERVATION_FAILED=$summary" }

  Write-Output "POSTGRES_VERSION=$version"
  Write-Output 'ADMIN_SAAS_CONTROL_PLANE_PG17_PASS'
  Write-Output 'ADMIN_SAAS_CONTROL_PLANE_EXACT_REAPPLY_PASS'
  Write-Output 'ADMIN_PRODUCT_ACCEPTANCE_V1_PG17_PASS'
  Write-Output "DATA_PRESERVATION=$summary"
} finally {
  $present = & $docker ps -a --filter "name=^/$container$" --format '{{.Names}}'
  if ($present -eq $container) { & $docker rm -f $container | Out-Null }
}
