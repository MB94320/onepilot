[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-zA-Z0-9_-]+$')][string]$Build,
 [switch]$Execute,
 [ValidateSet('before','active','revoked')][string]$PartialPhase,
 [guid]$InvitationId
)
$ErrorActionPreference='Stop'
$hasInvitation=$PSBoundParameters.ContainsKey('InvitationId')
if(($Execute -and $PartialPhase) -or
   ($hasInvitation -and ($InvitationId -eq [guid]::Empty -or $PartialPhase -notin @('active','revoked'))) -or
   (-not $hasInvitation -and $PartialPhase -in @('active','revoked'))){
 throw 'Préciser une phase de recette partielle et sa référence exacte après activation ou révocation.'
}
$ref='rstazhtzkfftspusooqc'
$vault=Join-Path $env:LOCALAPPDATA "P6ONE/demo360-free-$ref"
$actors=Get-Content -Raw -LiteralPath (Join-Path $vault 'actors.dpapi.json') | ConvertFrom-Json
if($actors.ref -cne $ref){throw 'Le coffre ne correspond pas au projet DEMO.'}

function Unprotect-SyntheticValue([string]$Encrypted){
 if([string]::IsNullOrWhiteSpace($Encrypted)){throw 'Identifiant synthétique indisponible dans le coffre.'}
 return [System.Net.NetworkCredential]::new('',(ConvertTo-SecureString -String $Encrypted)).Password
}
function Read-FixtureActor([string]$Tenant,[string]$Role,[string]$FactorFile){
 $name="$Tenant.$Role@demo360.example.test"
 $factors=Get-Content -Raw -LiteralPath (Join-Path $vault $FactorFile) | ConvertFrom-Json
 if($factors.ref -cne $ref){throw 'Le coffre de facteurs ne correspond pas au projet DEMO.'}
 return [ordered]@{
  email=$name
  userId=$factors.actorFactors.$Role.uid
  password=Unprotect-SyntheticValue $actors.actors.$name
  totp=Unprotect-SyntheticValue $factors.actorFactors.$Role.secret
 }
}

$payload=$null
try{
 $payload=[ordered]@{
  ref=$ref
  owner=Read-FixtureActor 'orion-freelance' 'owner' 'actors-orion-totp.dpapi.json'
 }
 $flags=@()
 if($Execute){
  $payload.recipient=Read-FixtureActor 'nexa-conseil' 'writer' 'actors-nexa-conseil-workflow-totp.dpapi.json'
  $flags+=@('--execute')
 }elseif($PartialPhase){
  $payload.recipient=Read-FixtureActor 'asteria-industries' 'writer' 'actors-asteria-industries-workflow-totp.dpapi.json'
  $flags+=@("--verify-partial-$PartialPhase")
  if($hasInvitation){$flags+=@($InvitationId.ToString())}
 }
 $payload | ConvertTo-Json -Compress -Depth 4 | node (Join-Path $PSScriptRoot 'verify-admin-adm04-qa-browser.mjs') $Build @flags
 if($LASTEXITCODE -ne 0){throw 'La recette ciblée ADM-04 est incomplète.'}
}finally{
 if($payload){
  $payload.owner.Clear()
  if($payload.recipient){$payload.recipient.Clear()}
  $payload.Clear()
 }
}
