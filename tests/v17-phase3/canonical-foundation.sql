\set ON_ERROR_STOP on
begin;

create temp table phase2_test_results (
  test_name text primary key,
  passed boolean not null
);

create or replace function pg_temp.assert_true(condition boolean, test_name text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if condition is distinct from true then
    raise exception 'PHASE2_TEST_FAILED: %', test_name;
  end if;
  insert into pg_temp.phase2_test_results values (test_name, true);
end;
$$;

-- Default EXECUTE is intentionally revoked by the security baseline. This
-- grant is scoped to the transaction-local assertion helper only.
grant execute on function pg_temp.assert_true(boolean, text) to authenticated;

insert into auth.users (id, email, role, aud, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('a1000000-0000-0000-0000-000000000001', 'admin-a@example.test', 'authenticated', 'authenticated', false, false, now(), now()),
  ('a1000000-0000-0000-0000-000000000002', 'member-a@example.test', 'authenticated', 'authenticated', false, false, now(), now()),
  ('b1000000-0000-0000-0000-000000000001', 'admin-b@example.test', 'authenticated', 'authenticated', false, false, now(), now()),
  ('e1000000-0000-0000-0000-000000000001', 'external@example.test', 'authenticated', 'authenticated', false, false, now(), now());

insert into public.organizations (id, name, slug)
values
  ('a0000000-0000-0000-0000-000000000001', 'Phase 2 Organization A', 'phase2-org-a'),
  ('b0000000-0000-0000-0000-000000000001', 'Phase 2 Organization B', 'phase2-org-b');

insert into public.organization_members (organization_id, user_id, role)
values
  ('a0000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'admin'),
  ('a0000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002', 'member'),
  ('b0000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 'admin');

insert into public.hr_employees (
  id, organization_id, user_id, employee_number, first_name, last_name
) values (
  'a2000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000001',
  'a1000000-0000-0000-0000-000000000002',
  'P2-A-001', 'Alice', 'Phase2'
);

insert into public.hr_skill_catalog (
  id, organization_id, code, name, family, category
) values (
  'a3000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000001',
  'P2-SKILL-001', 'Pilotage projet', 'Projet', 'Pilotage'
);

insert into public.external_organizations (
  id, organization_id, legal_name, trade_name, country_code
) values
  ('a4000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Client A SAS', 'Client A', 'FR'),
  ('b4000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'Supplier B SAS', 'Supplier B', 'FR');

insert into public.external_organization_roles (
  organization_id, external_organization_id, role
) values
  ('a0000000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'prospect'),
  ('a0000000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'client');

insert into public.contacts (
  id, organization_id, given_name, family_name, display_name, email
) values (
  'a5000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000001',
  'Claire', 'Client', 'Claire Client', 'claire@example.test'
);

insert into public.contact_external_organization_links (
  organization_id, contact_id, external_organization_id, relationship_type, is_primary
) values (
  'a0000000-0000-0000-0000-000000000001',
  'a5000000-0000-0000-0000-000000000001',
  'a4000000-0000-0000-0000-000000000001',
  'buyer', true
);

select pg_temp.assert_true(
  (select count(*) = 2 from public.external_organization_roles
   where external_organization_id = 'a4000000-0000-0000-0000-000000000001'),
  'third_party_supports_multiple_roles'
);
select pg_temp.assert_true(
  (select count(*) = 1 from public.contact_external_organization_links
   where contact_id = 'a5000000-0000-0000-0000-000000000001'),
  'contact_is_separate_and_linked'
);

do $$
begin
  begin
    insert into public.contact_external_organization_links (
      organization_id, contact_id, external_organization_id, relationship_type
    ) values (
      'a0000000-0000-0000-0000-000000000001',
      'a5000000-0000-0000-0000-000000000001',
      'b4000000-0000-0000-0000-000000000001',
      'other'
    );
    perform pg_temp.assert_true(false, 'contact_cross_tenant_fk_rejected');
  exception when foreign_key_violation then
    perform pg_temp.assert_true(true, 'contact_cross_tenant_fk_rejected');
  end;
end
$$;

insert into public.hr_competency_gap_plans (
  id, organization_id, employee_id, catalog_skill_id,
  current_level, required_level, target_level, staffing_aptitude
) values (
  'a6000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000001',
  'a2000000-0000-0000-0000-000000000001',
  'a3000000-0000-0000-0000-000000000001',
  1, 3, 3, 'not_ready'
);
insert into public.hr_competency_gap_actions (
  organization_id, gap_plan_id, action_type, title, status
) values (
  'a0000000-0000-0000-0000-000000000001',
  'a6000000-0000-0000-0000-000000000001',
  'tutoring', 'Tutor at project review', 'planned'
);
select pg_temp.assert_true(
  (select gap = 2 and staffing_aptitude = 'not_ready'
   from public.hr_competency_gap_plans
   where id = 'a6000000-0000-0000-0000-000000000001'),
  'competency_gap_and_staffing_aptitude'
);
select pg_temp.assert_true(
  (select count(*) = 1 from public.hr_competency_gap_actions
   where gap_plan_id = 'a6000000-0000-0000-0000-000000000001'
     and action_type = 'tutoring'),
  'competency_action_without_hosted_content'
);

insert into public.resource_registry (
  id, organization_id, module_key, resource_type, resource_id, sensitivity
) values
  ('a7000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'projects', 'project', 'a7100000-0000-0000-0000-000000000001', 'confidential'),
  ('a7000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'projects', 'project', 'a7100000-0000-0000-0000-000000000002', 'confidential');

insert into public.external_user_invitations (
  id, organization_id, email, contact_id, external_organization_id,
  invited_by, token_digest, status, expires_at, accepted_by_user_id,
  accepted_at, identity_verified_at
) values (
  'a8000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000001',
  'external@example.test',
  'a5000000-0000-0000-0000-000000000001',
  'a4000000-0000-0000-0000-000000000001',
  'a1000000-0000-0000-0000-000000000001',
  repeat('a', 64), 'accepted', now() + interval '30 days',
  'e1000000-0000-0000-0000-000000000001', now(), now()
);

insert into public.resource_access_grants (
  organization_id, resource_registry_id, subject_type, subject_id,
  permission, effect, granted_by, reason
) values
  ('a0000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001', 'user', 'a1000000-0000-0000-0000-000000000002', 'READ', 'allow', 'a1000000-0000-0000-0000-000000000001', 'Project team access'),
  ('a0000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001', 'user', 'a1000000-0000-0000-0000-000000000002', 'READ', 'deny', 'a1000000-0000-0000-0000-000000000001', 'Temporary explicit block'),
  ('a0000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001', 'external_invitation', 'a8000000-0000-0000-0000-000000000001', 'READ', 'allow', 'a1000000-0000-0000-0000-000000000001', 'Nominated customer project view');

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select pg_temp.assert_true(
  not public.has_resource_permission(
    'a0000000-0000-0000-0000-000000000001', 'project',
    'a7100000-0000-0000-0000-000000000001', 'READ'
  ),
  'resource_deny_precedes_allow'
);
reset role;

update public.resource_access_grants
set status = 'revoked', revoked_at = now()
where subject_type = 'user' and effect = 'deny';

set local role authenticated;
select pg_temp.assert_true(
  public.has_resource_permission(
    'a0000000-0000-0000-0000-000000000001', 'project',
    'a7100000-0000-0000-0000-000000000001', 'READ'
  ),
  'resource_allow_after_deny_revocation'
);
select pg_temp.assert_true(
  not public.has_resource_permission(
    'b0000000-0000-0000-0000-000000000001', 'project',
    'a7100000-0000-0000-0000-000000000001', 'READ'
  ),
  'resource_cross_tenant_denied'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select pg_temp.assert_true(
  public.has_resource_permission(
    'a0000000-0000-0000-0000-000000000001', 'project',
    'a7100000-0000-0000-0000-000000000001', 'READ'
  ),
  'external_invitation_exact_resource_allowed'
);
select pg_temp.assert_true(
  not public.has_resource_permission(
    'a0000000-0000-0000-0000-000000000001', 'project',
    'a7100000-0000-0000-0000-000000000002', 'READ'
  ),
  'external_user_other_resource_denied'
);
select pg_temp.assert_true(
  (select count(*) = 0 from public.external_organizations),
  'external_user_has_no_broad_organization_access'
);
reset role;

insert into public.finance_invoices (
  id, organization_id, external_organization_id, status, currency
) values (
  'a9000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000001',
  'a4000000-0000-0000-0000-000000000001',
  'draft', 'EUR'
);
insert into public.finance_invoice_lines (
  organization_id, invoice_id, line_number, description, quantity, unit_price, tax_rate
) values (
  'a0000000-0000-0000-0000-000000000001',
  'a9000000-0000-0000-0000-000000000001',
  1, 'Milestone delivery', 2, 50, 20
);
select pg_temp.assert_true(
  (select subtotal_amount = 100 and tax_amount = 20 and total_amount = 120
   from public.finance_invoices
   where id = 'a9000000-0000-0000-0000-000000000001'),
  'invoice_totals_derived_from_lines'
);
insert into public.finance_invoice_payments (
  organization_id, invoice_id, payment_date, amount, status
) values (
  'a0000000-0000-0000-0000-000000000001',
  'a9000000-0000-0000-0000-000000000001',
  current_date, 60, 'confirmed'
);
select pg_temp.assert_true(
  (select paid_amount = 60 and outstanding_amount = 60 and payment_status = 'partially_paid'
   from public.finance_invoices
   where id = 'a9000000-0000-0000-0000-000000000001'),
  'invoice_minimal_payment_status'
);

do $$
begin
  begin
    insert into public.finance_invoices (
      organization_id, external_organization_id, status
    ) values (
      'a0000000-0000-0000-0000-000000000001',
      'b4000000-0000-0000-0000-000000000001',
      'draft'
    );
    perform pg_temp.assert_true(false, 'invoice_cross_tenant_fk_rejected');
  exception when foreign_key_violation then
    perform pg_temp.assert_true(true, 'invoice_cross_tenant_fk_rejected');
  end;
end
$$;

insert into public.prospects (id, organization_id, titre, statut)
values
  ('aa000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Opportunity A', 'active'),
  ('bb000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'Opportunity B', 'active');

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select pg_temp.assert_true(
  (select count(*) = 1 and min(titre) = 'Opportunity A' from public.prospects),
  'commerce_rls_tenant_a_only'
);
reset role;

select pg_temp.assert_true(
  not exists (
    select 1
    from (values
      ('external_organizations'), ('external_organization_roles'), ('contacts'),
      ('contact_external_organization_links'), ('canonical_object_links'),
      ('hr_competency_gap_plans'), ('hr_competency_gap_actions'),
      ('resource_registry'), ('external_user_invitations'), ('resource_access_grants'),
      ('resource_access_audit_logs'), ('contact_resource_links'),
      ('external_organization_resource_links'), ('finance_billing_items'),
      ('finance_invoices'), ('finance_invoice_lines'), ('finance_invoice_payments'),
      ('finance_accounting_exports'), ('finance_accounting_export_items'),
      ('prospects'), ('fournisseurs'), ('offres'), ('offres_fiche_technique'),
      ('offres_gonogo'), ('commandes'), ('commande_lignes'), ('commande_revues')
    ) expected(table_name)
    left join pg_class relation on relation.relname = expected.table_name
    left join pg_namespace namespace on namespace.oid = relation.relnamespace
      and namespace.nspname = 'public'
    where relation.oid is null or relation.relrowsecurity is not true
  ),
  'all_phase2_and_commerce_tables_have_rls'
);

select pg_temp.assert_true(
  not has_table_privilege('anon', 'public.external_organizations', 'SELECT')
  and not has_table_privilege('anon', 'public.finance_invoices', 'SELECT')
  and not has_table_privilege('anon', 'public.resource_access_grants', 'SELECT'),
  'anon_has_no_direct_access_to_new_models'
);

select count(*) as passed, string_agg(test_name, ', ' order by test_name) as tests
from phase2_test_results
where passed;

rollback;
