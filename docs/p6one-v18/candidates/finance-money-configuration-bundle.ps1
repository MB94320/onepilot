[CmdletBinding()]
param([Parameter(Mandatory)][string]$Database)
$ErrorActionPreference='Stop'
if($Database -cne 'postgres'){throw 'This reviewed bundle targets the explicitly confirmed postgres database'}
$repo=Join-Path $PSScriptRoot '../../..'
$canonicalPath=Join-Path $repo 'supabase/migrations/20261029192008_p6one_resources_hr_shared_money_configuration.sql'
$canonical=[IO.File]::ReadAllText($canonicalPath).Replace("`r`n","`n")
$utf=[Text.UTF8Encoding]::new($false)
$canonicalHash=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($utf.GetBytes($canonical))).ToLowerInvariant()
if($canonicalHash -cne '1d40b68c6973c1f84c2ae268535c613629d07800b72d3b2102f0dd99a69ba334'){
 throw 'Reviewed canonical money configuration bytes have drifted'
}
$acl=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'finance-money-configuration-privileges.sql')).Replace("`r`n","`n").TrimEnd()
$identityCheck=' IF auth.uid() IS NULL OR p_tenant IS NULL'
if(([regex]::Matches($canonical,'(?m)^BEGIN;$')).Count -ne 1 -or ([regex]::Matches($canonical,'(?m)^COMMIT;$')).Count -ne 1 -or
 ([regex]::Matches($canonical,[regex]::Escape($identityCheck))).Count -ne 2){
 throw 'Canonical transaction boundary or authorization entry point drifted'
}
# The deployment tool must additionally bind the Supabase project to DEMO.
$canonical.Replace('BEGIN;',('BEGIN;'+[char]10+"SET LOCAL p6one.rh_apply_target = '$Database';")).
 Replace($identityCheck,' IF NOT p6one_session_read.money_configuration_aal2() OR auth.uid() IS NULL OR p_tenant IS NULL').
 Replace('COMMIT;',($acl+[char]10+'COMMIT;')).TrimEnd()+[char]10
