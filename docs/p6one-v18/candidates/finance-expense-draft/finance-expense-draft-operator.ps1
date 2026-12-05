param([switch]$Workflow,[switch]$Evidence)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$stage = Join-Path ([IO.Path]::GetTempPath()) ('p6one-expense-operator-' + [guid]::NewGuid().ToString('N'))
$container = Split-Path -Leaf $stage
$started = $false
try {
  New-Item -ItemType Directory -Path $stage | Out-Null
  if ($Evidence) {
    $source=[IO.File]::ReadAllText((Join-Path $root 'finance-expense-workflow.test.pg.sql'))
    $stop=$source.IndexOf('CREATE FUNCTION pg_temp.assert_eq')
    if($stop -lt 0){throw 'Missing qualified workflow fixture'}
    [IO.File]::WriteAllText((Join-Path $stage 'finance-expense-line-evidence-base.fixture.sql'),$source.Substring(0,$stop))
    Copy-Item (Join-Path $root '*.sql') $stage
    $test='finance-expense-line-evidence.test.pg.sql'
  } elseif ($Workflow) {
    $files = @('finance-expense-draft.fixture.sql','finance-expense-draft.sql',
      'finance-expense-workflow.sql','finance-expense-workflow-rollback.sql','finance-expense-workflow.test.pg.sql')
    foreach ($file in $files) { Copy-Item (Join-Path $root $file) $stage }
    $test = 'finance-expense-workflow.test.pg.sql'
  } else {
    $base = Join-Path (Split-Path -Parent $root) 'finance-billing-documents/finance-billing-bl-evidence-object-grant.test.pg.sql'
    $source = [IO.File]::ReadAllText($base)
    $anchor = '\ir finance-billing-bl-evidence-object-grant.sql'
    if ($source.Split([string[]]@($anchor),[StringSplitOptions]::None).Count -ne 2) {
      throw 'Missing unique prior operator fixture'
    }
    [IO.File]::WriteAllText((Join-Path $stage 'finance-expense-draft-operator-base.fixture.sql'),$source.Substring(0,$source.IndexOf($anchor)))
    Copy-Item (Join-Path $root 'finance-expense-draft-operator*.sql') $stage
    $test = 'finance-expense-draft-operator.test.pg.sql'
  }
  $dockerArgs = @('run','--pull','never','--detach','--rm','--name',$container,'--network','none',
    '--env','POSTGRES_HOST_AUTH_METHOD=trust','--mount',"type=bind,source=$stage,destination=/fixture,readonly",
    'postgres:17.6')
  docker @dockerArgs | Out-Null
  if ($LASTEXITCODE) { throw 'PostgreSQL isolated container failed to start' }
  $started = $true
  $ready = $false
  for ($attempt=0; $attempt -lt 30; $attempt++) {
    docker exec $container pg_isready -U postgres -d postgres 2>$null | Out-Null
    if (!$LASTEXITCODE) { $ready=$true; break }
    Start-Sleep -Seconds 1
  }
  if (!$ready) { throw 'PostgreSQL isolated container unavailable' }
  docker exec $container psql -U postgres -d postgres -f "/fixture/$test"
  if ($LASTEXITCODE) { throw 'Finance expense operator qualification failed' }
} finally {
  if ($started) { docker stop $container | Out-Null }
  if (Test-Path -LiteralPath $stage) {
    $expectedRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
    $actual = (Resolve-Path -LiteralPath $stage).Path
    if ($actual.StartsWith($expectedRoot,[StringComparison]::OrdinalIgnoreCase) -and (Split-Path -Leaf $actual) -eq $container) {
      Remove-Item -Recurse -Force -LiteralPath $actual
    }
  }
}
