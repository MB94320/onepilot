$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$stage = Join-Path ([IO.Path]::GetTempPath()) ('p6one-expense-operator-' + [guid]::NewGuid().ToString('N'))
$container = Split-Path -Leaf $stage
$started = $false
try {
  New-Item -ItemType Directory -Path $stage | Out-Null
  $base = Join-Path (Split-Path -Parent $root) 'finance-billing-documents/finance-billing-bl-evidence-object-grant.test.pg.sql'
  $source = [IO.File]::ReadAllText($base)
  $anchor = '\ir finance-billing-bl-evidence-object-grant.sql'
  if ($source.Split([string[]]@($anchor),[StringSplitOptions]::None).Count -ne 2) {
    throw 'Missing unique prior operator fixture'
  }
  [IO.File]::WriteAllText((Join-Path $stage 'finance-expense-draft-operator-base.fixture.sql'),$source.Substring(0,$source.IndexOf($anchor)))
  Copy-Item (Join-Path $root 'finance-expense-draft-operator*.sql') $stage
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
  docker exec $container psql -U postgres -d postgres -f /fixture/finance-expense-draft-operator.test.pg.sql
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
