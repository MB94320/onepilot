param([switch]$ScopedNavigation,[switch]$ProjectApproval,[switch]$PlanningObjectOffers,[switch]$PlanningDeleteBoundary,[switch]$ExternalPlanning,[switch]$Multirole,[switch]$ObjectOptions,[switch]$ProjectRoles,[switch]$AdditionalRoles,[switch]$PlanningSubmodule,[switch]$PlanningReadContext,[switch]$LicenceWindow,[switch]$LicenceCapacity,[switch]$LicenceLifecycle,[switch]$LicenceSyntheticCompany,[switch]$LicenceCustomOffers,[switch]$PlatformAuditCoverage,[switch]$InvitationPartialBoundary,[switch]$LicenceFeatureBundle,[switch]$PilotageSelfService,[switch]$ProjectResponsibilityProfiles,[switch]$NarrowerWindow,[switch]$LicencePermanentOffer,[switch]$ProjectGovernanceDelegation,[switch]$TenantSubmodule,[switch]$ProjectStaffingSubmodule,[switch]$ExactAuthority,[switch]$PublishedOrderDelegation,[switch]$DelegationPause,[switch]$ProjectRoleGovernanceAuthority,[switch]$ProjectRoleLinkedGovernanceExtension,[switch]$ProjectDirectorGovernance,[switch]$ProjectBusinessObjects,[switch]$LicenceCompanyProvenance,[switch]$ProjectAbsences,[switch]$GedAudience)

$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSCommandPath
$stage=Join-Path ([IO.Path]::GetTempPath()) ('p6-admin-delegation-'+[guid]::NewGuid().ToString('N'))
$container='p6one-admin-delegation-'+[guid]::NewGuid().ToString('N')
$utf=[System.Text.UTF8Encoding]::new($false)
$started=$false
$ProjectRoleLinkedGovernanceExtension=$ProjectRoleLinkedGovernanceExtension -or $ProjectDirectorGovernance
$ProjectRoleGovernanceAuthority=$ProjectRoleGovernanceAuthority -or $ProjectRoleLinkedGovernanceExtension
$ProjectBusinessObjects=$ProjectBusinessObjects -or $ProjectAbsences -or $GedAudience
$PublishedOrderDelegation=$PublishedOrderDelegation -or $DelegationPause -or $ProjectRoleGovernanceAuthority -or $ProjectBusinessObjects
$ExactAuthority=$ExactAuthority -or $PublishedOrderDelegation
$ProjectStaffingSubmodule=$ProjectStaffingSubmodule -or $ExactAuthority
$TenantSubmodule=$TenantSubmodule -or $ProjectStaffingSubmodule
$ProjectGovernanceDelegation=$ProjectGovernanceDelegation -or $TenantSubmodule
$NarrowerWindow=$NarrowerWindow -or $ProjectGovernanceDelegation
$PilotageSelfService=$PilotageSelfService -or $NarrowerWindow
$ProjectApproval=$ProjectApproval -or $PlanningObjectOffers -or $PilotageSelfService
$AdditionalRoles=$AdditionalRoles -or $ProjectResponsibilityProfiles
$ExternalPlanning=$ExternalPlanning -or $ProjectApproval -or $ScopedNavigation
$PlanningReadContext=$PlanningReadContext -or $ExternalPlanning
$LicencePermanentOffer=$LicencePermanentOffer -or $LicenceCompanyProvenance
$LicenceFeatureBundle=$LicenceFeatureBundle -or $LicencePermanentOffer
$LicenceCustomOffers=$LicenceCustomOffers -or $LicenceFeatureBundle
$LicenceSyntheticCompany=$LicenceSyntheticCompany -or $LicenceCustomOffers
$LicenceLifecycle=$LicenceLifecycle -or $PlatformAuditCoverage -or $LicenceSyntheticCompany
$LicenceCapacity=$LicenceCapacity -or $LicenceLifecycle
$LicenceWindow=$LicenceWindow -or $LicenceCapacity -or $Multirole
try {
  New-Item -ItemType Directory -Path $stage | Out-Null
  $fixture=[IO.File]::ReadAllText((Join-Path $root 'founder-v51-canonical-authority.test.pg.sql'))
  $anchor='\ir founder-v51-canonical-authority.sql'
  $split=$fixture.IndexOf($anchor)
  if($split -lt 0){throw 'Missing reviewed V5.1 fixture anchor'}
  [IO.File]::WriteAllText((Join-Path $stage 'baseline.sql'),$fixture.Substring(0,$split),$utf)
  $founder=[regex]::Match([IO.File]::ReadAllText((Join-Path $root 'founder-tenant-admin-authority.sql')),
    '(?s)CREATE FUNCTION p6one_verified_tenant_admin\.founder_role\(.*?\$authority\$;')
  $member=[regex]::Match([IO.File]::ReadAllText((Join-Path $root 'admin-tenant-membership-lifecycle.sql')),
    '(?s)CREATE FUNCTION p6one_admin_membership\.require_authority\(.*?\$authority\$;')
  if(!$founder.Success -or !$member.Success){throw 'Missing reviewed Administration authority definitions'}
  [IO.File]::WriteAllText((Join-Path $stage 'authority.sql'),
    ('CREATE SCHEMA p6one_admin_membership;'+[char]10+$founder.Value+[char]10+$member.Value+[char]10),$utf)
  $sqlFiles=@('founder-v51-canonical-authority.sql','admin-access-delegation.sql',
    'admin-access-delegation.test.pg.sql','admin-access-delegation-rollback.sql',
    'admin-canonical-audit-truncate-acl.sql','admin-canonical-audit-truncate-acl-rollback.sql')
  if($ObjectOptions -or $ProjectRoles){
    $sqlFiles+=@('admin-access-delegation-object-options.sql','admin-access-delegation-object-options-rollback.sql',
      'admin-access-delegation-object-options.test.pg.sql')
  }
  if($ProjectRoles){
    $sqlFiles+=@('admin-project-role-assignments.sql','admin-project-role-assignments-rollback.sql',
      'admin-project-role-assignments.test.pg.sql')
  }
  if($AdditionalRoles -or $LicenceWindow){
    $sqlFiles+=@('admin-additional-project-role-assignments.sql','admin-additional-project-role-assignments-rollback.sql',
      'admin-additional-project-role-assignments.test.pg.sql')
  }
  if($LicenceWindow){
    $sqlFiles+=@('founder-v52-internal-feature-catalog.sql','founder-v52-internal-feature-catalog-rollback.sql',
      'admin-licence-subscription-window.sql','admin-licence-subscription-window-rollback.sql',
      'admin-licence-subscription-window-adm07.test.pg.sql')
  }
  if($LicenceCapacity){
    $sqlFiles+=@('admin-licence-manual-assignment.sql','admin-licence-manual-assignment-rollback.sql',
      'admin-licence-manual-assignment.test.pg.sql','admin-licence-manual-capacity.sql',
      'admin-licence-manual-capacity-rollback.sql','admin-licence-manual-capacity.test.pg.sql')
  }
  if($LicenceLifecycle){
    $sqlFiles+=@('admin-licence-manual-lifecycle.sql','admin-licence-manual-lifecycle-rollback.sql',
      'admin-licence-manual-lifecycle.test.pg.sql')
  }
  if($LicenceSyntheticCompany){
    $sqlFiles+=@('admin-platform-organization-create.sql','admin-platform-organization-create-rollback.sql',
      'admin-licence-synthetic-company-scope.sql','admin-licence-synthetic-company-scope-rollback.sql',
      'admin-licence-synthetic-company-scope.test.pg.sql')
  }
  if($LicenceCustomOffers){
    $sqlFiles+=@('admin-licence-custom-offers.sql','admin-licence-custom-offers-rollback.sql',
      'admin-licence-custom-offers.test.pg.sql')
  }
  if($PlanningSubmodule){
    $sqlFiles+=@('admin-planning-project-delegation.sql','admin-planning-project-delegation-rollback.sql',
      'admin-planning-project-delegation.test.pg.sql')
  }
  if($LicenceFeatureBundle){
    $sqlFiles+=@('admin-licence-custom-feature-bundle.sql','admin-licence-custom-feature-bundle-rollback.sql',
      'admin-licence-custom-feature-bundle.test.pg.sql','quality-commercial-feature-guard.fixture.sql')
  }
  if($LicencePermanentOffer){
    $sqlFiles+=@('admin-licence-manual-permanent-offer.sql','admin-licence-manual-permanent-offer-rollback.sql',
      'admin-licence-manual-permanent-offer.test.pg.sql')
  }
  if($PlanningReadContext){
    $sqlFiles+=@('admin-planning-project-delegation.sql','admin-planning-read-context.sql','admin-planning-read-context-rollback.sql',
      'admin-planning-read-context.test.pg.sql') | Where-Object { $_ -notin $sqlFiles }
  }
  if($PlatformAuditCoverage){
    $sqlFiles+=@('admin-platform-audit.sql','admin-platform-audit-rollback.sql',
      'admin-platform-audit-role-licence-coverage.sql','admin-platform-audit-role-licence-coverage-rollback.sql',
      'admin-platform-audit-role-licence-coverage.test.pg.sql')
  }
  if($Multirole){$sqlFiles+=@('admin-adm20-multirole.test.pg.sql')}
  if($InvitationPartialBoundary){$sqlFiles+=@('admin-tenant-invitation-partial-boundary.test.pg.sql')}
  if($ExternalPlanning){
    $sqlFiles+=@('admin-planning-external-read.sql','admin-planning-external-read-rollback.sql',
      'admin-planning-external-read.test.pg.sql')
  }
  if($PlanningDeleteBoundary){
    $sqlFiles+=@('project-wbs-delete-boundary.sql','project-wbs-delete-boundary-rollback.sql',
      'project-wbs-delete-boundary.test.pg.sql','project-wbs-before-delete.fixture.sql')
    $repo=[IO.Path]::GetFullPath((Join-Path $root '../../..'))
    $command=[IO.File]::ReadAllText((Join-Path $repo 'supabase/migrations/20261019163540_p6one_wbs_task_dependency_transaction.sql'))
    $scoped=[IO.File]::ReadAllText((Join-Path $repo 'supabase/migrations/20261121154700_p6one_scoped_wbs_planning.sql'))
    $edit=[regex]::Match($scoped,'(?s)DO \$existing_edit\$.*?\$existing_edit\$;')
    if(!$edit.Success){throw 'Missing deployed WBS source transformation'}
    [IO.File]::WriteAllText((Join-Path $stage 'project-wbs-before-delete.fixture.sql'),$command.Replace("`r`n","`n")+"`n"+$edit.Value.Replace("`r`n","`n"),$utf)
  }
  if($ProjectApproval){
    $sqlFiles+=@('admin-access-delegation-project-approve.sql','admin-access-delegation-project-approve-rollback.sql',
      'admin-access-delegation-project-approve.test.pg.sql','admin-additional-project-role-assignments.sql',
      'admin-additional-project-role-assignments-rollback.sql','founder-v52-internal-feature-catalog.sql',
      'admin-licence-subscription-window.sql','admin-licence-subscription-window-rollback.sql',
      'admin-access-delegation-object-options.sql','admin-access-delegation-object-options-rollback.sql') |
      Where-Object { $_ -notin $sqlFiles }
  }
  if($ScopedNavigation){
    $sqlFiles+=@('admin-scoped-navigation.sql','admin-scoped-navigation-rollback.sql','admin-scoped-navigation.test.pg.sql')
  }
  if($PlanningObjectOffers){
    $sqlFiles+=@('admin-access-delegation-planning-object-offers.sql','admin-access-delegation-planning-object-offers-rollback.sql',
      'admin-access-delegation-planning-object-offers.test.pg.sql')
  }
  if($PilotageSelfService){
    $sqlFiles+=@('pilotage-access-registry-self-service.sql','pilotage-access-registry-self-service-rollback.sql',
      'admin-access-delegation-pilotage-self-service.sql','admin-access-delegation-pilotage-self-service-rollback.sql',
      'admin-access-delegation-pilotage-self-service.test.pg.sql',
      'admin-access-delegation-planning-object-offers.sql','admin-access-delegation-planning-object-offers-rollback.sql') |
      Where-Object { $_ -notin $sqlFiles }
  }
  if($ProjectResponsibilityProfiles){
    $sqlFiles+=@('admin-project-responsibility-profiles.sql','admin-project-responsibility-profiles-rollback.sql',
      'admin-project-responsibility-profiles.test.pg.sql')
  }
  if($NarrowerWindow){
    $sqlFiles+=@('admin-access-delegation-narrower-window.sql','admin-access-delegation-narrower-window-rollback.sql',
      'admin-access-delegation-narrower-window.test.pg.sql')
  }
  if($ProjectGovernanceDelegation){
    $sqlFiles+=@('admin-access-delegation-project-governance.sql','admin-access-delegation-project-governance-rollback.sql',
      'admin-access-delegation-project-governance.test.pg.sql','project-governance-people-scope.sql')
  }
  foreach($file in $sqlFiles){
    if($file -in @('project-wbs-before-delete.fixture.sql')){continue}
    Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
  }
  if($TenantSubmodule){
    $files=@('admin-access-delegation-tenant-submodule.sql',
      'admin-access-delegation-tenant-submodule-rollback.sql','admin-access-delegation-tenant-submodule.test.pg.sql')
    foreach($file in $files){
      Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
      $sqlFiles+=$file
    }
    $path=Join-Path $stage 'admin-access-delegation-project-governance.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $anchor='\ir admin-access-delegation-project-governance-rollback.sql'
    if(!$source.Contains($anchor)){throw 'Missing the live-equivalent project governance rollback anchor'}
    [IO.File]::WriteAllText($path,$source.Replace($anchor,('\ir admin-access-delegation-tenant-submodule.test.pg.sql'+[char]10+$anchor)),$utf)
  }
  if($ProjectStaffingSubmodule){
    $files=@('admin-access-delegation-project-staffing.sql','admin-access-delegation-project-staffing-rollback.sql',
      'admin-access-delegation-project-staffing.test.pg.sql')
    foreach($file in $files){
      Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
      $sqlFiles+=$file
    }
    $path=Join-Path $stage 'admin-access-delegation-tenant-submodule.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $anchor='\ir admin-access-delegation-tenant-submodule-rollback.sql'
    if(!$source.Contains($anchor)){throw 'Missing the live-equivalent tenant submodule rollback anchor'}
    [IO.File]::WriteAllText($path,$source.Replace($anchor,('\ir admin-access-delegation-project-staffing.test.pg.sql'+[char]10+$anchor)),$utf)
    $file='project-staffing-capacity-before.fixture.sql'
    Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
    $sqlFiles+=$file
  }
  if($ExactAuthority){
    $files=@('admin-access-delegation-exact-authority.sql','admin-access-delegation-exact-authority-rollback.sql',
      'admin-access-delegation-exact-authority.test.pg.sql',
      'admin-tenant-invitation-module-veto.sql','admin-tenant-invitation-module-veto-rollback.sql')
    foreach($file in $files){
      Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
      $sqlFiles+=$file
    }
    $path=Join-Path $stage 'admin-access-delegation-project-staffing.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $anchor='\ir admin-access-delegation-project-staffing-rollback.sql'
    if(!$source.Contains($anchor)){throw 'Missing the live-equivalent project staffing rollback anchor'}
    [IO.File]::WriteAllText($path,$source.Replace($anchor,('\ir admin-access-delegation-exact-authority.test.pg.sql'+[char]10+$anchor)),$utf)
  }
  if($PublishedOrderDelegation){
    $files=@('admin-access-delegation-published-order.sql','admin-access-delegation-published-order-rollback.sql','admin-access-delegation-published-order.test.pg.sql')
    foreach($file in $files){
      Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
      $sqlFiles+=$file
    }
    $projection=[IO.File]::ReadAllText((Join-Path $root 'commerce-order-object-consultation.sql')).Replace(([string][char]13),'')
    $projection=[regex]::Match($projection,'(?s)CREATE FUNCTION p6one_delivery\.order_consultation\(.*?(?=NOTIFY pgrst)')
    if(!$projection.Success){throw 'Missing the existing published projection definitions'}
    $file='published-order-delegation-projection.fixture.sql'
    [IO.File]::WriteAllText((Join-Path $stage $file),$projection.Value,$utf)
    $sqlFiles+=$file
    $path=Join-Path $stage 'admin-access-delegation-exact-authority.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $anchor='\ir admin-access-delegation-exact-authority-rollback.sql'
    if(!$source.Contains($anchor)){throw 'Missing the verified resolver rollback anchor'}
    [IO.File]::WriteAllText($path,$source.Replace($anchor,('\ir admin-access-delegation-published-order.test.pg.sql'+[char]10+$anchor)),$utf)
  }
  if($DelegationPause){
    $files=@('admin-access-delegation-pause.sql','admin-access-delegation-pause-rollback.sql','admin-access-delegation-pause.test.pg.sql')
    foreach($file in $files){
      Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
      $sqlFiles+=$file
    }
    $path=Join-Path $stage 'admin-access-delegation-published-order.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $anchor='\ir admin-access-delegation-published-order-rollback.sql'
    if(!$source.Contains($anchor)){throw 'Missing the published order delegation rollback anchor'}
    [IO.File]::WriteAllText($path,$source.Replace($anchor,('\ir admin-access-delegation-pause.test.pg.sql'+[char]10+$anchor)),$utf)
  }
  if($ProjectRoleGovernanceAuthority){
    $files=@('admin-access-delegation-pause.sql','admin-access-delegation-pause-rollback.sql',
      'admin-project-responsibility-profiles.sql','admin-project-responsibility-profiles-rollback.sql',
      'admin-project-role-governance-authority.sql','admin-project-role-governance-authority-rollback.sql',
      'admin-project-role-governance-authority.test.pg.sql') | Where-Object { $_ -notin $sqlFiles }
    foreach($file in $files){
      Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
      $sqlFiles+=$file
    }
    $path=Join-Path $stage 'admin-access-delegation-published-order.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $anchor='\ir admin-access-delegation-published-order-rollback.sql'
    if(!$source.Contains($anchor)){throw 'Missing the published order delegation rollback anchor'}
    [IO.File]::WriteAllText($path,$source.Replace($anchor,('\ir admin-project-role-governance-authority.test.pg.sql'+[char]10+$anchor)),$utf)
  }
  if($ProjectRoleLinkedGovernanceExtension){
    $files=@('admin-project-role-linked-governance-extension.sql','admin-project-role-linked-governance-extension-rollback.sql',
      'admin-project-role-linked-governance-extension.test.pg.sql')
    foreach($file in $files){Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file);$sqlFiles+=$file}
    $path=Join-Path $stage 'admin-project-role-governance-authority.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $anchor=" AS linked_grant \gset"
    if(!$source.Contains($anchor)){throw 'Missing the linked governance assignment anchor'}
    [IO.File]::WriteAllText($path,$source.Replace($anchor,($anchor+[char]10+'\ir admin-project-role-linked-governance-extension.test.pg.sql')),$utf)
  }
  if($ProjectDirectorGovernance){
    $files=@('admin-project-director-governance.sql','admin-project-director-governance-rollback.sql','admin-project-director-governance.test.pg.sql')
    foreach($file in $files){Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file);$sqlFiles+=$file}
    $path=Join-Path $stage 'admin-project-role-linked-governance-extension.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $anchor='\ir admin-project-role-linked-governance-extension-rollback.sql'
    if(!$source.Contains($anchor)){throw 'Missing the linked governance rollback anchor'}
    [IO.File]::WriteAllText($path,$source.Replace($anchor,('\ir admin-project-director-governance.test.pg.sql'+[char]10+$anchor)),$utf)
  }
  if($ExternalPlanning){
    $planningFixture=Join-Path $stage 'admin-planning-read-context.test.pg.sql'
    $planningSql=[IO.File]::ReadAllText($planningFixture)
    $planningAnchor='\ir admin-planning-read-context-rollback.sql'
    if(!$planningSql.Contains($planningAnchor)){throw 'Missing WBS context rollback'}
    [IO.File]::WriteAllText($planningFixture,$planningSql.Replace($planningAnchor,
      ('\ir admin-planning-external-read.test.pg.sql' + [char]10 + $planningAnchor)),$utf)
  }
  if($ScopedNavigation){
    $path=Join-Path $stage 'admin-planning-external-read.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $anchor="SET fixture.aal='aal1';"
    if(!$source.Contains($anchor)){throw 'Missing verified scoped planning session hook'}
    [IO.File]::WriteAllText($path,$source.Replace($anchor,('\ir admin-scoped-navigation.test.pg.sql'+[char]10+$anchor)),$utf)
  }
  if($ProjectApproval){
    $path=Join-Path $stage 'admin-planning-external-read.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $anchor='\ir admin-planning-external-read-rollback.sql'
    if(!$source.Contains($anchor)){throw 'Missing WBS source approval hook'}
    [IO.File]::WriteAllText($path,$source.Replace($anchor,('\ir admin-access-delegation-project-approve.test.pg.sql'+[char]10+$anchor)),$utf)
  }
  if($PlanningObjectOffers){
    $path=Join-Path $stage 'admin-access-delegation-project-approve.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $anchor='\ir admin-access-delegation-project-approve-rollback.sql'
    if(!$source.Contains($anchor)){throw 'Missing verified project delegation rollback anchor'}
    [IO.File]::WriteAllText($path,$source.Replace($anchor,('\ir admin-access-delegation-planning-object-offers.test.pg.sql'+[char]10+$anchor)),$utf)
  }
  if($PilotageSelfService){
    $path=Join-Path $stage 'admin-access-delegation-project-approve.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $anchor='\ir admin-access-delegation-project-approve-rollback.sql'
    if(!$source.Contains($anchor)){throw 'Missing verified project delegation rollback anchor'}
    [IO.File]::WriteAllText($path,$source.Replace($anchor,('\ir admin-access-delegation-pilotage-self-service.test.pg.sql'+[char]10+$anchor)),$utf)
  }
  if($NarrowerWindow){
    $path=Join-Path $stage 'admin-access-delegation-pilotage-self-service.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $anchor='\ir admin-access-delegation-pilotage-self-service-rollback.sql'
    if(!$source.Contains($anchor)){throw 'Missing active delegation authority fixture'}
    [IO.File]::WriteAllText($path,$source.Replace($anchor,('\ir admin-access-delegation-narrower-window.test.pg.sql'+[char]10+$anchor)),$utf)
  }
  if($ProjectGovernanceDelegation){
    $path=Join-Path $stage 'admin-access-delegation-narrower-window.test.pg.sql'
    $source=[IO.File]::ReadAllText($path)
    $anchor='\ir admin-access-delegation-narrower-window-rollback.sql'
    if(!$source.Contains($anchor)){throw 'Missing the live-equivalent delegation baseline'}
    [IO.File]::WriteAllText($path,$source.Replace($anchor,('\ir admin-access-delegation-project-governance.test.pg.sql'+[char]10+$anchor)),$utf)
    $repo=[IO.Path]::GetFullPath((Join-Path $root '../../..'))
    $fixtures=[ordered]@{
      'project-governance-foundation.fixture.sql'='20261012152918_p6one_project_governance_records.sql'
      'project-governance-closeout.fixture.sql'='20261013210602_p6one_project_closeout_status_projection.sql'
    }
    foreach($entry in $fixtures.GetEnumerator()){
      Copy-Item -LiteralPath (Join-Path $repo ('supabase/migrations/'+$entry.Value)) -Destination (Join-Path $stage $entry.Key)
      $sqlFiles+=$entry.Key
    }
    $delivery=[IO.File]::ReadAllText((Join-Path $root 'P6ONE_V18_LOT6B_CANDIDATE.sql')).Replace("`r`n","`n")
    $guards=[regex]::Matches($delivery,'(?s)CREATE FUNCTION p6one_delivery\.(?:guard|target_guard|lock_target)\(.*?\$\$;')
    $invite=[IO.File]::ReadAllText((Join-Path $root 'admin-tenant-invitation-module-ceiling.sql')).Replace("`r`n","`n")
    $ceiling=[regex]::Match($invite,'(?s)CREATE FUNCTION p6one_admin_invite_claim\.module_excluded\(.*?\$fn\$;')
    if($guards.Count -ne 3 -or !$ceiling.Success){throw 'Missing reviewed project or invitation guard'}
    $deps='project-governance-delegation-deps.fixture.sql'
    [IO.File]::WriteAllText((Join-Path $stage $deps),(($guards.Value -join "`n")+"`n"+$ceiling.Value),$utf)
    $sqlFiles+=$deps
  }
  if($LicenceWindow){
    $roleFixture=Join-Path $stage 'admin-additional-project-role-assignments.test.pg.sql'
    $roleSql=[IO.File]::ReadAllText($roleFixture)
    $licenseAnchor="SET fixture.aal='aal1';" + [Environment]::NewLine + "SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_project_visible),'recipient requires AAL2');"
    if(!$roleSql.Contains($licenseAnchor)){
      $licenseAnchor=$licenseAnchor.Replace("`r`n","`n")
    }
    if(!$roleSql.Contains($licenseAnchor)){throw 'Missing active ADM-07 beneficiary anchor'}
    [IO.File]::WriteAllText($roleFixture,$roleSql.Replace($licenseAnchor,
      ('\ir admin-licence-subscription-window-adm07.test.pg.sql' + [char]10 + $licenseAnchor)),$utf)
  }
  if($Multirole){
    $windowFixture=Join-Path $stage 'admin-licence-subscription-window-adm07.test.pg.sql'
    $windowSql=[IO.File]::ReadAllText($windowFixture)
    $windowAnchor='\ir admin-licence-subscription-window-rollback.sql'
    if(!$windowSql.Contains($windowAnchor)){throw 'Missing active licence window for ADM-20'}
    [IO.File]::WriteAllText($windowFixture,$windowSql.Replace($windowAnchor,
      ('\ir admin-adm20-multirole.test.pg.sql' + [char]10 + $windowAnchor)),$utf)
  }
  if($LicenceCapacity){
    $repo=[IO.Path]::GetFullPath((Join-Path $root '../../..'))
    $lot1=[IO.File]::ReadAllText((Join-Path $repo 'supabase/migrations/20260930000200_p6one_v18_lot1_canonical_core.sql'))
    $seatView=[regex]::Match($lot1,'(?s)CREATE VIEW public\.canonical_tenant_seats WITH .*?GROUP BY o\.id,p\.code,v\.included_seats;')
    if(!$seatView.Success){throw 'Missing the reviewed canonical seat projection'}
    [IO.File]::WriteAllText((Join-Path $stage 'canonical-tenant-seats.fixture.sql'),$seatView.Value,$utf)
    $sqlFiles+=@('canonical-tenant-seats.fixture.sql')
    $manualFixture=Join-Path $stage 'admin-licence-manual-assignment.test.pg.sql'
    $manualSql=[IO.File]::ReadAllText($manualFixture)
    $manualAnchor='\ir admin-licence-manual-assignment-rollback.sql'
    if(!$manualSql.Contains($manualAnchor)){throw 'Missing active manual assignment anchor'}
    [IO.File]::WriteAllText($manualFixture,$manualSql.Replace($manualAnchor,
      ('\ir admin-licence-manual-capacity.test.pg.sql' + [char]10 + $manualAnchor)),$utf)
    $windowFixture=Join-Path $stage 'admin-licence-subscription-window-adm07.test.pg.sql'
    $windowSql=[IO.File]::ReadAllText($windowFixture)
    $windowAnchor='\ir admin-licence-subscription-window-rollback.sql'
    $manualChain=@'
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
\ir admin-licence-manual-assignment.test.pg.sql
SET fixture.uid = '20000000-0000-4000-8000-000000000057';
SET fixture.session = '30000000-0000-4000-8000-000000000057';
'@
    if(!$windowSql.Contains($windowAnchor)){throw 'Missing active licence window anchor'}
    [IO.File]::WriteAllText($windowFixture,$windowSql.Replace($windowAnchor,
      ($manualChain + [char]10 + $windowAnchor)),$utf)
  }
  if($LicenceLifecycle){
    $capacityFixture=Join-Path $stage 'admin-licence-manual-capacity.test.pg.sql'
    $capacitySql=[IO.File]::ReadAllText($capacityFixture)
    $capacityAnchor='\ir admin-licence-manual-capacity-rollback.sql'
    if(!$capacitySql.Contains($capacityAnchor)){throw 'Missing active manual capacity anchor'}
    [IO.File]::WriteAllText($capacityFixture,$capacitySql.Replace($capacityAnchor,
      ('\ir admin-licence-manual-lifecycle.test.pg.sql' + [char]10 + $capacityAnchor)),$utf)
  }
  if($LicenceSyntheticCompany){
    $lifecycleFixture=Join-Path $stage 'admin-licence-manual-lifecycle.test.pg.sql'
    $lifecycleSql=[IO.File]::ReadAllText($lifecycleFixture)
    $lifecycleAnchor='\ir admin-licence-manual-lifecycle-rollback.sql'
    if(!$lifecycleSql.Contains($lifecycleAnchor)){throw 'Missing the active lifecycle for synthetic company licence'}
    [IO.File]::WriteAllText($lifecycleFixture,$lifecycleSql.Replace($lifecycleAnchor,
      ('\ir admin-licence-synthetic-company-scope.test.pg.sql' + [char]10 + $lifecycleAnchor)),$utf)
  }
  if($LicenceCustomOffers){
    $companyFixture=Join-Path $stage 'admin-licence-synthetic-company-scope.test.pg.sql'
    $companySql=[IO.File]::ReadAllText($companyFixture)
    $companyAnchor='\ir admin-licence-synthetic-company-scope-rollback.sql'
    if(!$companySql.Contains($companyAnchor)){throw 'Missing the active synthetic company licence baseline'}
    [IO.File]::WriteAllText($companyFixture,$companySql.Replace($companyAnchor,
      ('\ir admin-licence-custom-offers.test.pg.sql' + [char]10 + $companyAnchor)),$utf)
  }
  if($LicenceFeatureBundle){
    $offerFixture=Join-Path $stage 'admin-licence-custom-offers.test.pg.sql'
    $offerSql=[IO.File]::ReadAllText($offerFixture)
    $offerAnchor='\ir admin-licence-custom-offers-rollback.sql'
    if(!$offerSql.Contains($offerAnchor)){throw 'Missing the active custom offer baseline'}
    [IO.File]::WriteAllText($offerFixture,$offerSql.Replace($offerAnchor,
      ('\ir admin-licence-custom-feature-bundle.test.pg.sql' + [char]10 + $offerAnchor)),$utf)
  }
  if($LicencePermanentOffer){
    $fixture=Join-Path $stage 'admin-licence-custom-feature-bundle.test.pg.sql'
    $sql=[IO.File]::ReadAllText($fixture)
    $anchor='\ir admin-licence-custom-feature-bundle-rollback.sql'
    if(!$sql.Contains($anchor)){throw 'Missing the permanent licence assignment baseline'}
    [IO.File]::WriteAllText($fixture,$sql.Replace($anchor,
      ('\ir admin-licence-manual-permanent-offer.test.pg.sql' + [char]10 + $anchor)),$utf)
  }
  if($LicenceCompanyProvenance){
    $files=@('admin-licence-company-provenance.sql','admin-licence-company-provenance-rollback.sql',
      'admin-licence-company-provenance.test.pg.sql')
    foreach($file in $files){Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file);$sqlFiles+=$file}
    $active=[IO.File]::ReadAllText((Join-Path $root 'admin-platform-company-support-provenance.sql'))
    $guards=[regex]::Matches($active,'(?s)CREATE(?: OR REPLACE)? FUNCTION p6one_admin_organization_designation\.(?:synthetic_company_creator|governed_company)\(.*?\$fn\$;')
    if($guards.Count -ne 2){throw 'Missing the active canonical company provenance guards'}
    $guardFixture='admin-licence-company-provenance-guard.fixture.sql'
    [IO.File]::WriteAllText((Join-Path $stage $guardFixture),
      ('CREATE SCHEMA p6one_admin_organization_designation;' + [char]10 + ($guards.Value -join "`n")),$utf)
    $sqlFiles+=$guardFixture
    $fixture=Join-Path $stage 'admin-licence-manual-permanent-offer.test.pg.sql'
    $sql=[IO.File]::ReadAllText($fixture)
    $anchor='\ir admin-licence-manual-permanent-offer-rollback.sql'
    if(!$sql.Contains($anchor)){throw 'Missing the reviewed manual offer rollback'}
    [IO.File]::WriteAllText($fixture,$sql.Replace($anchor,
      ('\ir admin-licence-company-provenance.test.pg.sql' + [char]10 + $anchor)),$utf)
  }
  if($PlatformAuditCoverage){
    $roleFixture=Join-Path $stage 'admin-additional-project-role-assignments.test.pg.sql'
    $roleSql=[IO.File]::ReadAllText($roleFixture)
    $roleAnchor='\ir admin-additional-project-role-assignments-rollback.sql'
    if(!$roleSql.Contains($roleAnchor)){throw 'Missing audited role command chain'}
    [IO.File]::WriteAllText($roleFixture,$roleSql.Replace($roleAnchor,
      ('\ir admin-platform-audit-role-licence-coverage.test.pg.sql' + [char]10 + $roleAnchor)),$utf)
  }
  if($ProjectBusinessObjects){
    $files=@('admin-access-delegation-pause.sql','admin-access-delegation-pause-rollback.sql',
      'admin-scoped-navigation.sql','admin-scoped-navigation-rollback.sql',
      'admin-access-delegation-external-staffing-v2.sql','admin-access-delegation-external-staffing-v2-rollback.sql',
      'admin-access-delegation-external-staffing-v2.test.pg.sql',
      'admin-access-delegation-exact-object.sql','admin-access-delegation-exact-object-rollback.sql','admin-access-delegation-exact-object.test.pg.sql',
      'admin-access-delegation-independent-staffing.sql','admin-access-delegation-independent-staffing-rollback.sql',
      'admin-access-delegation-independent-staffing.test.pg.sql',
      'admin-access-delegation-third-party.sql','admin-access-delegation-third-party-rollback.sql','admin-access-delegation-third-party.test.pg.sql',
      'admin-access-delegation-project-objects.sql','admin-access-delegation-project-objects-rollback.sql',
      'admin-access-delegation-project-objects.test.pg.sql')
    foreach($file in $files){
      Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
      $sqlFiles+=$file
    }
    $fixtures=@(
      @{name='admin-access-delegation-published-order.test.pg.sql'; anchor='admin-access-delegation-published-order-rollback.sql'
        before=@('admin-access-delegation-external-staffing-v2.test.pg.sql');after=@()},
      @{name='admin-access-delegation-external-staffing-v2.test.pg.sql';anchor='admin-access-delegation-external-staffing-v2.sql'
        before=@();after=@('admin-access-delegation-exact-object.test.pg.sql','admin-access-delegation-independent-staffing.sql',
          'admin-access-delegation-third-party.test.pg.sql','admin-access-delegation-independent-staffing-rollback.sql')},
      @{name='admin-access-delegation-external-staffing-v2.test.pg.sql';anchor='admin-access-delegation-external-staffing-v2-rollback.sql'
        before=@('admin-access-delegation-independent-staffing.test.pg.sql','admin-access-delegation-exact-object-rollback.sql');after=@()},
      @{name='admin-access-delegation-third-party.test.pg.sql';anchor='admin-access-delegation-third-party-rollback.sql'
        before=@('admin-access-delegation-project-objects.test.pg.sql');after=@()}
    )
    foreach($fixture in $fixtures){
      $path=Join-Path $stage $fixture.name
      $source=[IO.File]::ReadAllText($path)
      $anchor='\ir '+$fixture.anchor
      if(!$source.Contains($anchor)){throw ('Missing project-object baseline '+$fixture.anchor)}
      $replacement=@($fixture.before)+@($fixture.anchor)+@($fixture.after) |
        ForEach-Object {'\ir '+$_}
      [IO.File]::WriteAllText($path,$source.Replace($anchor,($replacement -join [char]10)),$utf)
    }
  }
  if($ProjectAbsences){
    $files=@('admin-project-absence-scope.sql','admin-project-absence-scope-rollback.sql','admin-project-absence-scope.test.pg.sql',
      'admin-project-absence-signal-publication.sql','admin-project-absence-signal-publication-rollback.sql',
      'admin-project-absence-signal-consumer.sql','admin-project-absence-signal-consumer-rollback.sql',
      'admin-access-delegation-finance-overview.sql','admin-access-delegation-finance-overview-rollback.sql',
      'admin-access-delegation-finance-overview.test.pg.sql','admin-access-delegation-ged-audience.sql',
      'admin-access-delegation-ged-audience-rollback.sql','admin-access-delegation-ged-audience.test.pg.sql',
      'admin-daf-audited-project-authority.sql','admin-daf-audited-project-authority-rollback.sql',
      'admin-daf-audited-project-authority.test.pg.sql')
    foreach($file in $files){
      Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
      $sqlFiles+=$file
    }
    # Keep DAF and GED installed while exercising the Absences contract.
    $absencesChain=@(
      @{parent='admin-access-delegation-project-objects'; child='admin-access-delegation-finance-overview'},
      @{parent='admin-access-delegation-finance-overview'; child='admin-access-delegation-ged-audience'},
      @{parent='admin-access-delegation-ged-audience'; child='admin-daf-audited-project-authority'},
      @{parent='admin-daf-audited-project-authority'; child='admin-project-absence-scope'}
    )
    foreach($step in $absencesChain){
      $fixture=Join-Path $stage ($step.parent+'.test.pg.sql')
      $scopeSql=[IO.File]::ReadAllText($fixture)
      $scopeAnchor='\ir '+$step.parent+'-rollback.sql'
      if(!$scopeSql.Contains($scopeAnchor)){throw ('Missing Absences fixture dependency '+$step.parent)}
      $childTest='\ir '+$step.child+'.test.pg.sql'
      [IO.File]::WriteAllText($fixture,$scopeSql.Replace($scopeAnchor,($childTest+[char]10+$scopeAnchor)),$utf)
    }
  }
  if($GedAudience -and !$ProjectAbsences){
    $files=@('admin-access-delegation-ged-audience.sql','admin-access-delegation-ged-audience-rollback.sql','admin-access-delegation-ged-audience.test.pg.sql')
    foreach($file in $files){
      Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stage $file)
      $sqlFiles+=$file
    }
    $fixture=Join-Path $stage 'admin-access-delegation-project-objects.test.pg.sql'
    $source=[IO.File]::ReadAllText($fixture)
    $anchor='\ir admin-access-delegation-project-objects-rollback.sql'
    if(!$source.Contains($anchor)){throw 'Missing project object baseline for document audience'}
    [IO.File]::WriteAllText($fixture,$source.Replace($anchor,('\ir admin-access-delegation-ged-audience.test.pg.sql'+[char]10+$anchor)),$utf)
  }
  $password=[guid]::NewGuid().ToString('N')
  $dockerArgs=@('run','--detach','--network','none','--name',$container,'--label','p6one.fixture=admin-access-delegation',
    '--env',"POSTGRES_PASSWORD=$password",'postgres:17.6')
  docker @dockerArgs | Out-Null
  if($LASTEXITCODE -ne 0){throw 'Could not start disposable PostgreSQL fixture'}
  $started=$true
  $ready=$false
  for($i=0;$i -lt 30;$i++){
    docker exec $container pg_isready -q -U postgres -h 127.0.0.1
    if($LASTEXITCODE -eq 0){$ready=$true;break}
    Start-Sleep -Seconds 1
  }
  if(!$ready){throw 'Disposable PostgreSQL fixture did not start'}
  docker cp "$stage/." "$($container):/tmp/admin-access-delegation"
  if($LASTEXITCODE -ne 0){throw 'Fixture copy failed'}
  if($ProjectResponsibilityProfiles){
    $fixture=[IO.File]::ReadAllText((Join-Path $stage 'admin-additional-project-role-assignments.test.pg.sql'))
    $end=$fixture.IndexOf('\ir admin-additional-project-role-assignments-rollback.sql')
    if($end -lt 0){throw 'Missing project roles fixture rollback marker'}
    $name='additional-project-roles-before-rollback.fixture.sql'
    [IO.File]::WriteAllText((Join-Path $stage $name),$fixture.Substring(0,$end),$utf)
    $sqlFiles+=$name
    docker cp (Join-Path $stage $name) "$($container):/tmp/admin-access-delegation/$name"
    if($LASTEXITCODE -ne 0){throw 'Project role fixture copy failed'}
  }
  $scenario=if($ProjectResponsibilityProfiles){'admin-project-responsibility-profiles.test.pg.sql'}
    elseif($PlanningDeleteBoundary){'project-wbs-delete-boundary.test.pg.sql'}
    elseif($InvitationPartialBoundary){'admin-tenant-invitation-partial-boundary.test.pg.sql'}
    elseif($PlanningReadContext){'admin-planning-read-context.test.pg.sql'}
    elseif($PlanningSubmodule){'admin-planning-project-delegation.test.pg.sql'}
    elseif($AdditionalRoles -or $LicenceWindow){'admin-additional-project-role-assignments.test.pg.sql'}
    elseif($ProjectRoles){'admin-project-role-assignments.test.pg.sql'}
    elseif($ObjectOptions){'admin-access-delegation-object-options.test.pg.sql'}
    else{'admin-access-delegation.test.pg.sql'}
  docker exec $container psql -X -w -q -U postgres -v ON_ERROR_STOP=1 -f "/tmp/admin-access-delegation/$scenario"
  if($LASTEXITCODE -ne 0){throw 'Administration delegation test failed'}
} finally {
  if($started){
    $labels=docker inspect -f '{{json .Config.Labels}}' $container | ConvertFrom-Json
    if($labels.'p6one.fixture' -eq 'admin-access-delegation'){docker rm -f $container | Out-Null}
  }
  foreach($name in (@('baseline.sql','authority.sql')+$sqlFiles)){
    $file=Join-Path $stage $name
    if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file}
  }
  if(Test-Path -LiteralPath $stage){[IO.Directory]::Delete($stage)}
}
