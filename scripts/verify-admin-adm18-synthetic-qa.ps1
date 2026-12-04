[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-f0-9]{40}$')][string]$Build,
 [Parameter(Mandatory=$true)][ValidateSet('projects-only','quality-bundle','none')][string]$Mode
)
$ErrorActionPreference='Stop'
$ref='rstazhtzkfftspusooqc'
$email='orion-freelance.owner@demo360.example.test'
$vault=Join-Path $env:LOCALAPPDATA "P6ONE/demo360-free-$ref"
$actors=Get-Content -Raw -LiteralPath (Join-Path $vault 'actors.dpapi.json') | ConvertFrom-Json
$factors=Get-Content -Raw -LiteralPath (Join-Path $vault 'actors-orion-totp.dpapi.json') | ConvertFrom-Json
if($actors.ref -cne $ref -or $factors.ref -cne $ref){throw 'Le coffre ne correspond pas au projet DEMO.'}
$env:P6ONE_QA_BROWSER_ORIGIN='https://demo.p6one.com'
$env:P6ONE_QA_PLAYWRIGHT_PATH=Join-Path $env:LOCALAPPDATA 'Temp/p6one-adm18-playwright-1.65.2/node_modules/playwright'
$payload=$null
try{
 $payload=[ordered]@{
  ref=$ref
  email=$email
  password=[System.Net.NetworkCredential]::new('',(ConvertTo-SecureString -String $actors.actors.$email)).Password
  totp=[System.Net.NetworkCredential]::new('',(ConvertTo-SecureString -String $factors.actorFactors.owner.secret)).Password
 }
 $payload | ConvertTo-Json -Compress | node (Join-Path $PSScriptRoot 'verify-admin-adm18-qa-browser.mjs') $Build 'qa-v1-licence-v102-20261204' $Mode
 if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
}finally{
 if($payload){$payload.Clear()}
}
