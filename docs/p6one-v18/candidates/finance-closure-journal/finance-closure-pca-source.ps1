param([switch]$WithPurchase)
$ErrorActionPreference='Stop'
$billing=Join-Path $PSScriptRoot '..\finance-billing-documents'
$purchase=Join-Path $PSScriptRoot '..\finance-closure-purchase-extract.sql'
$test='finance-closure-pca-source.test.pg.sql'
$name='p6one-pca-'+[Guid]::NewGuid().ToString('N')
docker run -d --rm --pull=never --network none --name $name --tmpfs /var/lib/postgresql/data -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17.6 | Out-Null
if($LASTEXITCODE){throw 'Isolated PostgreSQL unavailable'}
try {
 docker exec $name mkdir -p /fixture
 $files=@('finance-billing-invoice-issue.sql','finance-billing-invoice-issue-rollback.sql','finance-billing-invoice-issue.test.pg.sql',
  'finance-billing-document-lifecycle.sql','finance-billing-document-lifecycle-rollback.sql','finance-billing-document-lifecycle.test.pg.sql',
  'finance-billing-bdf-issue.sql') | ForEach-Object {Join-Path $billing $_}
 $files+=@('finance-closure-journal.sql','finance-closure-pca-source.sql','finance-closure-pca-source-rollback.sql',$test) |
  ForEach-Object {Join-Path $PSScriptRoot $_}
 if($WithPurchase){$files+=$purchase}
 foreach($file in $files){
  $leaf=Split-Path $file -Leaf
  docker cp $file "$($name):/fixture/$leaf"
  if($LASTEXITCODE){throw "Cannot stage $leaf"}
 }
 for($i=0;$i -lt 30;$i++){docker exec $name pg_isready -h 127.0.0.1 -U postgres *> $null; if(!$LASTEXITCODE){break}; Start-Sleep -Seconds 1}
 $variant=if($WithPurchase){@('-v','with_purchase=1')}else{@()}
 docker exec $name psql -q -X -h 127.0.0.1 -U postgres -v ON_ERROR_STOP=1 @variant -f "/fixture/$test"
 if($LASTEXITCODE){throw 'PCA qualification failed'}
} finally {docker stop $name | Out-Null}
