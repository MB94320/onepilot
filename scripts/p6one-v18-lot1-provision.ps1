[CmdletBinding()]
param(
  [string]$ProjectRef = 'eqoddpmvxxfykumnvill',
  [string]$RepositoryRoot = 'C:\projets\onepilot',
  [string]$PrivateOutputRoot = 'C:\ONEPILOT_PRIVATE\P6ONE_V18_LOT1'
)

$ErrorActionPreference = 'Stop'
$supabase = Join-Path $RepositoryRoot 'node_modules\.bin\supabase.cmd'
if (-not (Test-Path -LiteralPath $supabase)) { throw 'SUPABASE_CLI_NOT_FOUND' }

$keyResponse = & $supabase projects api-keys --project-ref $ProjectRef --output-format json | ConvertFrom-Json
$serviceKey = @($keyResponse.keys) | Where-Object { $_.name -eq 'service_role' -and $_.type -eq 'legacy' } | Select-Object -First 1
if (-not $serviceKey.api_key) { throw 'SUPABASE_SERVICE_ROLE_UNAVAILABLE' }

$baseUrl = "https://$ProjectRef.supabase.co"
$headers = @{ apikey=$serviceKey.api_key; Authorization="Bearer $($serviceKey.api_key)" }
$jsonHeaders = $headers.Clone()
$jsonHeaders['Content-Type'] = 'application/json'

function New-StrongPassword {
  $bytes = [byte[]]::new(24)
  [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
  return ([Convert]::ToBase64String($bytes).Replace('/','7').Replace('+','Q').TrimEnd('=')) + '!aA9'
}

function Invoke-P6Json {
  param([string]$Method,[string]$Uri,[object]$Body,[hashtable]$ExtraHeaders=@{})
  $all = $jsonHeaders.Clone()
  foreach ($key in $ExtraHeaders.Keys) { $all[$key]=$ExtraHeaders[$key] }
  $params = @{ Method=$Method; Uri=$Uri; Headers=$all; ErrorAction='Stop' }
  if ($null -ne $Body) { $params.Body = ($Body | ConvertTo-Json -Depth 12 -Compress) }
  return Invoke-RestMethod @params
}

$tenants = @{
  ASTERIA = 'a5700000-0000-4000-8000-000000000001'
  NEXA    = 'a5700000-0000-4000-8000-000000000002'
  ORION   = 'a5700000-0000-4000-8000-000000000003'
}

$accounts = @(
  @{ tenant='ASTERIA'; email='adrien.vallois@asteria-industries.example'; name='Adrien Vallois'; role='owner'; scopes=@('tenant','project:*','document:*','reporting:*') },
  @{ tenant='ASTERIA'; email='ines.mareuil@asteria-industries.example'; name='Inès Mareuil'; role='admin'; scopes=@('tenant','project:*','document:*','reporting:*') },
  @{ tenant='ASTERIA'; email='sophie.delmas@asteria-industries.example'; name='Sophie Delmas'; role='manager'; scopes=@('tenant','project:*','document:*','risk:*','audit:*','action:*') },
  @{ tenant='ASTERIA'; email='julien.cormier@asteria-industries.example'; name='Julien Cormier'; role='member'; scopes=@('tenant','project:c2900000-0000-4000-8000-000000000001','document:*') },
  @{ tenant='ASTERIA'; email='nina.ferraz@helios-mobilites.example'; name='Nina Ferraz'; role='external'; scopes=@('tenant','project:c2900000-0000-4000-8000-000000000001','document:*') },
  @{ tenant='NEXA'; email='mael.guivarc@nexa-conseil.example'; name='Maël Guivarc'; role='owner'; scopes=@('tenant','project:*','document:*','reporting:*') },
  @{ tenant='NEXA'; email='salome.briand@nexa-conseil.example'; name='Salomé Briand'; role='admin'; scopes=@('tenant','project:*','document:*','reporting:*') },
  @{ tenant='NEXA'; email='nora.kerjean@nexa-conseil.example'; name='Nora Kerjean'; role='manager'; scopes=@('tenant','project:*','document:*','risk:*','audit:*','action:*') },
  @{ tenant='NEXA'; email='quentin.leroux@nexa-conseil.example'; name='Quentin Leroux'; role='member'; scopes=@('tenant','project:c2900000-0000-4000-8000-000000000002','document:*') },
  @{ tenant='ORION'; email='camille.roussel@orion-freelance.example'; name='Camille Roussel'; role='owner'; scopes=@('tenant','project:*','document:*','reporting:*') }
)

$existing = Invoke-RestMethod -Method Get -Uri "$baseUrl/auth/v1/admin/users?page=1&per_page=1000" -Headers $headers
$credentialRows = [System.Collections.Generic.List[object]]::new()

foreach ($account in $accounts) {
  $password = New-StrongPassword
  $user = @($existing.users) | Where-Object { $_.email -eq $account.email } | Select-Object -First 1
  if ($user) { throw "LOT1_SYNTHETIC_USER_ALREADY_EXISTS:$($account.email)" }
  $created = Invoke-P6Json -Method Post -Uri "$baseUrl/auth/v1/admin/users" -Body @{
    email=$account.email; password=$password; email_confirm=$true
    user_metadata=@{ full_name=$account.name; synthetic=$true; p6one_lot='V18_LOT1' }
  }
  if (-not $created.id) { throw "LOT1_AUTH_CREATE_FAILED:$($account.email)" }

  Invoke-P6Json -Method Post -Uri "$baseUrl/rest/v1/profiles?on_conflict=id" -Body @{
    id=$created.id; email=$account.email; full_name=$account.name; name=$account.name
  } -ExtraHeaders @{ Prefer='resolution=merge-duplicates,return=minimal' } | Out-Null

  $tenantId = $tenants[$account.tenant]
  $planModules = if ($account.tenant -eq 'ORION') {
    @('admin','profile','projects','resources','documents','pilotage','subscriptions','security','audit','privacy')
  } elseif ($account.tenant -eq 'NEXA') {
    @('admin','profile','commerce','projects','resources','quality','finance','documents','pilotage','subscriptions','security','audit','privacy')
  } else {
    @('admin','profile','commerce','projects','resources','quality','finance','documents','pilotage','subscriptions','security','audit','privacy')
  }
  $modules = if ($account.role -in @('owner','admin')) {
    $planModules
  } elseif ($account.role -eq 'external') {
    @('profile','projects','documents')
  } else {
    @($planModules | Where-Object { $_ -notin @('admin','subscriptions','security','audit','privacy') })
  }
  Invoke-P6Json -Method Post -Uri "$baseUrl/rest/v1/organization_members?on_conflict=organization_id,user_id" -Body @{
    organization_id=$tenantId; user_id=$created.id; role=$account.role; status='active'; access_type='subscription'
    module_keys=$modules; entitlement_keys=@(); scope_keys=$account.scopes
    justification='P6ONE V18 LOT 1 synthetic tenant account'; updated_at=(Get-Date).ToUniversalTime().ToString('o')
  } -ExtraHeaders @{ Prefer='resolution=merge-duplicates,return=minimal' } | Out-Null

  if ($account.role -eq 'owner') {
    Invoke-P6Json -Method Patch -Uri "$baseUrl/rest/v1/organizations?id=eq.$tenantId" -Body @{ owner_user_id=$created.id } -ExtraHeaders @{ Prefer='return=minimal' } | Out-Null
  }
  Invoke-P6Json -Method Patch -Uri "$baseUrl/rest/v1/hr_employees?organization_id=eq.$tenantId&professional_email=eq.$([uri]::EscapeDataString($account.email))" -Body @{ user_id=$created.id } -ExtraHeaders @{ Prefer='return=minimal' } | Out-Null

  $credentialRows.Add([pscustomobject]@{
    tenant=$account.tenant; tenant_id=$tenantId; role=$account.role; display_name=$account.name
    email=$account.email; password=$password; user_id=$created.id
  })
}

$stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
$output = Join-Path $PrivateOutputRoot $stamp
New-Item -ItemType Directory -Force -Path $output | Out-Null
$credentialPath = Join-Path $output 'synthetic-user-credentials.json'
$credentialRows | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $credentialPath -Encoding utf8NoBOM
$credentialHash = (Get-FileHash -LiteralPath $credentialPath -Algorithm SHA256).Hash

Invoke-P6Json -Method Post -Uri "$baseUrl/rest/v1/canonical_audit_events" -Body @{
  action_key='P6ONE_V18_LOT1_SYNTHETIC_USERS_PROVISIONED'; target_type='auth.users'; result='success'
  metadata=@{ users=$credentialRows.Count; tenants=3; credential_sha256=$credentialHash }
} -ExtraHeaders @{ Prefer='return=minimal' } | Out-Null

[pscustomobject]@{
  status='P6ONE_V18_LOT1_USERS_PROVISIONED'; users=$credentialRows.Count; tenants=3
  credential_file=$credentialPath; credential_sha256=$credentialHash
} | ConvertTo-Json -Compress
