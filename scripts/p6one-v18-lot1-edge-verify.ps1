[CmdletBinding()]
param(
  [string]$ProjectRef = 'eqoddpmvxxfykumnvill',
  [string]$RepositoryRoot = 'C:\projets\onepilot',
  [string]$CredentialPath
)

$ErrorActionPreference='Stop'
$supabase=Join-Path $RepositoryRoot 'node_modules\.bin\supabase.cmd'
if (-not $CredentialPath) {
  $CredentialPath=Get-ChildItem -LiteralPath 'C:\ONEPILOT_PRIVATE\P6ONE_V18_LOT1' -Filter 'synthetic-user-credentials.json' -Recurse |
    Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $CredentialPath) { throw 'LOT1_CREDENTIAL_FILE_NOT_FOUND' }
$credentials=@(Get-Content -LiteralPath $CredentialPath -Raw | ConvertFrom-Json)
$keyResponse=& $supabase projects api-keys --project-ref $ProjectRef --output-format json | ConvertFrom-Json
$anonKey=@($keyResponse.keys) | Where-Object { $_.name -eq 'anon' -and $_.type -eq 'legacy' } | Select-Object -First 1
if (-not $anonKey.api_key) { throw 'SUPABASE_ANON_KEY_UNAVAILABLE' }
$baseUrl="https://$ProjectRef.supabase.co"
$functionUrl="$baseUrl/functions/v1/v18-tenant-access"

function Assert-P6([bool]$Condition,[string]$Code) { if(-not $Condition){throw $Code} }
function New-Session([string]$Tenant,[string]$Role) {
  $row=$credentials | Where-Object { $_.tenant -eq $Tenant -and $_.role -eq $Role } | Select-Object -First 1
  if(-not $row){throw "CREDENTIAL_NOT_FOUND:$Tenant`:$Role"}
  $auth=Invoke-RestMethod -Method Post -Uri "$baseUrl/auth/v1/token?grant_type=password" -Headers @{apikey=$anonKey.api_key} -ContentType 'application/json' -Body (@{email=$row.email;password=$row.password}|ConvertTo-Json -Compress)
  Assert-P6 ([bool]$auth.access_token) "AUTH_TOKEN_MISSING:$Tenant`:$Role"
  [pscustomobject]@{tenant=$Tenant;tenant_id=$row.tenant_id;role=$Role;token=$auth.access_token}
}
function Invoke-EdgeAllow([object]$Session,[string]$TenantId,[string]$Scope='tenant',[object]$ScopeId=$null) {
  Invoke-RestMethod -Method Post -Uri $functionUrl -Headers @{apikey=$anonKey.api_key;Authorization="Bearer $($Session.token)"} -ContentType 'application/json' -Body (@{
    tenantId=$TenantId;module='projects';permission='READ';scope=$Scope;scopeId=$ScopeId
  }|ConvertTo-Json -Compress)
}
function Assert-EdgeDeny([object]$Session,[string]$TenantId,[string]$Code) {
  try {
    $unexpected=Invoke-EdgeAllow $Session $TenantId
    throw "$Code`:UNEXPECTED_ALLOW:$($unexpected.code)"
  } catch {
    $status=[int]$_.Exception.Response.StatusCode
    if($status -ne 403){throw}
    $payload=$_.ErrorDetails.Message | ConvertFrom-Json
    Assert-P6 (-not [bool]$payload.allowed -and $payload.code -eq 'TENANT_DENIED') $Code
  }
}

$sessions=@{
  A=New-Session 'ASTERIA' 'admin'; B=New-Session 'NEXA' 'admin'; C=New-Session 'ORION' 'owner'
  AMember=New-Session 'ASTERIA' 'member'; BMember=New-Session 'NEXA' 'member'
}
$ids=@{
  A='a5700000-0000-4000-8000-000000000001';B='a5700000-0000-4000-8000-000000000002';C='a5700000-0000-4000-8000-000000000003'
  AP='c2900000-0000-4000-8000-000000000001';BP='c2900000-0000-4000-8000-000000000002'
}

foreach($own in @(@{s='A';t=$ids.A},@{s='B';t=$ids.B},@{s='C';t=$ids.C})){
  $result=Invoke-EdgeAllow $sessions[$own.s] $own.t
  Assert-P6 ([bool]$result.allowed -and $result.code -eq 'ALLOW') "$($own.s)_EDGE_OWN_ALLOW"
}
foreach($cross in @(
  @{s='A';t=$ids.B;c='A_TO_B_EDGE'},@{s='A';t=$ids.C;c='A_TO_C_EDGE'},
  @{s='B';t=$ids.A;c='B_TO_A_EDGE'},@{s='B';t=$ids.C;c='B_TO_C_EDGE'},
  @{s='C';t=$ids.A;c='C_TO_A_EDGE'},@{s='C';t=$ids.B;c='C_TO_B_EDGE'}
)) { Assert-EdgeDeny $sessions[$cross.s] $cross.t $cross.c }

$memberA=Invoke-EdgeAllow $sessions.AMember $ids.A 'project' $ids.AP
$memberB=Invoke-EdgeAllow $sessions.BMember $ids.B 'project' $ids.BP
Assert-P6 ([bool]$memberA.allowed -and [bool]$memberB.allowed) 'MEMBER_EDGE_SCOPE_ALLOW'

$unauthDenied=$false
try {
  Invoke-RestMethod -Method Post -Uri $functionUrl -Headers @{apikey=$anonKey.api_key} -ContentType 'application/json' -Body (@{tenantId=$ids.A;module='projects';permission='READ'}|ConvertTo-Json -Compress) | Out-Null
} catch {
  $status=[int]$_.Exception.Response.StatusCode
  if($status -in @(401,403)){ $unauthDenied=$true } else { throw }
}
Assert-P6 $unauthDenied 'EDGE_UNAUTHENTICATED_NOT_DENIED'

[pscustomobject]@{
  status='P6ONE_V18_LOT1_EDGE_PASS'; own_allows=3; cross_tenant_denials=6
  member_scope_allows=2; unauthenticated_denial=$true
}|ConvertTo-Json -Compress
