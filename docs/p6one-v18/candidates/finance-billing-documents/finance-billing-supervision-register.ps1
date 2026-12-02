$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$canonical = Get-Content -Raw '../../../../supabase/migrations/20260930000200_p6one_v18_lot1_canonical_core.sql'
$definitions = [regex]::Matches($canonical, '(?s)CREATE OR REPLACE FUNCTION public\.(p6one_authorization_decision|p6one_authorize)\(.*?\$\$;')
if ($definitions.Count -ne 2) { throw 'Canonical authorization definitions unavailable' }
$paths = @(
  'finance-billing-object-scope.sql',
  'finance-billing-object-scope.test.pg.sql',
  'finance-billing-supervision-register.sql',
  'finance-billing-supervision-register-rollback.sql',
  'finance-billing-supervision-register.test.pg.sql'
)
$name = 'p6one-supervision-register-' + [Guid]::NewGuid().ToString('N')
docker run -d --rm --pull=never --network none --name $name --tmpfs /var/lib/postgresql/data -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17.6 | Out-Null
if ($LASTEXITCODE) { throw 'Could not start disposable, isolated PostgreSQL' }
try {
  docker exec $name mkdir -p /fixture
  if ($LASTEXITCODE) { throw 'Could not prepare fixture directory' }
  foreach ($file in $paths) {
    docker cp $file "$($name):/fixture/$file"
    if ($LASTEXITCODE) { throw "Could not load $file" }
  }
  ($definitions.Value -join [Environment]::NewLine) | docker exec -i $name sh -c 'cat > /fixture/canonical-authorization.fixture.sql'
  if ($LASTEXITCODE) { throw 'Could not load canonical authorization fixture' }
  for ($i=0; $i -lt 30; $i++) {
    docker exec $name pg_isready -h 127.0.0.1 -U postgres 2>$null | Out-Null
    if (!$LASTEXITCODE) { break }
    Start-Sleep -Seconds 1
  }
  docker exec $name psql -q -X -h 127.0.0.1 -U postgres -v ON_ERROR_STOP=1 -f /fixture/finance-billing-supervision-register.test.pg.sql
  if ($LASTEXITCODE) { throw 'Supervision register qualification failed' }
} finally {
  docker stop $name | Out-Null
}
