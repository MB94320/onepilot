[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][string]$ManifestPath,
 [ValidateSet('DryRun','Preflight','Run')][string]$Mode='DryRun',
 [string]$ExpiresAt
)

$ErrorActionPreference='Stop'
$runner=Join-Path $PSScriptRoot 'verify-nexa-absence-rpc-cohort.mjs'
$manifest=(Resolve-Path -LiteralPath $ManifestPath).Path
& node $runner --dry-run $manifest
if($LASTEXITCODE -ne 0){throw 'Le lot de recette Absences exact est indisponible.'}
if($Mode -eq 'DryRun'){return}
if(($Mode -eq 'Run') -ne [bool]$ExpiresAt){throw 'Le mode Run exige la date limite renvoyée par le SQL.'}
if($env:P6ONE_DEMO_PUBLISHABLE_KEY -cnotmatch '^sb_publishable_[A-Za-z0-9_-]+$'){throw 'La clé publiable DEMO officielle est requise.'}
Remove-Item Env:DEBUG -ErrorAction SilentlyContinue
Remove-Item Env:PWDEBUG -ErrorAction SilentlyContinue
$ref='rstazhtzkfftspusooqc'
$vault=Join-Path $env:LOCALAPPDATA "P6ONE/demo360-free-$ref"
$actors=Get-Content -Raw -LiteralPath (Join-Path $vault 'actors.dpapi.json') | ConvertFrom-Json
$factors=Get-Content -Raw -LiteralPath (Join-Path $vault 'actors-nexa-conseil-workflow-totp.dpapi.json') | ConvertFrom-Json
if($actors.ref -cne $ref -or $factors.ref -cne $ref){throw 'Le coffre de recette doit correspondre à DEMO.'}

function Unprotect-SyntheticValue([string]$Encrypted){
 if([string]::IsNullOrWhiteSpace($Encrypted)){throw 'Identifiant synthétique indisponible.'}
 $secure=ConvertTo-SecureString -String $Encrypted
 return [System.Net.NetworkCredential]::new('', $secure).Password
}
$options=@(('--'+$Mode.ToLowerInvariant()),$manifest)
if($Mode -eq 'Run'){$options+=@($ExpiresAt)}
$payload=[ordered]@{projectRef=$ref;publishableKey=$env:P6ONE_DEMO_PUBLISHABLE_KEY}
try{
 foreach($actor in @('writer','approver')){
  $email="nexa-conseil.$actor@demo360.example.test"
  $payload[$actor]=[ordered]@{
   userId=$factors.actorFactors.$actor.uid
   password=Unprotect-SyntheticValue $actors.actors.$email
   totp=Unprotect-SyntheticValue $factors.actorFactors.$actor.secret
  }
 }
 $payload | ConvertTo-Json -Compress | node $runner @options
 if($LASTEXITCODE -ne 0){throw 'La recette DEMO a été interrompue. Vérifier les reçus avant toute relance.'}
}finally{
 foreach($actor in @('writer','approver')){if($payload[$actor]){$payload[$actor].Clear()}}
 $payload.Clear()
 if($Mode -eq 'Run'){Write-Host 'Retirer les politiques de recette avec nexa-absence-cohort-close.sql, même si le scénario a échoué.'}
}
