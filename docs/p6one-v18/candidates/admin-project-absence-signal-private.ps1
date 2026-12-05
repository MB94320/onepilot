param([switch]$Consumer)
Push-Location (Split-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) -Parent)
try {
$ErrorActionPreference='Stop'
$stage=Join-Path ([IO.Path]::GetTempPath()) ('p6-absences-'+[guid]::NewGuid().ToString('N'))
$env:P6ONE_ABSENCE_FIXTURE_STAGE=$stage
$env:P6ONE_ABSENCE_FIXTURE_CONSUMER=if($Consumer){'1'}else{'0'}
$container='p6-absences-'+[guid]::NewGuid().ToString('N')
$started=$false
try {
[void][IO.Directory]::CreateDirectory($stage)
@'

const fs=require('node:fs');
const out=process.env.P6ONE_ABSENCE_FIXTURE_STAGE;
const root='docs/p6one-v18/candidates/';
const read=f=>fs.readFileSync(root+f,'utf8').replace(/\r\n/g,'\n');
const upstream=read('admin-access-delegation-project-staffing.sql');
const anchor='CREATE OR REPLACE FUNCTION p6one_project_capacity_private.staffing_capacity';
let def=upstream.slice(upstream.indexOf(anchor),upstream.indexOf('END $function$;',upstream.indexOf(anchor))+'END $function$;'.length);
const v2=read('admin-access-delegation-external-staffing-v2.sql');
let edits=0;
for(const m of v2.matchAll(/\(\d+,'p6one_project_capacity_private\.staffing_capacity\(uuid,uuid,date,date\)',\$before\$([\s\S]*?)\$before\$,\$after\$([\s\S]*?)\$after\$\)/g)){
 if(def.split(m[1]).length!==2)throw Error('staffing fixture exact v2 replacement');
 def=def.replace(m[1],m[2]);
 edits++;
}
if(edits!==3)throw Error('staffing fixture exact v2 edit count');
for(const f of fs.readdirSync(root).filter(n=>n.startsWith('admin-project-absence-signal-private')))fs.writeFileSync(out+'/'+f,read(f));
fs.writeFileSync(out+'/staffing-capacity-definition.fixture.sql',def+'\n');
if(process.env.P6ONE_ABSENCE_FIXTURE_CONSUMER==='1'){
  const test='admin-project-absence-signal-private.test.pg.sql';
  const source=read(test);
  const match=" 'a positive booking on one day and a zero-hour booking on the absent day cannot create a third impacted contributor');\nROLLBACK;";
  if(source.split(match).length!==2)throw Error('missing exact positive private signal fixture');
  for(const name of fs.readdirSync(root).filter(n=>n.startsWith('admin-project-absence-signal-consumer')||n.startsWith('admin-project-absence-signal-publication')))fs.writeFileSync(out+'/'+name,read(name));
  fs.writeFileSync(out+'/'+test,source.replace(match,match+'\n\\ir admin-project-absence-signal-consumer.test.pg.sql'));
}

'@ | node -
if($LASTEXITCODE -ne 0){throw 'Fixture staging failed'}
docker run -d --pull never --network none --name $container --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17.6 | Out-Null
if($LASTEXITCODE -ne 0){throw 'Container startup failed'}
$started=$true
for($i=0;$i -lt 30;$i++){docker exec $container pg_isready -U postgres *> $null; if($LASTEXITCODE -eq 0){break}; Start-Sleep -Seconds 1}
docker cp "$stage/." "${container}:/tmp/"
if($LASTEXITCODE -ne 0){throw 'Copy failed'}
docker exec $container psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f /tmp/admin-project-absence-signal-private.test.pg.sql
if($LASTEXITCODE -ne 0){throw 'SQL failed'}
} finally { if($started){docker rm -f $container | Out-Null}; if(Test-Path -LiteralPath $stage){Get-ChildItem -LiteralPath $stage -File | Remove-Item; [IO.Directory]::Delete($stage)} }
} finally { Pop-Location }
