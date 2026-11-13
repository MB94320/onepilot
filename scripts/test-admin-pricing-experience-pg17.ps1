$ErrorActionPreference = 'Stop'

$docker = 'C:\Users\moham\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe'
$container = 'onepilot-pg17-admin-pricing-experience'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$files = [ordered]@{
  'scaffold.sql' = Join-Path $repo 'tests\v17-admin-security\platform_admin_control_plane_pg17_scaffold.sql'
  'control-plane.sql' = Join-Path $repo 'docs\v17-admin-platform-final\candidates\20260919000100_platform_admin_control_plane.sql'
  'saas.sql' = Join-Path $repo 'supabase\migrations\20260920000100_admin_saas_control_plane_v1.sql'
  'summary.sql' = Join-Path $repo 'supabase\migrations\20260920000110_admin_account_subscription_summary.sql'
  'acceptance.sql' = Join-Path $repo 'supabase\migrations\20260920000120_admin_product_acceptance_v1.sql'
  'pricing.sql' = Join-Path $repo 'supabase\migrations\20260925000140_admin_pricing_experience_forward_fix.sql'
  'assertions.sql' = Join-Path $repo 'tests\v17-admin-security\admin_pricing_experience_pg17_assertions.sql'
  'rollback.sql' = Join-Path $repo 'docs\v17-admin-platform-final\candidates\20260925000140_admin_pricing_experience_forward_fix.rollback.sql'
  'rollback-assertions.sql' = Join-Path $repo 'tests\v17-admin-security\admin_pricing_experience_pg17_rollback.sql'
}

if (-not (Test-Path -LiteralPath $docker)) { throw 'DOCKER_CLI_NOT_FOUND' }
$existing = & $docker ps -a --filter "name=^/$container$" --format '{{.Names}}'
if ($existing -eq $container) { & $docker rm -f $container | Out-Null }

try {
  & $docker run --name $container -e POSTGRES_PASSWORD=onepilot_local_pg17 -d postgres:17.6 | Out-Null
  for ($i = 0; $i -lt 40; $i++) {
    & $docker exec $container pg_isready -U postgres 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Milliseconds 500
  }
  if ($LASTEXITCODE -ne 0) { throw 'PG17_NOT_READY' }
  $version = & $docker exec $container psql -U postgres -Atc 'show server_version;'
  if ($version -notlike '17.6*') { throw "UNEXPECTED_POSTGRES_VERSION=$version" }

  foreach ($entry in $files.GetEnumerator()) {
    & $docker cp $entry.Value "${container}:/tmp/$($entry.Key)" | Out-Null
  }
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/scaffold.sql | Out-Null
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -c "CREATE TABLE public.authorization_audit_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), occurred_at timestamptz NOT NULL DEFAULT statement_timestamp(), user_id uuid REFERENCES auth.users(id), target_user_id uuid REFERENCES auth.users(id), organization_id uuid REFERENCES public.organizations(id), module_key text NOT NULL, submodule_key text, action_key text NOT NULL, resource_type text, resource_id uuid, decision text NOT NULL, reason text NOT NULL, decision_source text NOT NULL, request_id uuid, session_id uuid, metadata jsonb NOT NULL DEFAULT '{}'::jsonb);" | Out-Null
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/control-plane.sql | Out-Null
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/saas.sql | Out-Null
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/summary.sql | Out-Null
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/acceptance.sql | Out-Null
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/pricing.sql | Out-Null
  $before = & $docker exec $container psql -U postgres -Atc "SELECT count(*) FROM public.platform_plan_versions;"
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/pricing.sql | Out-Null
  $after = & $docker exec $container psql -U postgres -Atc "SELECT count(*) FROM public.platform_plan_versions;"
  if ($before -ne $after) { throw "EXACT_REAPPLY_CREATED_VERSION=$before->$after" }
  $result = & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -Atf /tmp/assertions.sql
  if ($LASTEXITCODE -ne 0 -or $result -notcontains 'ADMIN_PRICING_EXPERIENCE_PG17_PASS') { throw "PRICING_ASSERTIONS_FAILED=$($result -join '|')" }
  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/rollback.sql | Out-Null
  $rollback = & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -Atf /tmp/rollback-assertions.sql
  if ($LASTEXITCODE -ne 0 -or $rollback -notcontains 'ADMIN_PRICING_EXPERIENCE_ROLLBACK_PASS') { throw "PRICING_ROLLBACK_FAILED=$($rollback -join '|')" }

  Write-Output "POSTGRES_VERSION=$version"
  Write-Output 'ADMIN_PRICING_EXPERIENCE_PG17_PASS'
  Write-Output 'ADMIN_PRICING_EXPERIENCE_EXACT_REAPPLY_PASS'
  Write-Output 'ADMIN_PRICING_EXPERIENCE_ROLLBACK_PASS'
} finally {
  $present = & $docker ps -a --filter "name=^/$container$" --format '{{.Names}}'
  if ($present -eq $container) { & $docker rm -f $container | Out-Null }
}
