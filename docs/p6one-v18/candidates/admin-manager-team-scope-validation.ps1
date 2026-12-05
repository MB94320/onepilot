$ErrorActionPreference='Stop'
$root=$PSScriptRoot
$source=[IO.File]::ReadAllText((Join-Path $root 'admin-access-delegation.ps1'))
$source=$source.Replace('$root=Split-Path -Parent $PSCommandPath','$root='''+$root.Replace("'","''")+'''')
$fixtureAnchor='    # Keep DAF and GED installed while exercising the Absences contract.'
$fixture=@'
    foreach($suffix in @('.sql','-rollback.sql','-validation.sql','-validation-rollback.sql','-validation.test.pg.sql')){
      $file='admin-manager-team-scope'+$suffix
      Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
      $sqlFiles+=$file
    }
    $scopeTest=Join-Path $stage 'admin-project-absence-scope.test.pg.sql'
    $scopeSource=[IO.File]::ReadAllText($scopeTest)
    $scopeRollback='\ir admin-project-absence-scope-rollback.sql'
    if(!$scopeSource.Contains($scopeRollback)){throw 'Missing the Absences fixture rollback'}
    $teamTest='\ir admin-manager-team-scope-validation.test.pg.sql'
    [IO.File]::WriteAllText($scopeTest,$scopeSource.Replace($scopeRollback,($teamTest+[char]10+$scopeRollback)),$utf)
'@
if(!$source.Contains($fixtureAnchor)){throw 'Missing the Absences fixture staging point'}
& ([scriptblock]::Create($source.Replace($fixtureAnchor,($fixture+[char]10+$fixtureAnchor)))) -ProjectAbsences
