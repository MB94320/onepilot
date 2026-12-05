$ErrorActionPreference='Stop'
$root=$PSScriptRoot
$source=[IO.File]::ReadAllText((Join-Path $root 'admin-access-delegation.ps1'))
$source=$source.Replace('$root=Split-Path -Parent $PSCommandPath','$root='''+$root.Replace("'","''")+'''')
$fixtureAnchor='  if($LicenceCompanyProvenance){'
$fixture=@'
  if($LicencePermanentOffer){
    foreach($file in @('admin-provider-subscription-attested-change.sql','admin-provider-subscription-attested-change-rollback.sql',
      'admin-provider-subscription-attestation.test.pg.sql')){
      Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
      $sqlFiles+=$file
    }
    $permanentTest=Join-Path $stage 'admin-licence-manual-permanent-offer.test.pg.sql'
    $permanentSource=[IO.File]::ReadAllText($permanentTest)
    $permanentRollback='\ir admin-licence-manual-permanent-offer-rollback.sql'
    if(!$permanentSource.Contains($permanentRollback)){throw 'Missing the permanent offer fixture rollback'}
    $providerTest='\ir admin-provider-subscription-attestation.test.pg.sql'
    [IO.File]::WriteAllText($permanentTest,$permanentSource.Replace($permanentRollback,($providerTest+[char]10+$permanentRollback)),$utf)
  }
'@
if(!$source.Contains($fixtureAnchor)){throw 'Missing the provider fixture staging point'}
& ([scriptblock]::Create($source.Replace($fixtureAnchor,($fixture+[char]10+$fixtureAnchor)))) -LicencePermanentOffer
