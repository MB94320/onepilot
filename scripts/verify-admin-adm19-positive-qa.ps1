[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-f0-9]{40}$')][string]$Build,
 [Parameter(Mandatory=$true)][ValidateSet('admin','dg','daf')][string]$Profile,
 [Parameter(Mandatory=$true)][guid]$Tenant,
 [Parameter(Mandatory=$true)][guid]$ForeignTenant
)

$ErrorActionPreference='Stop'
$ref='rstazhtzkfftspusooqc'
if($env:P6ONE_QA_BROWSER_ORIGIN -cne 'https://demo.p6one.com' -or
   $Build -cnotmatch '^[a-f0-9]{40}$' -or $Tenant -eq $ForeignTenant){
 throw 'La recette automatisée exige DEMO, son SHA exact et deux tenants différents.'
}
$tenantIds=@(
 'd3600000-0000-4000-8001-000000000000','d3600000-0000-4000-8002-000000000000',
 'd3600000-0000-4000-8003-000000000000','7c6d9571-76da-45e1-a5e4-0ec651404afd',
 '00e10f10-2241-4876-98e9-13e0256151e9'
)
if($Tenant.ToString() -notin $tenantIds -or $ForeignTenant.ToString() -notin $tenantIds){
 throw 'La recette utilise uniquement les tenants synthétiques DEMO référencés.'
}

$slug,$actor,$factorFile=switch($Profile){
 'admin' { 'orion-freelance','reader','actors-orion-totp.dpapi.json' }
 'dg' {
  switch ($Tenant.ToString()) {
   'd3600000-0000-4000-8003-000000000000' { 'orion-freelance','approver','actors-orion-totp.dpapi.json' }
   'd3600000-0000-4000-8002-000000000000' { 'nexa-conseil','approver','actors-nexa-conseil-workflow-totp.dpapi.json' }
   default { throw 'La recette DG exige le bénéficiaire de recette ORION ou NEXA de ce tenant.' }
  }
 }
 'daf' { 'asteria-industries','approver','actors-asteria-industries-workflow-totp.dpapi.json' }
}
$email="$slug.$actor@demo360.example.test"
$vault=Join-Path $env:LOCALAPPDATA "P6ONE/demo360-free-$ref"
$actors=Get-Content -Raw -LiteralPath (Join-Path $vault 'actors.dpapi.json') | ConvertFrom-Json
$factors=Get-Content -Raw -LiteralPath (Join-Path $vault $factorFile) | ConvertFrom-Json
if($actors.ref -cne $ref -or $factors.ref -cne $ref){throw 'Le coffre ne correspond pas au projet DEMO.'}

function Unprotect-Adm19SyntheticValue([string]$Encrypted){
 if([string]::IsNullOrWhiteSpace($Encrypted)){throw 'Acteur de recette indisponible dans le coffre.'}
 $secure=ConvertTo-SecureString -String $Encrypted
 return [System.Net.NetworkCredential]::new('', $secure).Password
}

$payload=$null
$previousOutputEncoding=$OutputEncoding
try {
 $OutputEncoding=[System.Text.UTF8Encoding]::new($false)
 $payload=[ordered]@{
  ref=$ref
  email=$email
  password=Unprotect-Adm19SyntheticValue $actors.actors.$email
  totp=Unprotect-Adm19SyntheticValue $factors.actorFactors.$actor.secret
 }
 $payload | ConvertTo-Json -Compress | node (Join-Path $PSScriptRoot 'verify-admin-adm19-positive-qa-browser.mjs') $Build $Profile $Tenant.ToString() $ForeignTenant.ToString() $email --synthetic-vault-stdin
 if($LASTEXITCODE){throw 'La recette ADM‑19 est incomplète pour le profil demandé.'}
}finally{
 if($payload){$payload.Clear()}
 $OutputEncoding=$previousOutputEncoding
}
