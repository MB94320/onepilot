param(
 [guid]$TenantId='d3600000-0000-4000-8010-000000000008',
 [guid]$SubscriptionId='41000000-0000-4000-8000-000000000018',
 [switch]$VerifyHttp
)
$ErrorActionPreference='Stop'
$root=$PSScriptRoot
$source=[IO.File]::ReadAllText((Join-Path $root 'admin-access-delegation.ps1'))
$source=$source.Replace('$root=Split-Path -Parent $PSCommandPath','$root='''+$root.Replace("'","''")+'''')
$fixtureAnchor='  if($LicenceCompanyProvenance){'
$fixture=@'
  if($LicencePermanentOffer){
    $applicationFixture=Join-Path $stage 'provider-subscription-recipe.json'
    $appTest=Join-Path $root '../../../tests/business-completion/admin-provider-subscription-recipe.test.ts'
    $previousOutput=$env:P6ONE_PROVIDER_RECIPE_OUTPUT
    try {
      $env:P6ONE_PROVIDER_RECIPE_OUTPUT=$applicationFixture
      & node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --experimental-strip-types --test $appTest
      if($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $applicationFixture)){
        throw 'Signed provider application fixture failed'
      }
    } finally {
      $env:P6ONE_PROVIDER_RECIPE_OUTPUT=$previousOutput
    }
    $sqlFiles+='provider-subscription-recipe.json'
    foreach($file in @('admin-provider-subscription-attested-change.sql','admin-provider-subscription-attested-change-rollback.sql',
      'admin-provider-subscription-receipt-demo.sql','admin-provider-subscription-receipt-demo-rollback.sql',
      'admin-provider-subscription-attestation.test.pg.sql')){
      Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
      $sqlFiles+=$file
    }
    $permanentTest=Join-Path $stage 'admin-licence-manual-permanent-offer.test.pg.sql'
    $permanentSource=[IO.File]::ReadAllText($permanentTest)
    $permanentRollback='\ir admin-licence-manual-permanent-offer-rollback.sql'
    if(!$permanentSource.Contains($permanentRollback)){throw 'Missing the permanent offer fixture rollback'}
    $permanentSource=$permanentSource.Replace('d3600000-0000-4000-8010-000000000008',$env:P6ONE_PROVIDER_RECIPE_TENANT)
    $providerTest='\ir admin-provider-subscription-attestation.test.pg.sql'
    [IO.File]::WriteAllText($permanentTest,$permanentSource.Replace($permanentRollback,($providerTest+[char]10+$permanentRollback)),$utf)
    $providerTestPath=Join-Path $stage 'admin-provider-subscription-attestation.test.pg.sql'
    $providerSource=[IO.File]::ReadAllText($providerTestPath)
    $providerSource=$providerSource.Replace('d3600000-0000-4000-8010-000000000008',$env:P6ONE_PROVIDER_RECIPE_TENANT).
      Replace('41000000-0000-4000-8000-000000000018',$env:P6ONE_PROVIDER_RECIPE_SUBSCRIPTION)
    [IO.File]::WriteAllText($providerTestPath,$providerSource,$utf)
  }
'@
if(!$source.Contains($fixtureAnchor)){throw 'Missing the provider fixture staging point'}
$source=$source.Replace($fixtureAnchor,($fixture+[char]10+$fixtureAnchor))
if($VerifyHttp){
 $httpAnchor='  if($LASTEXITCODE -ne 0){throw ''Administration delegation test failed''}'
 if(!$source.Contains($httpAnchor)){throw 'Missing the provider HTTP proof anchor'}
 $httpProbe='  & (Join-Path $root ''admin-provider-subscription-receipt-http.ps1'') -Container $container -FixtureDbPassword $password -Stage $stage'
 $source=$source.Replace($httpAnchor,($httpAnchor+[char]10+$httpProbe))
}
$previousTenant=$env:P6ONE_PROVIDER_RECIPE_TENANT
$previousSubscription=$env:P6ONE_PROVIDER_RECIPE_SUBSCRIPTION
try {
 $env:P6ONE_PROVIDER_RECIPE_TENANT=$TenantId.ToString('D')
 $env:P6ONE_PROVIDER_RECIPE_SUBSCRIPTION=$SubscriptionId.ToString('D')
 & ([scriptblock]::Create($source)) -LicencePermanentOffer
} finally {
 $env:P6ONE_PROVIDER_RECIPE_TENANT=$previousTenant
 $env:P6ONE_PROVIDER_RECIPE_SUBSCRIPTION=$previousSubscription
}
