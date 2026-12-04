[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-zA-Z0-9_-]+$')][string]$Build,
 [switch]$ManualLink,
 [switch]$Execute,
 [ValidateSet('before','active','revoked')][string]$PartialPhase,
 [ValidateSet('before','execute','revoke')][string]$CompanyDatedPhase,
 [ValidateSet('before','execute','revoke')][string]$PartialDatedPhase,
 [ValidateSet('before','execute','revoke')][string]$CompanyHandoverPhase,
 [guid]$ConfirmCompanyId,
 [guid]$InvitationId
)
$ErrorActionPreference='Stop'
$hasInvitation=$PSBoundParameters.ContainsKey('InvitationId')
$requiresInvitation=($PartialPhase -in @('active','revoked') -or $CompanyDatedPhase -eq 'revoke' -or $PartialDatedPhase -eq 'revoke' -or $CompanyHandoverPhase -eq 'revoke')
$selectedModes=@(@($ManualLink.IsPresent,$Execute.IsPresent,$PartialPhase,$CompanyDatedPhase,$PartialDatedPhase,$CompanyHandoverPhase) | Where-Object { $_ })
if($selectedModes.Count -gt 1 -or
   ($hasInvitation -and ($InvitationId -eq [guid]::Empty -or -not $requiresInvitation)) -or
   (-not $hasInvitation -and $requiresInvitation)){
 throw 'Préciser une phase de recette partielle et sa référence exacte après activation ou révocation.'
}
$handoverCompany='7c6d9571-76da-45e1-a5e4-0ec651404afd'
$requiresCompany=($CompanyHandoverPhase -in @('execute','revoke'))
if($requiresCompany -ne $PSBoundParameters.ContainsKey('ConfirmCompanyId') -or ($requiresCompany -and $ConfirmCompanyId.ToString() -cne $handoverCompany)){
 throw 'Le rattachement et la révocation de recette propriétaire exigent la confirmation de la société synthétique exacte.'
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
 $payload=[ordered]@{ref=$ref}
 if($ManualLink){
  $payload.recipient=Read-FixtureActor 'asteria-industries' 'writer' 'actors-asteria-industries-workflow-totp.dpapi.json'
  $payload | ConvertTo-Json -Compress -Depth 4 | node (Join-Path $PSScriptRoot 'verify-admin-adm04-manual-link-qa-browser.mjs') $Build
  if($LASTEXITCODE -ne 0){throw 'La recette du lien de rattachement est incomplète.'}
  return
 }
 $payload.owner=Read-FixtureActor 'orion-freelance' 'owner' 'actors-orion-totp.dpapi.json'
 $flags=@()
 if($Execute){
  $payload.recipient=Read-FixtureActor 'nexa-conseil' 'writer' 'actors-nexa-conseil-workflow-totp.dpapi.json'
  $flags+=@('--execute')
 }elseif($PartialPhase){
  $payload.recipient=Read-FixtureActor 'asteria-industries' 'writer' 'actors-asteria-industries-workflow-totp.dpapi.json'
  $flags+=@("--verify-partial-$PartialPhase")
  if($hasInvitation){$flags+=@($InvitationId.ToString())}
 }elseif($PartialDatedPhase){
  $payload.recipient=Read-FixtureActor 'asteria-industries' 'writer' 'actors-asteria-industries-workflow-totp.dpapi.json'
  $orion='d3600000-0000-4000-8003-000000000000'
  switch($PartialDatedPhase){
   'before' {$flags+=@('--verify-orion-partial-dated-preflight')}
   'execute' {$flags+=@('--execute-orion-partial-dated',$orion)}
   'revoke' {$flags+=@('--revoke-orion-partial-dated',$orion,$InvitationId.ToString())}
  }
 }elseif($CompanyHandoverPhase){
  $payload.recipient=Read-FixtureActor 'nexa-conseil' 'approver' 'actors-nexa-conseil-workflow-totp.dpapi.json'
  switch($CompanyHandoverPhase){
   'before' {$flags+=@('--verify-company-handover-preflight')}
   'execute' {$flags+=@('--execute-company-handover',$handoverCompany)}
   'revoke' {$flags+=@('--revoke-company-handover',$handoverCompany,$InvitationId.ToString())}
  }
 }elseif($CompanyDatedPhase){
  $payload.recipient=Read-FixtureActor 'orion-freelance' 'reader' 'actors-orion-totp.dpapi.json'
  $company='7c6d9571-76da-45e1-a5e4-0ec651404afd'
  switch($CompanyDatedPhase){
   'before' {$flags+=@('--verify-company-dated-preflight')}
   'execute' {$flags+=@('--execute-company-dated',$company)}
   'revoke' {$flags+=@('--revoke-company-dated',$company,$InvitationId.ToString())}
  }
 }
 $payload | ConvertTo-Json -Compress -Depth 4 | node (Join-Path $PSScriptRoot 'verify-admin-adm04-qa-browser.mjs') $Build @flags
 if($LASTEXITCODE -ne 0){throw 'La recette ciblée ADM-04 est incomplète.'}
}finally{
 if($payload){
  if($payload.owner){$payload.owner.Clear()}
  if($payload.recipient){$payload.recipient.Clear()}
  $payload.Clear()
 }
}
