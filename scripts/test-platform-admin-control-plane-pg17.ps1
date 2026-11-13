$ErrorActionPreference = "Stop"
$docker = "C:\Users\moham\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe"
$container = "onepilot-pg17-platform-admin-recovery"
$repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$candidate = Join-Path $repo "docs\v17-admin-platform-final\candidates\20260919000100_platform_admin_control_plane.sql"
$rollback = Join-Path $repo "docs\v17-admin-platform-final\candidates\20260919000100_platform_admin_control_plane.rollback.sql"
$scaffold = Join-Path $repo "tests\v17-admin-security\platform_admin_control_plane_pg17_scaffold.sql"
$assertions = Join-Path $repo "tests\v17-admin-security\platform_admin_control_plane_pg17_assertions.sql"

if (-not (Test-Path -LiteralPath $docker)) { throw "DOCKER_CLI_NOT_FOUND" }
$existing = & $docker ps -a --filter "name=^/$container$" --format "{{.Names}}"
if ($existing -eq $container) { & $docker rm -f $container | Out-Null }

try {
  & $docker run --name $container -e POSTGRES_PASSWORD=onepilot_local_pg17 -p 127.0.0.1:55445:5432 -d postgres:17.6 | Out-Null
  for ($i=0; $i -lt 40; $i++) {
    & $docker exec $container pg_isready -U postgres 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Milliseconds 500
  }
  if ($LASTEXITCODE -ne 0) { throw "PG17_NOT_READY" }
  $version = & $docker exec $container psql -U postgres -Atc "show server_version;"
  if ($version -notlike "17.6*") { throw "UNEXPECTED_POSTGRES_VERSION=$version" }

  & $docker cp $scaffold "${container}:/tmp/scaffold.sql" | Out-Null
  & $docker cp $candidate "${container}:/tmp/candidate.sql" | Out-Null
  & $docker cp $assertions "${container}:/tmp/assertions.sql" | Out-Null
  & $docker cp $rollback "${container}:/tmp/rollback.sql" | Out-Null
  & $docker exec $container psql -U postgres -f /tmp/scaffold.sql
  & $docker exec $container psql -U postgres -f /tmp/candidate.sql
  & $docker exec $container psql -U postgres -f /tmp/candidate.sql
  & $docker exec $container psql -U postgres -f /tmp/assertions.sql

  & $docker exec $container psql -U postgres -v ON_ERROR_STOP=1 -c "INSERT INTO public.organization_admin_capacity(organization_id,seats_limit,billing_status) VALUES ('10000000-0000-4000-8000-000000000002',1,'active');" | Out-Null
  $query1 = "BEGIN; INSERT INTO public.admin_user_invitations(organization_id,email,status) VALUES ('10000000-0000-4000-8000-000000000002','race-a@example.test','pending'); SELECT pg_sleep(2); COMMIT;"
  $query2 = "INSERT INTO public.admin_user_invitations(organization_id,email,status) VALUES ('10000000-0000-4000-8000-000000000002','race-b@example.test','pending');"
  $job1 = Start-Job -ScriptBlock { param($d,$c,$q) $o = & $d exec $c psql -U postgres -v ON_ERROR_STOP=1 -c $q 2>&1; [pscustomobject]@{ Output=($o | Out-String); ExitCode=$LASTEXITCODE } } -ArgumentList $docker,$container,$query1
  Start-Sleep -Milliseconds 250
  $job2 = Start-Job -ScriptBlock { param($d,$c,$q) $o = & $d exec $c psql -U postgres -v ON_ERROR_STOP=1 -c $q 2>&1; [pscustomobject]@{ Output=($o | Out-String); ExitCode=$LASTEXITCODE } } -ArgumentList $docker,$container,$query2
  Wait-Job $job1,$job2 | Out-Null
  $out1 = Receive-Job $job1; $out2 = Receive-Job $job2
  Remove-Job $job1,$job2
  $combined = "$($out1.Output)`n$($out2.Output)"
  $exitCodes = @([int]$out1.ExitCode,[int]$out2.ExitCode)
  $rows = [int](& $docker exec $container psql -U postgres -Atc "select count(*) from public.admin_user_invitations where organization_id='10000000-0000-4000-8000-000000000002';")
  if ($rows -ne 1 -or ($exitCodes | Where-Object { $_ -eq 0 }).Count -ne 1 -or $combined -notmatch "ADMIN_SEAT_LIMIT_REACHED") {
    throw "SEAT_CONCURRENCY_FAILED rows=$rows exitCodes=$($exitCodes -join ',') output=$combined"
  }
  Write-Output "SEAT_CONCURRENCY_PASS rows=$rows"

  & $docker exec $container psql -U postgres -f /tmp/rollback.sql
  $remaining = & $docker exec $container psql -U postgres -Atc "select concat(coalesce(to_regclass('public.organization_admin_capacity')::text,'NULL'),'|',coalesce(to_regprocedure('public.get_platform_admin_control_plane()')::text,'NULL'));"
  if ($remaining -ne "NULL|NULL") { throw "ROLLBACK_FAILED=$remaining" }
  Write-Output "POSTGRES_VERSION=$version"
  Write-Output "PLATFORM_ADMIN_CONTROL_PLANE_PG17_REPLAY_PASS"
  Write-Output "PLATFORM_ADMIN_CONTROL_PLANE_EXACT_REAPPLY_PASS"
  Write-Output "PLATFORM_ADMIN_CONTROL_PLANE_ROLLBACK_PASS"
} finally {
  $present = & $docker ps -a --filter "name=^/$container$" --format "{{.Names}}"
  if ($present -eq $container) { & $docker rm -f $container | Out-Null }
}
