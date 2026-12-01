$ErrorActionPreference = 'Stop'
Set-Location (Resolve-Path (Join-Path $PSScriptRoot '../..'))
$fixture = Join-Path ([System.IO.Path]::GetTempPath()) ('p6one-issue-' + [Guid]::NewGuid().ToString('N'))
$paths = @(
  'tests/business-completion/billing-document-drafts.pg.sql',
  'tests/business-completion/billing-draft-line-projects.pg.sql',
  'tests/business-completion/billing-document-issue.pg.sql',
  'supabase/migrations/20261201110805_p6one_finance_billing_document_drafts.sql',
  'docs/p6one-v18/candidates/finance-billing-documents/finance-billing-draft-line-projects.sql',
  'docs/p6one-v18/candidates/finance-billing-documents/finance-billing-numbering.sql',
  'docs/p6one-v18/candidates/finance-billing-documents/finance-billing-document-issue.sql'
)
foreach ($file in $paths) {
  $dest = Join-Path $fixture $file
  New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
  Copy-Item -LiteralPath $file -Destination $dest
}
$canonical = Get-Content -Raw 'supabase/migrations/20261121100341_p6one_canonical_reference_format.sql'
$allocator = [regex]::Match($canonical, '(?s)CREATE OR REPLACE FUNCTION p6one_delivery\.next_number\(.*?\$function\$;')
if (!$allocator.Success) { throw 'Canonical allocator not found' }
[IO.File]::WriteAllText((Join-Path $fixture 'tests/business-completion/billing-number-allocator.fixture.sql'), $allocator.Value)
$name = 'p6one-issue-fixture-' + [Guid]::NewGuid().ToString('N')
docker run -d --rm --pull=never --network none --name $name --tmpfs /var/lib/postgresql/data -e POSTGRES_HOST_AUTH_METHOD=trust --mount "type=bind,source=$fixture,target=/fixture,readonly" postgres:17.6 | Out-Null
if ($LASTEXITCODE) { throw 'Could not start disposable PostgreSQL' }
try {
  for ($i = 0; $i -lt 40; $i++) {
    docker exec $name pg_isready -h 127.0.0.1 -U postgres | Out-Null
    if (!$LASTEXITCODE) { break }
    Start-Sleep -Seconds 1
  }
  docker exec $name psql -h 127.0.0.1 -U postgres -f /fixture/tests/business-completion/billing-document-issue.pg.sql
  if ($LASTEXITCODE) { throw 'BL issuance qualification failed' }
} finally {
  docker stop $name | Out-Null
}
