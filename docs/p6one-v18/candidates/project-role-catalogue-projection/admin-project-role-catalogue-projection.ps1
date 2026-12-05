$ErrorActionPreference='Stop'
$fixture='p6one-role-catalogue-'+[guid]::NewGuid().ToString('N')
$password=[guid]::NewGuid().ToString('N')
try {
 docker run --detach --network none --name $fixture --label 'p6one.fixture=admin-project-role-catalogue' --env "POSTGRES_PASSWORD=$password" postgres:17.6 | Out-Null
 if($LASTEXITCODE){throw 'Could not start the disposable PostgreSQL fixture'}
 $ready=$false
 for($i=0;$i -lt 20;$i++){
  docker exec $fixture pg_isready -q -U postgres -h 127.0.0.1
  if(!$LASTEXITCODE){$ready=$true;break}
  Start-Sleep -Seconds 1
 }
 if(!$ready){throw 'The PostgreSQL fixture did not start'}
 foreach($suffix in @('.sql','-rollback.sql','.test.pg.sql')){
  $name='admin-project-role-catalogue-projection'+$suffix
  docker cp (Join-Path $PSScriptRoot $name) "${fixture}:/tmp/$name"
  if($LASTEXITCODE){throw 'Fixture copy failed'}
 }
 docker exec $fixture psql -X -w -q -U postgres -v ON_ERROR_STOP=1 -f '/tmp/admin-project-role-catalogue-projection.test.pg.sql'
 if($LASTEXITCODE){throw 'Role catalogue fixture failed'}
}finally{
 $label=docker inspect --format '{{ index .Config.Labels "p6one.fixture" }}' $fixture 2>$null
 if($label -eq 'admin-project-role-catalogue'){docker rm -f $fixture | Out-Null}
 $password=$null
}