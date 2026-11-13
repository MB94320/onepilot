[CmdletBinding()]
param(
  [string]$ProjectRef = 'eqoddpmvxxfykumnvill',
  [string]$RepositoryRoot = 'C:\projets\onepilot',
  [string]$CredentialPath
)

$ErrorActionPreference = 'Stop'
$supabase = Join-Path $RepositoryRoot 'node_modules\.bin\supabase.cmd'
if (-not $CredentialPath) {
  $CredentialPath = Get-ChildItem -LiteralPath 'C:\ONEPILOT_PRIVATE\P6ONE_V18_LOT1' -Filter 'synthetic-user-credentials.json' -Recurse |
    Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $CredentialPath -or -not (Test-Path -LiteralPath $CredentialPath)) { throw 'LOT1_CREDENTIAL_FILE_NOT_FOUND' }
$credentials = @(Get-Content -LiteralPath $CredentialPath -Raw | ConvertFrom-Json)

$keyResponse = & $supabase projects api-keys --project-ref $ProjectRef --output-format json | ConvertFrom-Json
$anonKey = @($keyResponse.keys) | Where-Object { $_.name -eq 'anon' -and $_.type -eq 'legacy' } | Select-Object -First 1
if (-not $anonKey.api_key) { throw 'SUPABASE_ANON_KEY_UNAVAILABLE' }
$baseUrl = "https://$ProjectRef.supabase.co"

function Assert-P6([bool]$Condition,[string]$Code) {
  if (-not $Condition) { throw $Code }
}
function Get-P6Count([object]$Value) {
  if ($null -eq $Value) { return 0 }
  if ($Value -is [System.Array]) { return $Value.Length }
  return 1
}
function Get-P6First([object]$Value) {
  if ($Value -is [System.Array]) { return $Value[0] }
  return $Value
}

function Get-Credential([string]$Tenant,[string]$Role) {
  $row = $credentials | Where-Object { $_.tenant -eq $Tenant -and $_.role -eq $Role } | Select-Object -First 1
  if (-not $row) { throw "CREDENTIAL_NOT_FOUND:$Tenant`:$Role" }
  $row
}

function New-Session([string]$Tenant,[string]$Role) {
  $row = Get-Credential $Tenant $Role
  try {
    $auth = Invoke-RestMethod -Method Post -Uri "$baseUrl/auth/v1/token?grant_type=password" -Headers @{ apikey=$anonKey.api_key } -ContentType 'application/json' -Body (@{ email=$row.email; password=$row.password } | ConvertTo-Json -Compress)
  } catch { throw "AUTH_FAILED:$Tenant`:$Role" }
  Assert-P6 ([bool]$auth.access_token) "AUTH_TOKEN_MISSING:$Tenant`:$Role"
  [pscustomobject]@{ tenant=$Tenant; tenant_id=$row.tenant_id; role=$Role; user_id=$row.user_id; token=$auth.access_token }
}

function Invoke-SessionJson {
  param([object]$Session,[string]$Method,[string]$Path,[object]$Body=$null,[hashtable]$ExtraHeaders=@{})
  $headers = @{ apikey=$anonKey.api_key; Authorization="Bearer $($Session.token)"; 'Content-Type'='application/json' }
  foreach ($key in $ExtraHeaders.Keys) { $headers[$key]=$ExtraHeaders[$key] }
  $params = @{ Method=$Method; Uri="$baseUrl$Path"; Headers=$headers; ErrorAction='Stop' }
  if ($null -ne $Body) { $params.Body=($Body | ConvertTo-Json -Depth 10 -Compress) }
  Invoke-RestMethod @params
}

function Assert-Count([object]$Session,[string]$Path,[int]$Expected,[string]$Code) {
  $rows = Invoke-SessionJson -Session $Session -Method Get -Path $Path
  $count = Get-P6Count $rows
  Assert-P6 ($count -eq $Expected) "$Code expected=$Expected actual=$count"
}
function Assert-MinCount([object]$Session,[string]$Path,[int]$Minimum,[string]$Code) {
  $rows = Invoke-SessionJson -Session $Session -Method Get -Path $Path
  $count = Get-P6Count $rows
  Assert-P6 ($count -ge $Minimum) "$Code minimum=$Minimum actual=$count"
}

$ids = @{
  A='a5700000-0000-4000-8000-000000000001'; B='a5700000-0000-4000-8000-000000000002'; C='a5700000-0000-4000-8000-000000000003'
  AP='c2900000-0000-4000-8000-000000000001'; BP='c2900000-0000-4000-8000-000000000002'; CP='c2900000-0000-4000-8000-000000000003'
  BT='d3a00000-0000-4000-8000-000000000003'
}
$sessions = @{
  AAdmin = New-Session 'ASTERIA' 'admin'
  BAdmin = New-Session 'NEXA' 'admin'
  COwner = New-Session 'ORION' 'owner'
  AMember = New-Session 'ASTERIA' 'member'
  BMember = New-Session 'NEXA' 'member'
}

foreach ($name in @('AAdmin','BAdmin','COwner')) {
  $s=$sessions[$name]
  $existingProof=Invoke-SessionJson -Session $s -Method Get -Path "/rest/v1/canonical_audit_events?select=id&organization_id=eq.$($s.tenant_id)&action_key=eq.P6ONE_V18_LOT1_ACCESS_PROOF&limit=1"
  if ((Get-P6Count $existingProof) -eq 0) {
    Invoke-SessionJson -Session $s -Method Post -Path '/rest/v1/canonical_audit_events' -Body @{
      actor_user_id=$s.user_id; organization_id=$s.tenant_id; action_key='P6ONE_V18_LOT1_ACCESS_PROOF'
      target_type='organization'; target_id=$s.tenant_id; result='success'; metadata=@{ role=$s.role; proof='remote_session' }
    } -ExtraHeaders @{ Prefer='return=minimal' } | Out-Null
  }
}

$domainCases = @(
  @{ name='AAdmin'; org=$ids.A; memberships=5; plan='business-360'; limit=50; used=5 },
  @{ name='BAdmin'; org=$ids.B; memberships=4; plan='pro'; limit=10; used=4 },
  @{ name='COwner'; org=$ids.C; memberships=1; plan='solo'; limit=1; used=1 }
)
foreach ($case in $domainCases) {
  $s=$sessions[$case.name]; $org=$case.org
  Assert-Count $s "/rest/v1/organizations?select=id&id=eq.$org" 1 "$($case.name)_ORGANIZATION"
  Assert-Count $s "/rest/v1/organization_members?select=user_id&organization_id=eq.$org" $case.memberships "$($case.name)_MEMBERSHIPS"
  Assert-Count $s "/rest/v1/hr_employees?select=id&organization_id=eq.$org" 1 "$($case.name)_RESOURCES"
  Assert-Count $s "/rest/v1/project_projects?select=id&organization_id=eq.$org" 1 "$($case.name)_PROJECTS"
  Assert-Count $s "/rest/v1/external_organizations?select=id&organization_id=eq.$org" 2 "$($case.name)_COMMERCE"
  Assert-Count $s "/rest/v1/project_risks?select=id&organization_id=eq.$org" 1 "$($case.name)_QUALITY"
  Assert-Count $s "/rest/v1/project_financial_periods?select=id&organization_id=eq.$org" 1 "$($case.name)_FINANCE"
  Assert-Count $s "/rest/v1/platform_document_catalog?select=id&organization_id=eq.$org" 1 "$($case.name)_DOCUMENTS"
  Assert-Count $s "/rest/v1/platform_subscriptions?select=id&organization_id=eq.$org" 1 "$($case.name)_SUBSCRIPTION"
  $seats=Invoke-SessionJson -Session $s -Method Get -Path "/rest/v1/canonical_tenant_seats?select=organization_id,plan_code,seats_limit,seats_used,seats_reserved,seats_available&organization_id=eq.$org"
  $seat=Get-P6First $seats
  Assert-P6 ((Get-P6Count $seats) -eq 1 -and $seat.plan_code -eq $case.plan -and
    [int]$seat.seats_limit -eq $case.limit -and [int]$seat.seats_used -eq $case.used -and
    [int]$seat.seats_reserved -eq 0 -and [int]$seat.seats_available -eq ($case.limit-$case.used)) "$($case.name)_SEATS"
  Assert-MinCount $s "/rest/v1/canonical_audit_events?select=id&organization_id=eq.$org&action_key=eq.P6ONE_V18_LOT1_ACCESS_PROOF" 1 "$($case.name)_AUDIT"
  Assert-Count $s "/rest/v1/profiles?select=id&id=eq.$($s.user_id)" 1 "$($case.name)_OWN_PROFILE"
}

$directions = @(
  @{ label='A_TO_B'; source='AAdmin'; target=$ids.B; project=$ids.BP }, @{ label='A_TO_C'; source='AAdmin'; target=$ids.C; project=$ids.CP },
  @{ label='B_TO_A'; source='BAdmin'; target=$ids.A; project=$ids.AP }, @{ label='B_TO_C'; source='BAdmin'; target=$ids.C; project=$ids.CP },
  @{ label='C_TO_A'; source='COwner'; target=$ids.A; project=$ids.AP }, @{ label='C_TO_B'; source='COwner'; target=$ids.B; project=$ids.BP }
)
foreach ($d in $directions) {
  $s=$sessions[$d.source]
  Assert-Count $s "/rest/v1/project_projects?select=id&id=eq.$($d.project)" 0 "$($d.label)_KNOWN_UUID"
  Assert-Count $s "/rest/v1/organizations?select=id&id=eq.$($d.target)" 0 "$($d.label)_DIRECT_ROUTE"
  Assert-Count $s "/rest/v1/canonical_audit_events?select=id&organization_id=eq.$($d.target)" 0 "$($d.label)_AUDIT"
  $decision=Invoke-SessionJson -Session $s -Method Post -Path '/rest/v1/rpc/p6one_authorization_decision' -Body @{
    p_organization_id=$d.target; p_module_key='projects'; p_permission_key='READ'; p_scope_key='tenant'; p_scope_id=$null
  }
  Assert-P6 (-not [bool]$decision.allowed -and $decision.code -eq 'TENANT_DENIED') "$($d.label)_RPC"
}

foreach ($memberName in @('AMember','BMember')) {
  $s=$sessions[$memberName]
  $projectId = if ($memberName -eq 'AMember') { $ids.AP } else { $ids.BP }
  $otherProject = if ($memberName -eq 'AMember') { $ids.BP } else { $ids.AP }
  Assert-Count $s "/rest/v1/project_projects?select=id&id=eq.$projectId" 1 "$memberName`_OWN_PROJECT"
  Assert-Count $s "/rest/v1/project_projects?select=id&id=eq.$otherProject" 0 "$memberName`_CROSS_PROJECT"
  $scopeDecision=Invoke-SessionJson -Session $s -Method Post -Path '/rest/v1/rpc/p6one_authorization_decision' -Body @{
    p_organization_id=$s.tenant_id; p_module_key='projects'; p_permission_key='READ'; p_scope_key='project'; p_scope_id=$projectId
  }
  Assert-P6 ([bool]$scopeDecision.allowed) "$memberName`_SCOPE_GRANT"
  $adminDecision=Invoke-SessionJson -Session $s -Method Post -Path '/rest/v1/rpc/p6one_authorization_decision' -Body @{
    p_organization_id=$s.tenant_id; p_module_key='admin'; p_permission_key='ADMIN'; p_scope_key='tenant'; p_scope_id=$null
  }
  Assert-P6 (-not [bool]$adminDecision.allowed -and $adminDecision.code -eq 'ROLE_DENIED') "$memberName`_ADMIN_BOUNDARY"
}

foreach ($adminName in @('AAdmin','BAdmin','COwner')) {
  $s=$sessions[$adminName]
  $decision=Invoke-SessionJson -Session $s -Method Post -Path '/rest/v1/rpc/p6one_authorization_decision' -Body @{
    p_organization_id=$s.tenant_id; p_module_key='admin'; p_permission_key='ADMIN'; p_scope_key='tenant'; p_scope_id=$null
  }
  Assert-P6 ([bool]$decision.allowed) "$adminName`_ADMIN_ALLOW"
}

$writeDenied=$false
try {
  Invoke-SessionJson -Session $sessions.AAdmin -Method Post -Path '/rest/v1/external_organizations' -Body @{
    organization_id=$ids.B; legal_name='Forbidden A to B'; roles=@('client')
  } -ExtraHeaders @{ Prefer='return=representation' } | Out-Null
} catch {
  $status=[int]$_.Exception.Response.StatusCode
  if ($status -in @(401,403)) { $writeDenied=$true } else { throw }
}
Assert-P6 $writeDenied 'A_TO_B_INSERT_NOT_DENIED'
$patched=Invoke-SessionJson -Session $sessions.AAdmin -Method Patch -Path "/rest/v1/external_organizations?id=eq.$($ids.BT)" -Body @{ trade_name='Forbidden' } -ExtraHeaders @{ Prefer='return=representation' }
Assert-P6 ((Get-P6Count $patched) -eq 0) 'A_TO_B_UPDATE_NOT_DENIED'
$deleted=Invoke-SessionJson -Session $sessions.AAdmin -Method Delete -Path "/rest/v1/external_organizations?id=eq.$($ids.BT)" -ExtraHeaders @{ Prefer='return=representation' }
Assert-P6 ((Get-P6Count $deleted) -eq 0) 'A_TO_B_DELETE_NOT_DENIED'
$bThirdParty=Invoke-SessionJson -Session $sessions.BAdmin -Method Get -Path "/rest/v1/external_organizations?select=id,trade_name&id=eq.$($ids.BT)"
$bThirdPartyFirst=Get-P6First $bThirdParty
Assert-P6 ((Get-P6Count $bThirdParty) -eq 1 -and $bThirdPartyFirst.trade_name -eq 'Maison Alba') 'B_ROW_CHANGED_BY_A'

[pscustomobject]@{
  status='P6ONE_V18_LOT1_REMOTE_ACCESS_PASS'; authenticated_sessions=5; tenants=3; domains=12
  cross_tenant_directions=6; rpc_denials=6; known_uuid_denials=6; direct_route_denials=6
  member_scope_grants=2; tenant_admin_boundaries=2; write_denials=3
} | ConvertTo-Json -Compress
