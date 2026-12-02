param([switch]$AcceptanceOnly, [switch]$ReferenceWidth)
if ($AcceptanceOnly -and $ReferenceWidth) { throw 'Reference width requires the full BL/BdF chain' }

$ErrorActionPreference = 'Stop'
Set-Location (Resolve-Path (Join-Path $PSScriptRoot '../..'))
$tests = 'tests/business-completion'
$candidates = 'docs/p6one-v18/candidates/finance-billing-documents'
$base = "$tests/billing-document-issue.pg.sql"
$deployedIssue = 'supabase/migrations/20261201222333_p6one_billing_projects_numbering_and_bl_issuance.sql'
$paths = @(
  "$tests/billing-document-drafts.pg.sql",
  "$tests/billing-bl-acceptance.pg.sql",
  "$tests/billing-bdf-issue.pg.sql",
  "$tests/billing-reference-width.pg.sql",
  'supabase/migrations/20261201110805_p6one_finance_billing_document_drafts.sql',
  $deployedIssue,
  "$candidates/finance-billing-bl-acceptance.sql",
  "$candidates/finance-billing-bdf-allocation.sql",
  "$candidates/finance-billing-bdf-issue.sql",
  "$candidates/finance-billing-document-register.sql",
  "$candidates/finance-billing-bl-acceptance-disable.sql",
  "$candidates/finance-billing-bdf-issue-disable.sql",
  "$candidates/finance-billing-reference-width.sql",
  "$candidates/finance-billing-reference-width-rollback.sql",
  "$candidates/finance-billing-reference-width-resume.sql"
)
$canonical = Get-Content -Raw 'supabase/migrations/20261121100341_p6one_canonical_reference_format.sql'
$allocator = [regex]::Match($canonical, '(?s)CREATE OR REPLACE FUNCTION p6one_delivery\.next_number\(.*?\$function\$;')
if (!$allocator.Success) { throw 'Canonical allocator not found' }

# Reuse the synthetic BL fixture while loading the exact active prerequisite
# migration instead of the earlier development candidates.
$fixture = Get-Content -Raw $base
$fixture = $fixture.Replace('\ir billing-draft-line-projects.pg.sql', '\ir billing-document-drafts.pg.sql')
$fixture = $fixture.Replace("\ir ../../$candidates/finance-billing-numbering.sql", "\ir ../../$deployedIssue")
$fixture = $fixture.Replace("\ir ../../$candidates/finance-billing-document-issue.sql", '')
if (!$fixture.Contains("\ir ../../$deployedIssue") -or $fixture.Contains('billing-draft-line-projects.pg.sql')) {
  throw 'Could not load the active BL prerequisite into the fixture'
}
$name = 'p6one-bdf-integration-' + [Guid]::NewGuid().ToString('N')
docker run -d --rm --pull=never --network none --name $name --tmpfs /var/lib/postgresql/data -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17.6 | Out-Null
if ($LASTEXITCODE) { throw 'Could not start disposable, isolated PostgreSQL' }
try {
  docker exec $name mkdir -p "/fixture/$tests" "/fixture/$candidates" /fixture/supabase/migrations
  if ($LASTEXITCODE) { throw 'Could not prepare fixture directories' }
  foreach ($path in $paths) {
    docker cp $path "$($name):/fixture/$path"
    if ($LASTEXITCODE) { throw "Could not load fixture path $path" }
  }
  $allocator.Value | docker exec -i $name sh -c "cat > /fixture/$tests/billing-number-allocator.fixture.sql"
  if ($LASTEXITCODE) { throw 'Could not load allocator fixture' }
  $fixture | docker exec -i $name sh -c "cat > /fixture/$base"
  if ($LASTEXITCODE) { throw 'Could not load exact BL fixture' }
  for ($i = 0; $i -lt 30; $i++) {
    docker exec $name pg_isready -h 127.0.0.1 -U postgres 2>$null | Out-Null
    if (!$LASTEXITCODE) { break }
    Start-Sleep -Seconds 1
  }
  $suite = if ($AcceptanceOnly) { 'billing-bl-acceptance.pg.sql' } else { 'billing-bdf-issue.pg.sql' }
  $mode = if ($ReferenceWidth) { @('-v','billing_reference_width=on') } else { @() }
  docker exec $name psql -q -X -h 127.0.0.1 -U postgres -v ON_ERROR_STOP=1 @mode -f "/fixture/$tests/$suite"
  if ($LASTEXITCODE) { throw "Qualification failed: $suite" }
} finally {
  docker stop $name | Out-Null
}
