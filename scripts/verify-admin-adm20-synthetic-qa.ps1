[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-zA-Z0-9_-]+$')][string]$Build,
 [ValidateSet('administrator','director','lead','contributor','contributor-external','external','staffing-writer')][string[]]$Scenario=@('administrator','director','lead','contributor','external'),
 [switch]$VerifyInvitationReference,
 [ValidateSet('visible','denied')][string]$Expected,
 [switch]$VerifyPlanningRepresentations,
 [guid]$PlanningProject,
 [guid]$OtherProject,
 [string]$PlanningTask,
 [ValidateSet('active','denied')][string]$PersonalRegistry,
 [guid]$PersonalRegistryGrant,
 [ValidateSet('active','denied')][string]$PublishedOrder,
 [ValidateSet('baseline','active','revoked')][string]$ThirdParty,
 [ValidateSet('active','revoked')][string]$NexaProjectObjects,
 [switch]$VerifyStaffing,
 [switch]$VerifyAdministrativeAudit,
 [switch]$VerifyNexaGovernancePreflight,
 [switch]$MeasureNexaGovernance,
 [switch]$VerifyNexaDocument,
 [ValidateSet('save','approve')][string]$NexaGovernancePositive,
 [ValidateRange(1,999999999)][int]$NexaGovernanceRevision,
 [switch]$NexaReaderSecurityHandoff,
 [switch]$NexaReaderStaffingLifecycle
)

$ErrorActionPreference='Stop'
$ref='rstazhtzkfftspusooqc'
$vault=Join-Path $env:LOCALAPPDATA "P6ONE/demo360-free-$ref"

$scenarios=@{
 administrator=@('orion-freelance','owner','actors-orion-totp.dpapi.json')
 director=@('asteria-industries','approver','actors-asteria-industries-workflow-totp.dpapi.json')
 lead=@('nexa-conseil','approver','actors-nexa-conseil-workflow-totp.dpapi.json')
 contributor=@('asteria-industries','writer','actors-asteria-industries-workflow-totp.dpapi.json')
 'contributor-external'=@('asteria-industries','writer','actors-asteria-industries-workflow-totp.dpapi.json')
 external=@('orion-freelance','reader','actors-orion-totp.dpapi.json')
 'staffing-writer'=@('nexa-conseil','writer','actors-nexa-conseil-workflow-totp.dpapi.json')
}
function Unprotect-SyntheticValue([string]$Encrypted){
 if([string]::IsNullOrWhiteSpace($Encrypted)){throw 'Identifiant synthétique indisponible dans le coffre.'}
 $secure=ConvertTo-SecureString -String $Encrypted
 return [System.Net.NetworkCredential]::new('', $secure).Password
}

if($NexaReaderSecurityHandoff -or $NexaReaderStaffingLifecycle){
 if(($NexaReaderSecurityHandoff -and $NexaReaderStaffingLifecycle) -or
    ($PSBoundParameters.Keys | Where-Object {$_ -notin @('Build','NexaReaderSecurityHandoff','NexaReaderStaffingLifecycle')}) -or
    $env:P6ONE_QA_BROWSER_ORIGIN -cne 'https://demo.p6one.com' -or $Build -cnotmatch '^[a-f0-9]{40}$'){
  throw "Utiliser uniquement le mode NEXA lecteur, le SHA complet et l'origine DEMO publique."
 }
 $email='nexa-conseil.reader@demo360.example.test'
 $actors=Get-Content -Raw -LiteralPath (Join-Path $vault 'actors.dpapi.json') | ConvertFrom-Json
 if($actors.ref -cne $ref){throw 'Le coffre ne correspond pas au projet DEMO.'}
 $password=$null
 $previousOutputEncoding=$OutputEncoding
 try {
  $OutputEncoding=[System.Text.UTF8Encoding]::new($false)
  $password=Unprotect-SyntheticValue $actors.actors.$email
  $flags=@('staffing-reader','--staffing-read-only','--staffing-phase=baseline','--nexa-reader-security-handoff')
  if($NexaReaderStaffingLifecycle){$flags+='--nexa-reader-staffing-lifecycle'}
  ConvertTo-Json -Compress -InputObject $password | node (Join-Path $PSScriptRoot 'verify-admin-adm20-qa-browser.mjs') $Build @flags
  if($LASTEXITCODE){throw 'Le parcours de recette NEXA lecteur a échoué.'}
 } finally {$password=$null;$OutputEncoding=$previousOutputEncoding}
 return
}

if($Expected -and ($Scenario.Count -ne 1 -or $Scenario[0] -eq 'administrator')){
 throw 'Une attente Projet explicite requiert un seul scénario Projet.'
}
if($PersonalRegistry){
 if($Scenario.Count -ne 1 -or $Scenario[0] -ne 'external' -or $VerifyInvitationReference -or $VerifyPlanningRepresentations -or $Expected -or
  (($PersonalRegistry -eq 'active') -ne $PSBoundParameters.ContainsKey('PersonalRegistryGrant')) -or
  ($PersonalRegistry -eq 'active' -and $PersonalRegistryGrant -eq [guid]::Empty)){
  throw 'La recette personnelle requiert le lecteur synthétique et la référence exacte seulement pendant la délégation.'
 }
}elseif($PSBoundParameters.ContainsKey('PersonalRegistryGrant')){throw 'Préciser le mode du registre personnel.'}
if($PublishedOrder -and ($Scenario.Count -ne 1 -or $Scenario[0] -ne 'external' -or
 $PersonalRegistry -or $VerifyInvitationReference -or $VerifyPlanningRepresentations -or $Expected)){
 throw 'La recette Commandes requiert le seul lecteur synthétique ORION et une phase explicite.'
}
if($ThirdParty -and ($Scenario.Count -ne 1 -or $Scenario[0] -ne 'external' -or
 ($PSBoundParameters.Keys | Where-Object {$_ -notin @('Build','Scenario','ThirdParty')}) -or
 $env:P6ONE_QA_BROWSER_ORIGIN -cne 'https://demo.p6one.com' -or $Build -cnotmatch '^[a-f0-9]{40}$')){
 throw 'La recette Tiers requiert le seul lecteur synthétique ORION, une phase, le SHA complet et DEMO public.'
}
if($NexaProjectObjects){
 if(($PSBoundParameters.Keys | Where-Object {$_ -notin @('Build','NexaProjectObjects')}) -or
    $env:P6ONE_QA_BROWSER_ORIGIN -cne 'https://demo.p6one.com' -or $Build -cnotmatch '^[a-f0-9]{40}$'){
  throw 'Utiliser le seul scénario Portefeuille et Lot NEXA sur DEMO public avec le SHA complet.'
 }
 $Scenario=@('lead')
}
$planningFlags=@()
if($MeasureNexaGovernance -or $VerifyNexaDocument){
 if(($PSBoundParameters.Keys | Where-Object {$_ -notin @('Build','MeasureNexaGovernance','VerifyNexaDocument')}) -or
    $env:P6ONE_QA_BROWSER_ORIGIN -cne 'https://demo.p6one.com' -or $Build -cnotmatch '^[a-f0-9]{40}$'){
  throw 'La mesure Projet requiert uniquement DEMO public et le SHA complet.'
 }
 $VerifyNexaGovernancePreflight=$true
 $Scenario=@('staffing-writer')
}elseif($VerifyNexaGovernancePreflight){
 if(($PSBoundParameters.Keys | Where-Object {$_ -notin @('Build','VerifyNexaGovernancePreflight')}) -or
    $env:P6ONE_QA_BROWSER_ORIGIN -cne 'https://demo.p6one.com' -or $Build -cnotmatch '^[a-f0-9]{40}$'){
  throw 'Utiliser le seul mode RETEX NEXA avec DEMO public et le SHA complet.'
 }
 $Scenario=@('staffing-writer','lead')
}
if($NexaGovernancePositive -or $PSBoundParameters.ContainsKey('NexaGovernanceRevision')){
 if(!$NexaGovernancePositive -or !$PSBoundParameters.ContainsKey('NexaGovernanceRevision') -or
    ($PSBoundParameters.Keys | Where-Object {$_ -notin @('Build','NexaGovernancePositive','NexaGovernanceRevision')}) -or
    $env:P6ONE_QA_BROWSER_ORIGIN -cne 'https://demo.p6one.com' -or $Build -cne '6ae5c1a656352c01caa0878bd1e00a65a4f24ba0'){
  throw 'La recette positive NEXA requiert uniquement la phase, la revision attendue et le SHA DEMO exact.'
 }
 $Scenario=if($NexaGovernancePositive -eq 'save'){@('staffing-writer')}else{@('lead')}
}
if($VerifyStaffing -and ($Scenario | Where-Object {$_ -notin @('staffing-writer','external')})){
 throw 'La recette Staffing utilise uniquement les acteurs synthétiques NEXA writer et ORION reader.'
}
if(($VerifyStaffing -and ($Expected -or $VerifyInvitationReference -or $VerifyPlanningRepresentations -or $PersonalRegistry -or $PublishedOrder)) -or
 (!$VerifyStaffing -and !$VerifyNexaGovernancePreflight -and !$NexaGovernancePositive -and 'staffing-writer' -in $Scenario)){throw 'Sélectionner un parcours de recette Staffing dédié.'}
if($VerifyAdministrativeAudit -and (($Scenario | Where-Object {$_ -notin @('administrator','director','lead')}) -or
 ($VerifyStaffing -or $Expected -or $VerifyInvitationReference -or $VerifyPlanningRepresentations -or $PersonalRegistry -or $PublishedOrder))){
 throw 'La recette du journal utilise uniquement ORION owner et les approbateurs synthétiques ASTERIA et NEXA.'
}
if($VerifyPlanningRepresentations){
 if(-not $Expected -or -not $PSBoundParameters.ContainsKey('PlanningProject') -or -not $PSBoundParameters.ContainsKey('OtherProject') -or
    $PlanningProject -eq [guid]::Empty -or $OtherProject -eq [guid]::Empty -or $PlanningProject -eq $OtherProject -or $VerifyInvitationReference){
  throw 'La recette Planification requiert un résultat attendu et deux projets synthétiques distincts.'
 }
 if($Expected -eq 'visible' -and [string]::IsNullOrWhiteSpace($PlanningTask)){
  throw "Indiquer le nom exact de la tâche synthétique datée présente dans le réseau."
 }
 $planningFlags=@('--planning-representations',"--planning-project=$PlanningProject","--other-project=$OtherProject")
 if($PlanningTask){$planningFlags+=@("--planning-task=$PlanningTask")}
}elseif($PSBoundParameters.ContainsKey('PlanningProject') -or $PSBoundParameters.ContainsKey('OtherProject') -or $PSBoundParameters.ContainsKey('PlanningTask')){
 throw 'Utiliser -VerifyPlanningRepresentations pour spécifier les données du parcours.'
}
$actors=Get-Content -Raw -LiteralPath (Join-Path $vault 'actors.dpapi.json') | ConvertFrom-Json
if($actors.ref -cne $ref){throw 'Le coffre ne correspond pas au projet DEMO.'}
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
   userId=$factors.actorFactors.$actor.uid
   password=Unprotect-SyntheticValue $actors.actors.$email
   totp=Unprotect-SyntheticValue $factors.actorFactors.$actor.secret
  }
  $flags=@('--synthetic-vault-stdin')
  if($VerifyAdministrativeAudit){
   $payload.historyTarget=if($name -eq 'administrator'){$factors.actorFactors.writer.uid}else{$payload.userId}
   $flags+=@('--administrative-audit-read-only')
  }
  if($NexaGovernancePositive){
   if($NexaGovernancePositive -eq 'approve'){$payload.editorId=$factors.actorFactors.writer.uid}
   $flags+=@("--nexa-governance-positive=$NexaGovernancePositive","--nexa-governance-revision=$NexaGovernanceRevision")
  }
  if($VerifyStaffing){$flags+=@('--staffing-read-only')}
  if($VerifyNexaGovernancePreflight){$flags+=@('--nexa-governance-preflight')}
  if($MeasureNexaGovernance){$flags+=@('--measure-nexa-governance')}
  if($VerifyNexaDocument){$flags+=@('--verify-nexa-document')}
  if($VerifyInvitationReference){$flags+=@('--invitation-reference')}
  if($Expected){$flags+=@("--expect-$Expected")}
  $flags+=$planningFlags
  if($NexaProjectObjects){
   $payload | ConvertTo-Json -Compress | node (Join-Path $PSScriptRoot 'verify-admin-nexa-project-objects-qa-browser.mjs') $Build $NexaProjectObjects
   if($LASTEXITCODE -ne 0){$failed+=@($name)}
   continue
  }
  if($ThirdParty){
   $payload | ConvertTo-Json -Compress | node (Join-Path $PSScriptRoot 'verify-admin-third-party-qa-browser.mjs') $Build $ThirdParty
  }elseif($PublishedOrder){
   $payload | ConvertTo-Json -Compress | node (Join-Path $PSScriptRoot 'verify-admin-published-order-qa-browser.mjs') $Build $PublishedOrder
  }elseif($PersonalRegistry){
   $registryArguments=@($Build,$PersonalRegistry)
   if($PersonalRegistry -eq 'active'){$registryArguments+=$PersonalRegistryGrant.ToString()}
   $payload | ConvertTo-Json -Compress | node (Join-Path $PSScriptRoot 'verify-admin-adm16-qa-browser.mjs') @registryArguments
  }else{
   $payload | ConvertTo-Json -Compress | node (Join-Path $PSScriptRoot 'verify-admin-adm20-qa-browser.mjs') $Build $name @flags
  }
  if($LASTEXITCODE -ne 0){$failed+=@($name)}
 }finally{
  if($payload){$payload.Clear()}
 }
}
if($failed.Count){throw ('Recette incomplète pour '+($failed -join ', '))}
