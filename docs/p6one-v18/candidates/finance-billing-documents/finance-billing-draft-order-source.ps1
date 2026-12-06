$ErrorActionPreference='Stop'
$test='finance-billing-draft-order-source.test.pg.sql'
$name='p6one-billing-order-source-'+[Guid]::NewGuid().ToString('N')
docker run -d --rm --pull=never --network none --name $name --tmpfs /var/lib/postgresql/data -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17.6 | Out-Null
if($LASTEXITCODE){throw 'Isolated PostgreSQL unavailable'}
try {
 docker exec $name mkdir -p /fixture
 foreach($file in @('finance-billing-draft-order-source.sql','finance-billing-draft-order-source-rollback.sql',$test)){
  docker cp (Join-Path $PSScriptRoot $file) "$($name):/fixture/$file"
  if($LASTEXITCODE){throw 'Cannot stage SQL fixture'}
 }
 for($i=0;$i -lt 30;$i++){docker exec $name pg_isready -h 127.0.0.1 -U postgres *> $null; if(!$LASTEXITCODE){break}; Start-Sleep -Seconds 1}
 docker exec $name psql -q -X -h 127.0.0.1 -U postgres -v ON_ERROR_STOP=1 -f "/fixture/$test"
 if($LASTEXITCODE){throw 'Order source qualification failed'}
} finally {docker stop $name | Out-Null}
