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
  'docs/p6one-v18/candidates/finance-billing-documents/finance-billing-document-issue.sql',
  'docs/p6one-v18/candidates/finance-billing-documents/finance-billing-document-issue-disable.sql'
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
  $command = @'
SET ROLE authenticated;
SET p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET p6one.test_aal2='yes';
SET p6one.test_exact_scope='yes';
SET p6one.test_customer_read='yes';
SELECT public.p6one_billing_document_issue_bl('10000000-0000-0000-0000-000000000001',
 '10000000-0000-0000-0000-000000000091',1)->>'reference';
'@
  $references = @(1..10 | ForEach-Object -ThrottleLimit 10 -Parallel {
    docker exec $using:name psql -X -h 127.0.0.1 -U postgres -qAt -v ON_ERROR_STOP=1 -c $using:command
    if ($LASTEXITCODE) { throw 'Concurrent issuance failed' }
  })
  if ($references.Count -ne 10 -or ($references | Select-Object -Unique).Count -ne 1 -or $references[0] -notmatch '^BL-\d{4}-001$') {
    throw 'Concurrent receipts differ'
  }
  $verify="SELECT count(*) || ':' || (SELECT count(*) FROM p6one_billing_drafts.issued_snapshots) || ':' || (SELECT counter FROM p6one_delivery.counters WHERE entity_type='bl') || ':' || (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='billing_draft.issue') FROM p6one_billing_drafts.issued_references"
  $count = docker exec $name psql -X -h 127.0.0.1 -U postgres -qAt -c $verify
  if ($LASTEXITCODE -or $count -ne '1:1:1:1') { throw 'Concurrent issuance side effects differ' }
  docker exec $name psql -X -h 127.0.0.1 -U postgres -v ON_ERROR_STOP=1 -f /fixture/docs/p6one-v18/candidates/finance-billing-documents/finance-billing-document-issue-disable.sql
  if ($LASTEXITCODE) { throw 'Issue rollback failed' }
  $retained = docker exec $name psql -X -h 127.0.0.1 -U postgres -qAt -c $verify
  $access = docker exec $name psql -X -h 127.0.0.1 -U postgres -qAt -c "SELECT has_function_privilege('authenticated','public.p6one_billing_document_issue_bl(uuid,uuid,integer)','EXECUTE')"
  if ($LASTEXITCODE -or $retained -ne '1:1:1:1' -or $access -ne 'f') { throw 'Issue rollback did not preserve the evidence or ACL' }
  Write-Output 'PASS 10 concurrent issuances, one receipt and audit, ACL rollback preserves the issued snapshot'
} finally {
  docker stop $name | Out-Null
}
