$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$entitlement=Get-Content -Raw 'P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql'
$definition=[regex]::Match($entitlement,'(?s)CREATE FUNCTION p6one_commercial\.feature_entitled\(.*?\$\$;')
if (!$definition.Success) { throw 'Existing entitlement definition unavailable' }
$existing=Get-Content -Raw 'founder-tenant-admin-authority.test.pg.sql'
$split=$existing.IndexOf('INSERT INTO public.platform_plan_versions VALUES')
if ($split -le 0) { throw 'Existing authority foundation fixture unavailable' }
$fixture=$existing.Substring(0,$split)
$paths=@('founder-tenant-admin-authority.sql','founder-demo-tenant-authority.sql',
 'founder-demo-tenant-authority-rollback.sql','founder-demo-tenant-authority.test.pg.sql')
$name='p6one-founder-demo-tenant-' + [Guid]::NewGuid().ToString('N')
docker run -d --rm --pull=never --network none --name $name --tmpfs /var/lib/postgresql/data -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17.6 | Out-Null
if ($LASTEXITCODE) { throw 'Isolated PostgreSQL failed to start' }
try {
 docker exec $name mkdir -p /fixture
 if ($LASTEXITCODE) { throw 'Fixture directory failed' }
 foreach ($file in $paths) {
   docker cp $file "$($name):/fixture/$file"
   if ($LASTEXITCODE) { throw "Copy failed: $file" }
 }
 $definition.Value | docker exec -i $name sh -c 'cat > /fixture/feature-entitled.fixture.sql'
 if ($LASTEXITCODE) { throw 'Entitlement fixture extraction failed' }
 $fixture | docker exec -i $name sh -c 'cat > /fixture/demo-founder-foundation.fixture.sql'
 if ($LASTEXITCODE) { throw 'Founder fixture extraction failed' }
 for ($i=0; $i -lt 30; $i++) {
   docker exec $name pg_isready -h 127.0.0.1 -U postgres 2>$null | Out-Null
   if (!$LASTEXITCODE) { break }
   Start-Sleep -Seconds 1
 }
 docker exec $name psql -q -X -U postgres -h 127.0.0.1 -v ON_ERROR_STOP=1 -f /fixture/founder-demo-tenant-authority.test.pg.sql
 if ($LASTEXITCODE) { throw 'Verified tenant mode qualification failed' }
} finally {
 docker stop $name | Out-Null
}
