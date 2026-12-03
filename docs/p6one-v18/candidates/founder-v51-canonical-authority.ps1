$ErrorActionPreference = 'Stop'
$name = "p6one-v51-authority-$([Guid]::NewGuid().ToString('N'))"
docker run -d --rm --pull=never --network none --name $name --tmpfs /var/lib/postgresql/data -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17.6 | Out-Null
if ($LASTEXITCODE) { throw 'Isolated PostgreSQL failed to start' }
try {
  docker exec $name mkdir -p /fixture
  if ($LASTEXITCODE) { throw 'Fixture directory failed' }
  foreach ($file in @('founder-v51-canonical-authority.sql','founder-v51-canonical-authority-rollback.sql','founder-v51-canonical-authority.test.pg.sql','founder-v52-internal-feature-catalog.sql','founder-v52-internal-feature-catalog-rollback.sql','founder-v52-internal-feature-catalog.test.pg.sql')) {
    docker cp (Join-Path $PSScriptRoot $file) "${name}:/fixture/$file"
    if ($LASTEXITCODE) { throw "Copy failed: $file" }
  }
  for ($attempt=0; $attempt -lt 30; $attempt++) {
    docker exec $name pg_isready -h 127.0.0.1 -U postgres 2>$null | Out-Null
    if (!$LASTEXITCODE) { break }
    Start-Sleep -Seconds 1
  }
  docker exec $name psql -q -X -U postgres -h 127.0.0.1 -v ON_ERROR_STOP=1 -f /fixture/founder-v51-canonical-authority.test.pg.sql
  if ($LASTEXITCODE) { throw 'Founder V5.1 authority test failed' }
} finally {
  docker stop $name | Out-Null
}
