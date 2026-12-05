$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$local=$PSScriptRoot
$source=[IO.File]::ReadAllText((Join-Path $root 'admin-access-delegation.ps1'))
$source=$source.Replace('$root=Split-Path -Parent $PSCommandPath','$root='''+$root.Replace("'","''")+'''')
$fixtureAnchor='    # Keep DAF and GED installed while exercising the Absences contract.'
$fixture=@'
    foreach($suffix in @('.sql','-rollback.sql','.test.pg.sql','-exact-predecessors.fixture.sql')){
      $file='admin-invitation-project-submodule'+$suffix
      Copy-Item -LiteralPath (Join-Path '__LOCAL__' $file) -Destination (Join-Path $stage $file)
      $sqlFiles+=$file
    }
    $scopeTest=Join-Path $stage 'admin-project-absence-scope.test.pg.sql'
    $scopeSource=[IO.File]::ReadAllText($scopeTest)
    $scopeRollback='\ir admin-project-absence-signal-consumer-rollback.sql'
    if(!$scopeSource.Contains($scopeRollback)){throw 'Missing the Absences fixture rollback'}
    $exceptionTest='\ir admin-invitation-project-submodule.test.pg.sql'
    [IO.File]::WriteAllText($scopeTest,$scopeSource.Replace($scopeRollback,($exceptionTest+[char]10+$scopeRollback)),$utf)
'@
$fixture=$fixture.Replace('__LOCAL__',$local.Replace("'","''"))
if(!$source.Contains($fixtureAnchor)){throw 'Missing the Absences fixture staging point'}
& ([scriptblock]::Create($source.Replace($fixtureAnchor,($fixture+[char]10+$fixtureAnchor)))) -ProjectAbsences