param(
  [string]$RepositoryRoot = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = "Stop"
$docsRoot = Join-Path $RepositoryRoot "docs/v17-security-s1-2"
$candidateRoot = Join-Path $docsRoot "candidates"
$packageA = Join-Path $candidateRoot "package-a-security-baseline"
$packageB = Join-Path $candidateRoot "package-b-superadmin-foundation"
$packageC = Join-Path $candidateRoot "package-c-founder-activation"
$rollback = Join-Path $candidateRoot "rollback"
@($packageA, $packageB, $packageC, $rollback, (Join-Path $docsRoot "evidence")) |
  ForEach-Object { [IO.Directory]::CreateDirectory($_) | Out-Null }

function Read-Utf8([string]$Path) {
  return [IO.File]::ReadAllText($Path, [Text.UTF8Encoding]::new($false))
}

function Write-Utf8([string]$Path, [string]$Content) {
  [IO.File]::WriteAllText($Path, $Content, [Text.UTF8Encoding]::new($false))
}

$s11 = Join-Path $RepositoryRoot "docs/v17-security-s1-1/candidates"
$canonical = Join-Path $RepositoryRoot "supabase-canonical/supabase/migrations"

$baseline = Read-Utf8 (Join-Path $s11 "20260909000100_security_baseline_alignment.sql")
$baseline = $baseline.Replace("V17 SECURITY S1.1", "V17 SECURITY S1.2")
$baseline = $baseline.Replace("REVOKE SELECT (password), UPDATE (password) ON TABLE public.profiles FROM anon, authenticated;", "-- Column-level password grants disappear with the guarded DROP COLUMN below.")
$baseline = $baseline.Replace("ALTER TABLE public.profiles DROP COLUMN password;", "ALTER TABLE public.profiles DROP COLUMN IF EXISTS password;")
$baseline = [regex]::Replace(
  $baseline,
  "  IF NOT EXISTS \(\s+SELECT 1 FROM information_schema\.columns\s+WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'password'\s+\) THEN\s+RAISE EXCEPTION 'S1_1_PROFILES_PASSWORD_DRIFT_REVIEW_REQUIRED';\s+END IF;",
  "  IF NOT EXISTS (`n    SELECT 1 FROM information_schema.columns`n    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'password'`n  ) AND COALESCE(obj_description('public.profiles'::regclass), '') NOT LIKE 'Display/profile metadata only.%' THEN`n    RAISE EXCEPTION 'S1_2_PROFILES_PASSWORD_STATE_UNPROVEN';`n  END IF;"
)
Write-Utf8 (Join-Path $packageA "20260909000100_security_baseline_alignment.sql") $baseline

$ordered = @(
  @("20260707003000_organizations_clients_rls.sql", "20260909000110_organizations_clients_rls.sql"),
  @("20260707004000_replace_29_hr_universal_policies.sql", "20260909000120_hr_scoped_rls.sql"),
  @("20260707005000_hr_rpc_v2.sql", "20260909000130_hr_rpc_v2.sql")
)
foreach ($pair in $ordered) {
  $sql = Read-Utf8 (Join-Path $canonical $pair[0])
  $sql = [regex]::Replace($sql, 'public\.is_platform_superadmin\(\)\s+OR\s+', '')
  $sql = [regex]::Replace($sql, '\s+OR public\.is_platform_superadmin\(\)', '')
  $sql = [regex]::Replace($sql, ',\s*CASE WHEN public\.is_platform_superadmin\(\) THEN ''platform_superadmin'' END', '')
  $sql = [regex]::Replace(
    $sql,
    'actor_role := CASE\s+WHEN public\.is_platform_superadmin\(\) THEN ''platform_superadmin''\s+ELSE public\.current_organization_role\(request_row\.organization_id\)\s+END;',
    'actor_role := public.current_organization_role(request_row.organization_id);'
  )
  $sql = [regex]::Replace($sql, '\s+AND NOT public\.is_platform_superadmin\(\)', '')
  if ($pair[0] -like '20260707004000*') {
    $policyDrops = [regex]::Matches($sql, 'CREATE POLICY ([a-zA-Z0-9_]+)\s+ON public\.([a-zA-Z0-9_]+)') |
      ForEach-Object { "DROP POLICY IF EXISTS $($_.Groups[1].Value) ON public.$($_.Groups[2].Value);" }
    $dropBlock = ($policyDrops -join "`n") + "`n`n"
    $sql = ([regex]'CREATE POLICY ').Replace($sql, ($dropBlock + 'CREATE POLICY '), 1)
  }
  if ($sql -match 'is_platform_superadmin') {
    throw "Package A still contains a Platform Superadmin business-data bypass in $($pair[0])."
  }
  $header = "-- S1.2 derived candidate: historical $($pair[0]) with Platform Superadmin bypass removed.`r`n" +
    "-- Superadmin remains subject to organization membership, explicit ACL/ABAC and RLS.`r`n"
  Write-Utf8 (Join-Path $packageA $pair[1]) ($header + $sql)
}

$foundation = Read-Utf8 (Join-Path $s11 "20260909000200_superadmin_foundation.sql")
$foundation = $foundation.Replace("V17 SUPERADMIN FOUNDATION S1.1", "V17 SUPERADMIN FOUNDATION S1.2")
$foundation = [regex]::Replace(
  $foundation,
  '  approved_by uuid NOT NULL REFERENCES auth\.users\(id\) ON DELETE RESTRICT,',
  "  approved_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,`n  governance_context text NOT NULL DEFAULT 'distinct_approver',`n  t0_reference text NOT NULL,"
)
$foundation = [regex]::Replace(
  $foundation,
  '  CONSTRAINT platform_superadmins_distinct_approver_check\r?\n    CHECK \(approved_by <> user_id\),',
  "  CONSTRAINT platform_superadmins_approval_context_check CHECK (`n    (approved_by <> user_id AND governance_context = 'distinct_approver')`n    OR (approved_by = user_id AND governance_context = 'dev_founder_self_approval')`n  ),`n  CONSTRAINT platform_superadmins_t0_reference_check`n    CHECK (length(btrim(t0_reference)) >= 8),"
)
$foundation = [regex]::Replace(
  $foundation,
  "      'approved_by', source_row\.approved_by,",
  "      'approved_by', source_row.approved_by,`n      'governance_context', source_row.governance_context,`n      't0_reference', source_row.t0_reference,"
)
if ($foundation -notmatch 'dev_founder_self_approval' -or $foundation -notmatch 't0_reference') {
  throw "Package B governance transformation failed."
}
Write-Utf8 (Join-Path $packageB "20260909000200_superadmin_foundation.sql") $foundation

$manifest = @'
# Candidate package manifest

Generated locally by `scripts/prepare-v17-security-s1-2.ps1`.

- Package A: baseline hardening plus tenant-scoped forms of historical 03000-05000. It contains no Platform Superadmin business-data bypass.
- Package B: registry, immutable authorization audit, lifecycle enforcement and `is_platform_superadmin()` only. It permits the approved development-only self-approval context while preserving the production distinct-approver rule.
- Package C: parameterized operator DML only; never part of the migration chain.
- Rollback: provenance-bound recovery and forward-fix guidance.

All files are candidates. No script in this directory links to or writes the remote project.
'@
Write-Utf8 (Join-Path $candidateRoot "README.md") $manifest

Write-Output "Prepared S1.2 candidate directories under $candidateRoot"
