$ErrorActionPreference='Stop'
$folder=$PSScriptRoot
$test=Join-Path $PSScriptRoot 'finance-billing-bl-evidence-review-authority.test.pg.sql'
$dir=Join-Path ([IO.Path]::GetTempPath()) ('p6one-bl-review-authority-'+[guid]::NewGuid().ToString('N'))
$box=Split-Path -Leaf $dir
New-Item -ItemType Directory -Path $dir | Out-Null
$started=$false
try {
 $source=[IO.File]::ReadAllText((Join-Path $folder 'finance-billing-bl-evidence-object-grant.test.pg.sql'))
 $anchor='\ir finance-billing-bl-evidence-object-grant.sql'
 if (($source.Split([string[]]@($anchor),[StringSplitOptions]::None)).Count -ne 2){throw 'Source fixture changed'}
 $base=$source.Substring(0,$source.IndexOf($anchor))
 $base=$base.Replace('RETURNS TABLE(scope_key text,founder_authority_scope text,lifetime interval,recipient_roles text[])','RETURNS TABLE(scope_key text,module_key text,permission_key text,founder_authority_scope text,lifetime interval,recipient_roles text[])')
 $base=$base.Replace('SELECT NULL::text,NULL::text,NULL::interval,NULL::text[] WHERE false','SELECT NULL::text,NULL::text,NULL::text,NULL::text,NULL::interval,NULL::text[] WHERE false')
 [IO.File]::WriteAllText((Join-Path $dir 'base.sql'),$base)
 [IO.File]::WriteAllText((Join-Path $dir 'test.sql'),[IO.File]::ReadAllText($test).Replace([string][char]13,''))
 Copy-Item (Join-Path $folder 'finance-billing-bl-evidence-object-grant.sql') $dir
 Copy-Item (Join-Path $folder 'finance-billing-bl-evidence-review-authority*.sql') $dir
 docker run --pull never --detach --rm --name $box --network none --env POSTGRES_HOST_AUTH_METHOD=trust --mount "type=bind,source=$dir,destination=/fixture,readonly" postgres:17.6 | Out-Null
 if($LASTEXITCODE){throw 'Postgres start'}
 $started=$true
 $ok=$false
 for($i=0;$i -lt 30;$i++){docker exec $box pg_isready -U postgres -d postgres 2>$null | Out-Null; if(!$LASTEXITCODE){$ok=$true;break}; Start-Sleep -Seconds 1}
 if(!$ok){throw 'Postgres readiness'}
 docker exec $box psql -q -X -U postgres -d postgres -v ON_ERROR_STOP=1 -f /fixture/test.sql
 if($LASTEXITCODE){throw 'Qualification failed'}
} finally {
 if($started){docker stop $box | Out-Null}
 $actual=(Resolve-Path -LiteralPath $dir).Path
 if($actual.StartsWith([IO.Path]::GetFullPath([IO.Path]::GetTempPath()),[StringComparison]::OrdinalIgnoreCase) -and (Split-Path -Leaf $actual) -eq $box){ Remove-Item -LiteralPath $actual -Recurse -Force}
}