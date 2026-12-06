param([switch]$AcceptanceOnly, [switch]$ReferenceWidth, [switch]$TenantMode, [switch]$EvidenceReview, [switch]$EvidenceObjectReview, [switch]$EvidenceObjectGrant, [switch]$EvidenceCanonicalNumber, [switch]$EvidenceStorageInsert)
if (@($AcceptanceOnly,$ReferenceWidth,$TenantMode,$EvidenceReview,$EvidenceObjectReview,$EvidenceObjectGrant,$EvidenceCanonicalNumber,$EvidenceStorageInsert).Where({$_}).Count -gt 1) {
  throw 'Select exactly one specialty on the full BL/BdF chain'
}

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
  "$tests/billing-tenant-mode.pg.sql",
  'supabase/migrations/20261201110805_p6one_finance_billing_document_drafts.sql',
  $deployedIssue,
  "$candidates/finance-billing-bl-acceptance.sql",
  "$candidates/finance-billing-bdf-allocation.sql",
  "$candidates/finance-billing-bdf-issue.sql",
  "$candidates/finance-billing-document-register.sql",
  "$candidates/finance-billing-bdf-register-related-bl.sql",
  "$candidates/finance-billing-bdf-register-related-bl-rollback.sql",
  "$candidates/finance-billing-bl-acceptance-disable.sql",
  "$candidates/finance-billing-bdf-issue-disable.sql",
  "$candidates/finance-billing-reference-width.sql",
  "$candidates/finance-billing-reference-width-rollback.sql",
  "$candidates/finance-billing-reference-width-resume.sql",
  "$candidates/finance-billing-tenant-mode.sql",
  "$candidates/finance-billing-tenant-mode-rollback.sql"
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
  if ($TenantMode) {
    $paths += @(
      "$tests/billing-canonical-tenant-mode.pg.sql",
      "$candidates/finance-billing-object-scope.sql",
      "$candidates/finance-billing-object-scope-rollback.sql",
      "$candidates/finance-billing-supervision-register.sql",
      "$candidates/finance-billing-supervision-register-rollback.sql",
      'docs/p6one-v18/candidates/founder-v51-canonical-authority.sql',
      'docs/p6one-v18/candidates/founder-v51-canonical-authority-rollback.sql'
    )
  }
  if ($EvidenceReview -or $EvidenceObjectReview -or $EvidenceCanonicalNumber -or $EvidenceStorageInsert) {
    $paths += @(
      "$candidates/finance-billing-bl-evidence-intake.test.pg.sql",
      "$candidates/finance-billing-bl-evidence-intake.sql",
      "$candidates/finance-billing-bl-evidence-intake-disable.sql",
      "$candidates/finance-billing-bl-evidence-diagnostic.sql",
      "$candidates/finance-billing-bl-evidence-diagnostic-rollback.sql",
      "$candidates/finance-billing-bl-evidence-review.sql",
      "$candidates/finance-billing-bl-evidence-review-rollback.sql",
      "$candidates/finance-billing-bl-evidence-review.test.pg.sql"
    )
  }
  if ($EvidenceObjectReview) {
    $paths += @(
      "$candidates/finance-billing-bl-evidence-object-review.sql",
      "$candidates/finance-billing-bl-evidence-object-review-rollback.sql",
      "$candidates/finance-billing-bl-evidence-object-review.test.pg.sql"
    )
  }
  if ($EvidenceObjectGrant) {
    $paths += @(
      "$candidates/finance-billing-bl-evidence-object-grant.sql",
      "$candidates/finance-billing-bl-evidence-object-grant-rollback.sql",
      "$candidates/finance-billing-bl-evidence-object-grant.test.pg.sql"
    )
  }
  if ($EvidenceCanonicalNumber) {
    $paths += @(
      "$candidates/finance-billing-bl-evidence-canonical-number.sql",
      "$candidates/finance-billing-bl-evidence-canonical-number-rollback.sql",
      "$candidates/finance-billing-bl-evidence-canonical-number.test.pg.sql"
    )
  }
  if ($EvidenceStorageInsert) {
    $paths += @(
      "$candidates/finance-billing-bl-evidence-storage-insert.sql",
      "$candidates/finance-billing-bl-evidence-storage-insert-rollback.sql",
      "$candidates/finance-billing-bl-evidence-storage-insert.test.pg.sql"
    )
  }
  foreach ($path in $paths) {
    docker cp $path "$($name):/fixture/$path"
    if ($LASTEXITCODE) { throw "Could not load fixture path $path" }
  }
  if ($TenantMode) {
    # Install the same audited baseline bodies as the canonical authority test.
    # The billing fixture already provides the Finance, Commerce and GED tables.
    $authorityFixture = Get-Content -Raw 'docs/p6one-v18/candidates/founder-v51-canonical-authority.test.pg.sql'
    $authTables = [regex]::Match($authorityFixture, '(?s)CREATE TABLE auth.sessions.*?(?=CREATE TABLE public.project_projects)')
    $orgSeeds = [regex]::Match($authorityFixture, '(?s)INSERT INTO public.organizations VALUES.*?(?=INSERT INTO public.project_projects)')
    $baseline = [regex]::Match($authorityFixture, '(?s)CREATE OR REPLACE FUNCTION p6one_session_read.require_active.*?(?=INSERT INTO public.organizations VALUES)')
    if (!$authTables.Success -or !$orgSeeds.Success -or !$baseline.Success) { throw 'Canonical fixture markers changed' }
    $authoritySetup = @(
      ($authTables.Value -replace '(?m)^CREATE TABLE public.organizations[^;]+;', 'ALTER TABLE public.organizations ADD COLUMN slug text;'),
      $baseline.Value,
      $orgSeeds.Value
    ) -join [char]10
    $authoritySetupFile = [IO.Path]::GetTempFileName()
    try {
      [IO.File]::WriteAllText($authoritySetupFile, $authoritySetup, [Text.UTF8Encoding]::new($false))
      docker cp $authoritySetupFile "$($name):/fixture/$tests/billing-canonical-authority.fixture.sql"
      if ($LASTEXITCODE) { throw 'Could not load canonical authority fixture' }
    } finally { Remove-Item -LiteralPath $authoritySetupFile }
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
  $suite = if ($EvidenceStorageInsert) { "$candidates/finance-billing-bl-evidence-storage-insert.test.pg.sql" }
    elseif ($EvidenceCanonicalNumber) { "$candidates/finance-billing-bl-evidence-canonical-number.test.pg.sql" }
    elseif ($EvidenceObjectGrant) { "$candidates/finance-billing-bl-evidence-object-grant.test.pg.sql" }
    elseif ($EvidenceObjectReview) { "$candidates/finance-billing-bl-evidence-object-review.test.pg.sql" }
    elseif ($EvidenceReview) { "$candidates/finance-billing-bl-evidence-review.test.pg.sql" }
    elseif ($AcceptanceOnly) { "$tests/billing-bl-acceptance.pg.sql" } else { "$tests/billing-bdf-issue.pg.sql" }
  $mode = if ($ReferenceWidth) { @('-v','billing_reference_width=on') }
    elseif ($TenantMode) { @('-v','billing_tenant_mode=on') } else { @() }
  docker exec $name psql -q -X -h 127.0.0.1 -U postgres -v ON_ERROR_STOP=1 @mode -f "/fixture/$suite"
  if ($LASTEXITCODE) { throw "Qualification failed: $suite" }
} finally {
  docker stop $name | Out-Null
}
