param(
 [Parameter(Mandatory)][string]$Container,
 [Parameter(Mandatory)][string]$FixtureDbPassword,
 [Parameter(Mandatory)][string]$Stage
)
$ErrorActionPreference='Stop'
$fixtureLabel=docker inspect -f '{{index .Config.Labels "p6one.fixture"}}' $Container
$networkMode=docker inspect -f '{{.HostConfig.NetworkMode}}' $Container
if($fixtureLabel -ne 'admin-access-delegation' -or $networkMode -ne 'none'){
 throw 'Provider HTTP probe requires the isolated Administration fixture container'
}
$fixtureRoot='/tmp/admin-access-delegation'
$http='p6one-provider-postgrest-'+[Guid]::NewGuid().ToString('N')
$endpointStarted=$false
$receipt=Get-Content -LiteralPath (Join-Path $Stage 'provider-subscription-recipe.json') -Raw | ConvertFrom-Json
$payload=@{p_raw=$receipt.raw;p_signature=$receipt.signature} | ConvertTo-Json -Compress
$organizationId=([guid]$receipt.change.organizationId).ToString('D')
$subscriptionId=([guid]$receipt.change.subscriptionId).ToString('D')
$httpCode=@'
const endpoint = "http://127.0.0.1:3000/rpc/p6_receive_demo_provider_subscription";
let response;
for (let remaining = 20; remaining > 0; remaining--) {
 try { response = await fetch(endpoint, {method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(payload)}); break; }
 catch { await new Promise(resolve => setTimeout(resolve,300)); }
}
if(!response) throw Error("local PostgREST unreachable");
const value = await response.json();
if(response.status!==200||value.status!==expected||(expected==="accepted"&&value.applied!==false))
 throw Error("local PostgREST unexpected receipt status: "+response.status+" "+(value.status??value.code??"-"));
process.stdout.write("ADM02_HTTP_"+expected.toUpperCase()+"_PASS\n");
'@

function Invoke-FixtureSql([string]$Sql) {
 $Sql | docker exec -i $Container psql -X -w -q -U postgres -v ON_ERROR_STOP=1 -f -
 if($LASTEXITCODE -ne 0){throw 'Provider fixture SQL failed'}
}

function Close-FixtureReceipt {
 $close=@'
BEGIN;
DELETE FROM vault.decrypted_secrets WHERE name='p6one-demo-billing-provider-recipe-v1';
UPDATE public.platform_subscriptions
 SET status='cancelled',is_current=false,ends_at=least(ends_at,statement_timestamp()),updated_at=statement_timestamp()
 WHERE organization_id='ORGANIZATION_ID'::uuid AND id='SUBSCRIPTION_ID'::uuid AND source='stripe_future' AND is_current;
COMMIT;
'@
 Invoke-FixtureSql ($close.Replace('ORGANIZATION_ID',$organizationId).Replace('SUBSCRIPTION_ID',$subscriptionId))
}

function Request-Receipt([string]$ExpectedStatus,[string]$RequestJson) {
 $script="const payload = $RequestJson; const expected = '$ExpectedStatus';"+[char]10+$httpCode
 $script | docker run --rm --pull never --network "container:$Container" -i node:24.12.0-bookworm node --input-type=module -
 if($LASTEXITCODE -ne 0){throw 'Local HTTP provider receipt verification failed'}
}

try {
 foreach($file in @('admin-provider-subscription-attested-change.sql','admin-provider-subscription-receipt-demo.sql')){
  docker exec $Container psql -X -w -q -U postgres -v ON_ERROR_STOP=1 -f "$fixtureRoot/$file"
  if($LASTEXITCODE -ne 0){throw 'Local HTTP database preparation failed'}
 }
 $httpArgs=@('run','-d','--pull','never','--network',"container:$Container",'--name',$http,
  '--env',"PGRST_DB_URI=postgresql://postgres:$FixtureDbPassword@127.0.0.1:5432/postgres",
  '--env','PGRST_DB_ANON_ROLE=anon','--env','PGRST_DB_SCHEMAS=public','public.ecr.aws/supabase/postgrest:v14.18')
 docker @httpArgs | Out-Null
 if($LASTEXITCODE -ne 0){throw 'Local PostgREST startup failed'}
 $endpointStarted=$true
 Request-Receipt 'unavailable' $payload
 Invoke-FixtureSql @'
BEGIN;
CREATE TEMP TABLE provider_subscription_recipe_http(payload jsonb NOT NULL) ON COMMIT DROP;
\copy provider_subscription_recipe_http(payload) FROM '/tmp/admin-access-delegation/provider-subscription-recipe.json' WITH (FORMAT csv, QUOTE E'\x01', DELIMITER E'\x02')
UPDATE vault.decrypted_secrets SET decrypted_secret=(SELECT payload->'config' FROM provider_subscription_recipe_http)::text
 WHERE name='p6one-demo-billing-provider-recipe-v1';
COMMIT;
'@
 $tampered=@{p_raw=$receipt.raw+' ';p_signature=$receipt.signature} | ConvertTo-Json -Compress
 Request-Receipt 'rejected' $tampered
 Request-Receipt 'accepted' $payload
 Close-FixtureReceipt
 Request-Receipt 'unavailable' $payload
 Write-Output 'ADM02_HTTP_PROVIDER_RECEIPT_CLOSED_PASS'
} finally {
 try {
  Close-FixtureReceipt
 } finally {
  try {
   Invoke-FixtureSql @'
DROP FUNCTION IF EXISTS public.p6_receive_demo_provider_subscription(text,text);
DROP FUNCTION IF EXISTS p6one_commercial.apply_verified_subscription_change(uuid,uuid,text,text,timestamptz,uuid,text,uuid,text);
'@
  } finally {
   if($endpointStarted){docker rm -f $http | Out-Null}
  }
 }
}
