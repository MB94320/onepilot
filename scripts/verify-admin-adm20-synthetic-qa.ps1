[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-zA-Z0-9_-]+$')][string]$Build,
 [ValidateSet('administrator','director','lead','contributor','contributor-external','external')][string[]]$Scenario=@('administrator','director','lead','contributor','external')
)

$ErrorActionPreference='Stop'
$ref='rstazhtzkfftspusooqc'
$vault=Join-Path $env:LOCALAPPDATA "P6ONE/demo360-free-$ref"
$actors=Get-Content -Raw -LiteralPath (Join-Path $vault 'actors.dpapi.json') | ConvertFrom-Json
if($actors.ref -cne $ref){throw 'Le coffre ne correspond pas au projet DEMO.'}

$scenarios=@{
 administrator=@('orion-freelance','owner','actors-orion-totp.dpapi.json')
 director=@('asteria-industries','approver','actors-asteria-industries-workflow-totp.dpapi.json')
 lead=@('nexa-conseil','approver','actors-nexa-conseil-workflow-totp.dpapi.json')
 contributor=@('asteria-industries','writer','actors-asteria-industries-workflow-totp.dpapi.json')
 'contributor-external'=@('asteria-industries','writer','actors-asteria-industries-workflow-totp.dpapi.json')
 external=@('orion-freelance','reader','actors-orion-totp.dpapi.json')
}
function Unprotect-SyntheticValue([string]$Encrypted){
 if([string]::IsNullOrWhiteSpace($Encrypted)){throw 'Identifiant synthétique indisponible dans le coffre.'}
 $secure=ConvertTo-SecureString -String $Encrypted
 return [System.Net.NetworkCredential]::new('', $secure).Password
}

$failed=@()
foreach($name in $Scenario){
 $tenant,$actor,$factorFile=$scenarios[$name]
 $email="$tenant.$actor@demo360.example.test"
 $factors=Get-Content -Raw -LiteralPath (Join-Path $vault $factorFile) | ConvertFrom-Json
 if($factors.ref -cne $ref){throw 'Le coffre de facteurs ne correspond pas au projet DEMO.'}
 $payload=$null
 try{
  $payload=[ordered]@{
   ref=$ref
   email=$email
   password=Unprotect-SyntheticValue $actors.actors.$email
   totp=Unprotect-SyntheticValue $factors.actorFactors.$actor.secret
  }
  $payload | ConvertTo-Json -Compress | node (Join-Path $PSScriptRoot 'verify-admin-adm20-qa-browser.mjs') $Build $name --synthetic-vault-stdin
  if($LASTEXITCODE -ne 0){$failed+=@($name)}
 }finally{
  if($payload){$payload.Clear()}
 }
}
if($failed.Count){throw ('Recette incomplète pour '+($failed -join ', '))}
