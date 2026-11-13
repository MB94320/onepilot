[CmdletBinding()]
param(
  [string]$ProjectRef = 'eqoddpmvxxfykumnvill',
  [string]$RepositoryRoot = 'C:\projets\onepilot',
  [string]$CredentialPath
)

$ErrorActionPreference = 'Stop'
$supabase = Join-Path $RepositoryRoot 'node_modules\.bin\supabase.cmd'
if (-not (Test-Path -LiteralPath $supabase)) { throw 'SUPABASE_CLI_NOT_FOUND' }
if (-not $CredentialPath) {
  $CredentialPath = Get-ChildItem -LiteralPath 'C:\ONEPILOT_PRIVATE\P6ONE_V18_LOT1' -Filter 'synthetic-user-credentials.json' -Recurse |
    Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $CredentialPath -or -not (Test-Path -LiteralPath $CredentialPath)) { throw 'LOT1_CREDENTIAL_FILE_NOT_FOUND' }

$keyResponse = & $supabase projects api-keys --project-ref $ProjectRef --output-format json | ConvertFrom-Json
$serviceKey = @($keyResponse.keys) | Where-Object { $_.name -eq 'service_role' -and $_.type -eq 'legacy' } | Select-Object -First 1
if (-not $serviceKey.api_key) { throw 'SUPABASE_SERVICE_ROLE_UNAVAILABLE' }
$baseUrl = "https://$ProjectRef.supabase.co"
$headers = @{ apikey=$serviceKey.api_key; Authorization="Bearer $($serviceKey.api_key)"; 'Content-Type'='application/json' }

function Invoke-P6Json {
  param([string]$Method,[string]$Uri,[object]$Body,[hashtable]$ExtraHeaders=@{})
  $all = $headers.Clone()
  foreach ($key in $ExtraHeaders.Keys) { $all[$key]=$ExtraHeaders[$key] }
  $params = @{ Method=$Method; Uri=$Uri; Headers=$all; ErrorAction='Stop' }
  if ($null -ne $Body) { $params.Body = ($Body | ConvertTo-Json -Depth 10 -Compress) }
  Invoke-RestMethod @params
}

$accounts = @(Get-Content -LiteralPath $CredentialPath -Raw | ConvertFrom-Json)
$founderEvents = @(Invoke-P6Json -Method Get -Uri "$baseUrl/rest/v1/canonical_audit_events?select=actor_user_id&action_key=eq.P6ONE_V18_LOT1_CANONICAL_CORE_CREATED&actor_user_id=not.is.null&limit=2" -Body $null)
if ($founderEvents.Count -ne 1) { throw 'LOT1_FOUNDER_AUDIT_IDENTITY_INVALID' }
$founderId = $founderEvents[0].actor_user_id
$projects = @{
  ASTERIA = 'c2900000-0000-4000-8000-000000000001'
  NEXA = 'c2900000-0000-4000-8000-000000000002'
  ORION = 'c2900000-0000-4000-8000-000000000003'
}
$existing = @(Invoke-P6Json -Method Get -Uri "$baseUrl/rest/v1/canonical_access_grants?select=id,organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,revoked_at" -Body $null)
$inserted = 0

foreach ($account in $accounts) {
  $permissions = switch ($account.role) {
    'owner'   { @('READ','WRITE','VALIDATE','APPROVE','SHARE','ADMIN') }
    'admin'   { @('READ','WRITE','VALIDATE','SHARE','ADMIN') }
    'manager' { @('READ','WRITE','VALIDATE','APPROVE','SHARE') }
    'member'  { @('READ','WRITE') }
    'external'{ @('READ') }
    default   { throw "LOT1_UNKNOWN_ROLE:$($account.role)" }
  }
  $projectScopeId = if ($account.role -in @('member','external')) { $projects[$account.tenant] } else { $null }
  foreach ($moduleScope in @(
    @{ module='projects'; scope='project'; scope_id=$projectScopeId },
    @{ module='documents'; scope='document'; scope_id=$null }
  )) {
    foreach ($permission in $permissions) {
      $match = @($existing | Where-Object {
        $_.organization_id -eq $account.tenant_id -and $_.user_id -eq $account.user_id -and
        $_.module_key -eq $moduleScope.module -and $_.permission_key -eq $permission -and
        $_.scope_key -eq $moduleScope.scope -and $_.scope_id -eq $moduleScope.scope_id -and
        $_.effect -eq 'allow' -and -not $_.revoked_at
      })
      if ($match.Count -eq 0) {
        Invoke-P6Json -Method Post -Uri "$baseUrl/rest/v1/canonical_access_grants" -Body @{
          organization_id=$account.tenant_id; user_id=$account.user_id
          module_key=$moduleScope.module; permission_key=$permission
          scope_key=$moduleScope.scope; scope_id=$moduleScope.scope_id
          effect='allow'; reason='P6ONE V18 LOT 1 canonical scope assignment'; created_by=$founderId
        } -ExtraHeaders @{ Prefer='return=minimal' } | Out-Null
        $inserted++
      }
    }
  }
}

Invoke-P6Json -Method Post -Uri "$baseUrl/rest/v1/canonical_audit_events" -Body @{
  actor_user_id=$founderId; action_key='P6ONE_V18_LOT1_SCOPE_GRANTS_PROVISIONED'
  target_type='canonical_access_grants'; result='success'
  metadata=@{ inserted=$inserted; accounts=$accounts.Count; source='role_and_membership_scope' }
} -ExtraHeaders @{ Prefer='return=minimal' } | Out-Null

[pscustomobject]@{
  status='P6ONE_V18_LOT1_SCOPE_GRANTS_PASS'; inserted=$inserted; accounts=$accounts.Count
} | ConvertTo-Json -Compress
