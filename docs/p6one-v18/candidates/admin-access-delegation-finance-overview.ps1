param([switch]$WithGedAudience,[switch]$WithAuditedProject)

$ErrorActionPreference='Stop'
$root=$PSScriptRoot
$source=[IO.File]::ReadAllText((Join-Path $root 'admin-access-delegation.ps1'))
$source=$source.Replace('$root=Split-Path -Parent $PSCommandPath','$root='''+$root.Replace("'","''")+'''')
$anchor='  if($ProjectAbsences){'
$fixture=@'
  if($ProjectBusinessObjects) {
    $files=@('admin-access-delegation-finance-overview.sql','admin-access-delegation-finance-overview-rollback.sql',
      'admin-access-delegation-finance-overview.test.pg.sql')
    foreach($file in $files) {
      Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
      $sqlFiles+=$file
    }
    if($WithGedAudience) {
      $files=@('admin-access-delegation-ged-audience.sql','admin-access-delegation-ged-audience-rollback.sql',
        'admin-access-delegation-ged-audience.test.pg.sql')
      foreach($file in $files) {
        Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
        $sqlFiles+=$file
      }
      $dafTest=Join-Path $stage 'admin-access-delegation-finance-overview.test.pg.sql'
      $dafSource=[IO.File]::ReadAllText($dafTest)
      $dafRollback='\ir admin-access-delegation-finance-overview-rollback.sql'
      if(!$dafSource.Contains($dafRollback)){throw 'Missing the DAF fixture rollback'}
      [IO.File]::WriteAllText($dafTest,$dafSource.Replace($dafRollback,('\ir admin-access-delegation-ged-audience.test.pg.sql'+[char]10+$dafRollback)),$utf)
    }

    if($WithAuditedProject) {
      $files=@('admin-daf-audited-project-authority.sql','admin-daf-audited-project-authority-rollback.sql',
        'admin-daf-audited-project-authority.test.pg.sql')
      foreach($file in $files) {
        Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
        $sqlFiles+=$file
      }
      $dafTest=Join-Path $stage 'admin-access-delegation-finance-overview.test.pg.sql'
      $dafSource=[IO.File]::ReadAllText($dafTest)
      $dafRollback='\ir admin-access-delegation-finance-overview-rollback.sql'
      if(!$dafSource.Contains($dafRollback)){throw 'Missing the Finance Overview fixture rollback'}
      [IO.File]::WriteAllText($dafTest,$dafSource.Replace($dafRollback,('\ir admin-daf-audited-project-authority.test.pg.sql'+[char]10+$dafRollback)),$utf)
    }

    $path=Join-Path $stage 'admin-access-delegation-project-objects.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $scopeAnchor='\ir admin-access-delegation-project-objects-rollback.sql'
    if(!$source.Contains($scopeAnchor)){throw 'Missing the qualified project-object fixture'}
    [IO.File]::WriteAllText($path,$source.Replace($scopeAnchor,('\ir admin-access-delegation-finance-overview.test.pg.sql'+[char]10+$scopeAnchor)),$utf)
  }
'@
if (!$source.Contains($anchor)){throw 'Missing the project-object fixture staging hook'}
& ([scriptblock]::Create($source.Replace($anchor,$fixture+[char]10+$anchor))) -ProjectBusinessObjects
