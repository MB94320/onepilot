-- Isolated synthetic PostgreSQL fixture. The seven existing session, HR,
-- numbering and total functions below match the hosted definitions.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_session_read;
CREATE SCHEMA p6one_verified_tenant_admin;
CREATE SCHEMA p6one_admin_invite_claim;
CREATE TABLE p6one_admin_invite_claim.membership_module_ceilings (organization_id uuid,user_id uuid,module_keys text[]);
CREATE OR REPLACE FUNCTION p6one_admin_invite_claim.module_excluded(p_tenant uuid, p_user uuid, p_module text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT EXISTS (SELECT FROM p6one_admin_invite_claim.membership_module_ceilings c
   WHERE c.organization_id=p_tenant AND c.user_id=p_user
     AND NOT coalesce(p_module=ANY(c.module_keys),false));
$function$;

CREATE TABLE public.organizations(id uuid PRIMARY KEY);
INSERT INTO public.organizations VALUES ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
CREATE TABLE auth.users(id uuid PRIMARY KEY,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users,aal text,not_after timestamptz);
CREATE TABLE auth.mfa_factors(user_id uuid REFERENCES auth.users,status text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('fixture.actor',true),'')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('fixture.aal',true),'session_id',current_setting('fixture.session',true))
$$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'authenticated'::text $$;

CREATE TABLE public.hr_employees (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL REFERENCES public.organizations,
 user_id uuid REFERENCES auth.users, first_name text, last_name text, employee_number text, is_active boolean NOT NULL,
 UNIQUE (organization_id,user_id)
);
CREATE TABLE public.project_projects (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL REFERENCES public.organizations,
 client_name text, archived_at timestamptz
);
CREATE TABLE public.canonical_scope_registry (scope_key text PRIMARY KEY,fr_label text NOT NULL,resource_bound boolean NOT NULL);
CREATE TABLE public.canonical_audit_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_user_id uuid, organization_id uuid,target_type text,target_id uuid,action_key text,result text,metadata jsonb
);
CREATE TABLE public.project_number_sequences (
 organization_id uuid NOT NULL REFERENCES public.organizations,sequence_year integer NOT NULL,
 sequence_kind text NOT NULL,last_value integer NOT NULL,updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,sequence_year,sequence_kind)
);
CREATE TABLE public.finance_expense_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES public.organizations,
 employee_id uuid REFERENCES public.hr_employees, employee_name text NOT NULL, employee_number text,
 report_number text NOT NULL, expense_month date NOT NULL, project_id uuid REFERENCES public.project_projects,
 client_name text, billable_to_client boolean NOT NULL DEFAULT false, status text NOT NULL DEFAULT 'draft'
   CHECK (status IN ('draft','submitted','manager_approved','finance_approved','rejected','paid','archived')),
 total_amount numeric(16,2) NOT NULL DEFAULT 0, reimbursable_amount numeric(16,2) NOT NULL DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT now(), archived_at timestamptz,
 UNIQUE(organization_id,employee_id,expense_month),UNIQUE(organization_id,report_number)
);
CREATE TABLE public.finance_expense_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES public.organizations,
 report_id uuid NOT NULL REFERENCES public.finance_expense_reports, expense_date date NOT NULL, nature text NOT NULL
   CHECK(nature <> 'Fixture exception after header'),
 justification text, supplier_name text, project_id uuid REFERENCES public.project_projects, client_name text,
 billable_to_client boolean NOT NULL DEFAULT false, currency text NOT NULL DEFAULT 'EUR',
 exchange_rate numeric(14,6) NOT NULL DEFAULT 1, amount_excluding_tax numeric(16,2) NOT NULL DEFAULT 0,
 vat_amount numeric(16,2) NOT NULL DEFAULT 0, amount_including_tax numeric(16,2) NOT NULL DEFAULT 0,
 amount_eur numeric(16,2) NOT NULL DEFAULT 0, is_compliant boolean, receipt_url text,
 receipt_status text NOT NULL DEFAULT 'missing', updated_at timestamptz NOT NULL DEFAULT now(), archived_at timestamptz
);
ALTER TABLE public.hr_employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_expense_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_expense_items ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.finance_expense_reports,public.finance_expense_items TO authenticated;
GRANT SELECT ON public.hr_employees TO authenticated;
CREATE FUNCTION public.is_organization_member(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $1='00000000-0000-0000-0000-000000000001'::uuid AND auth.uid() IS NOT NULL
$$;
CREATE FUNCTION p6one_verified_tenant_admin.active_platform_principal() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT current_setting('fixture.founder',true)='yes'
$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text DEFAULT 'tenant',uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member($1) AND $3 IN ('READ','WRITE') AND NOT p6one_admin_invite_claim.module_excluded($1,auth.uid(),$2) AND
  CASE $4
   WHEN 'tenant' THEN $2='finance'
   WHEN 'finance.expenses' THEN $2='finance' AND (
     ($5=$1 AND current_setting('fixture.expense',true)='yes')
      OR ($5 IS NULL AND p6one_verified_tenant_admin.active_platform_principal())
    ) AND ($3='READ' OR current_setting('fixture.write',true)='yes')
   WHEN 'project' THEN $2 IN ('finance','projects') AND $3='READ'
     AND $5='00000000-0000-0000-0000-000000000101'::uuid
     AND current_setting('fixture.project',true) IS DISTINCT FROM 'denied'
   ELSE false
  END
$$;

CREATE OR REPLACE FUNCTION p6one_session_read.require_active(p_self boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  actor uuid := auth.uid();
  raw_session text := auth.jwt()->>'session_id';
  session_aal text;
BEGIN
  IF actor IS NULL OR auth.role() IS DISTINCT FROM 'authenticated'
     OR NOT EXISTS (SELECT FROM auth.users u WHERE u.id=actor AND u.deleted_at IS NULL
       AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF raw_session IS NULL OR NOT pg_input_is_valid(raw_session,'uuid') THEN
    RAISE EXCEPTION 'SESSION_REQUIRED' USING ERRCODE='42501';
  END IF;
  SELECT s.aal::text INTO session_aal FROM auth.sessions s
    WHERE s.id=raw_session::uuid AND s.user_id=actor
      AND (s.not_after IS NULL OR s.not_after>statement_timestamp());
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE=CASE WHEN p_self THEN 'SESSION_REQUIRED' ELSE 'SESSION_REVOKED' END;
  END IF;
  IF (auth.jwt()->>'aal' = 'aal2' OR EXISTS (
        SELECT FROM auth.mfa_factors f WHERE f.user_id=actor AND f.status='verified'
     )) AND (auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR session_aal IS DISTINCT FROM 'aal2') THEN
    RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE='42501';
  END IF;
  RETURN raw_session::uuid;
END $function$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.current_hr_employee_id(target_organization_id uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET row_security TO 'off'
AS $function$
  SELECT employee.id
  FROM public.hr_employees AS employee
  WHERE employee.organization_id = target_organization_id
    AND employee.user_id = auth.uid()
    AND employee.is_active
  LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.next_project_code(target_organization_id uuid, target_year integer DEFAULT (EXTRACT(year FROM CURRENT_DATE))::integer, code_prefix text DEFAULT 'P'::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  normalized_prefix text := coalesce(nullif(regexp_replace(upper(trim(coalesce(code_prefix, 'P'))), '[^A-Z0-9]', '', 'g'), ''), 'P');
  sequence_key text;
  current_value integer := 0;
  existing_value integer := 0;
  next_value integer;
begin
  if not public.is_organization_member(target_organization_id) then
    raise exception 'Accès refusé à l’organisation %.', target_organization_id using errcode = '42501';
  end if;

  -- quality-number bridge; the membership guard above remains authoritative.
  if normalized_prefix in ('AUD','AUDIT','RIS','RISK','NC','NCR','DEL','LIV','DELIVERABLE') then
    if target_year is distinct from extract(year from current_date)::integer then
      raise exception 'QUALITY_NUMBER_CURRENT_YEAR_REQUIRED' using errcode='22023';
    end if;
    return p6one_delivery.next_number(target_organization_id,case
      when normalized_prefix in ('AUD','AUDIT') then 'audit'
      when normalized_prefix in ('RIS','RISK') then 'risk'
      when normalized_prefix in ('NC','NCR') then 'ncr'
      else 'deliverable' end);
  end if;

  if target_year is null or target_year not between 1000 and 9999 then
    raise exception 'NUMBERING_INVALID_YEAR' using errcode='22023';
  end if;
  if normalized_prefix = 'NDF' and not coalesce(public.p6one_authorize(target_organization_id,'finance','WRITE'),false) then
    raise exception 'GRANT_DENIED' using errcode='42501';
  end if;
  if normalized_prefix = 'OPP' then
    if target_year is distinct from extract(year from current_date)::integer then
      raise exception 'NUMBERING_INVALID_YEAR' using errcode='22023';
    end if;
    perform p6one_delivery.guard(target_organization_id,'commerce','WRITE');
    return p6one_delivery.next_number(target_organization_id,'opportunity');
  end if;

  sequence_key := lower(normalized_prefix);
  insert into public.project_number_sequences(organization_id, sequence_year, sequence_kind, last_value)
  values (target_organization_id, target_year, sequence_key, 0)
  on conflict (organization_id, sequence_year, sequence_kind) do nothing;

  select last_value into current_value
  from public.project_number_sequences
  where organization_id = target_organization_id
    and sequence_year = target_year
    and sequence_kind = sequence_key
  for update;

  if normalized_prefix = 'P' then
    select coalesce(max(substring(code from ('^P-' || target_year::text || '-([0-9]+)$'))::integer), 0)
      into existing_value from public.project_projects
      where organization_id = target_organization_id and code ~ ('^P-' || target_year::text || '-[0-9]+$');
  elsif normalized_prefix = 'T' then
    select coalesce(max(substring(code from ('^T-' || target_year::text || '-([0-9]+)$'))::integer), 0)
      into existing_value from public.project_tasks
      where organization_id = target_organization_id and code ~ ('^T-' || target_year::text || '-[0-9]+$');
  elsif normalized_prefix = 'J' then
    select coalesce(max(substring(code from ('^J-' || target_year::text || '-([0-9]+)$'))::integer), 0)
      into existing_value from public.project_milestones
      where organization_id = target_organization_id and code ~ ('^J-' || target_year::text || '-[0-9]+$');
  elsif normalized_prefix = 'ACT' then
    select coalesce(max(substring(code from ('^ACT-' || target_year::text || '-([0-9]+)$'))::integer), 0)
      into existing_value from public.project_actions
      where organization_id = target_organization_id and code ~ ('^ACT-' || target_year::text || '-[0-9]+$');
  elsif normalized_prefix = 'NDF' then
    select coalesce(max(least(1000, substring(report_number from ('^NDF-' || target_year::text || '-([0-9]+)$'))::numeric)), 0)::integer
      into existing_value from public.finance_expense_reports
      where organization_id = target_organization_id and report_number ~ ('^NDF-' || target_year::text || '-[0-9]+$');
  end if;

  if greatest(coalesce(current_value, 0), coalesce(existing_value, 0)) >= 999 then
    raise exception 'NUMBERING_LIMIT_REACHED' using errcode='22023';
  end if;
  next_value := greatest(coalesce(current_value, 0), coalesce(existing_value, 0)) + 1;
  update public.project_number_sequences
  set last_value = next_value, updated_at = now()
  where organization_id = target_organization_id
    and sequence_year = target_year
    and sequence_kind = sequence_key;

  return normalized_prefix || '-' || target_year::text || '-' || lpad(next_value::text, 3, '0');
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_finance_expense_report_number()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  report_year integer := extract(year FROM coalesce(NEW.expense_month,current_date));
BEGIN
  NEW.report_number := public.next_project_code(NEW.organization_id,report_year,'NDF');
  RETURN NEW;
END
$function$;

CREATE OR REPLACE FUNCTION public.recalculate_expense_report_totals(target_report_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  target_organization_id uuid;
begin
  select organization_id into target_organization_id
  from public.finance_expense_reports
  where id = target_report_id;
  if target_organization_id is null then return; end if;
  if auth.uid() is not null and (
    p6one_admin_invite_claim.module_excluded(target_organization_id,auth.uid(),'finance')
    or not public.is_organization_member(target_organization_id)
  ) then
    raise exception 'Accès refusé à l’organisation %.', target_organization_id using errcode = '42501';
  end if;
  update public.finance_expense_reports report
  set total_amount = coalesce((
        select round(sum(coalesce(nullif(item.amount_eur, 0), item.amount_including_tax * item.exchange_rate, 0)), 2)
        from public.finance_expense_items item
        where item.report_id = target_report_id and item.archived_at is null
      ), 0),
      reimbursable_amount = coalesce((
        select round(sum(case when coalesce(item.is_compliant, true) then coalesce(nullif(item.amount_eur, 0), item.amount_including_tax * item.exchange_rate, 0) else 0 end), 2)
        from public.finance_expense_items item
        where item.report_id = target_report_id and item.archived_at is null
      ), 0),
      updated_at = now()
  where report.id = target_report_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.sync_expense_report_totals()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'DELETE' then
    perform public.recalculate_expense_report_totals(old.report_id);
    return old;
  end if;
  if tg_op = 'UPDATE' and old.report_id is distinct from new.report_id then
    perform public.recalculate_expense_report_totals(old.report_id);
  end if;
  perform public.recalculate_expense_report_totals(new.report_id);
  return new;
end;
$function$;

CREATE TRIGGER finance_expense_reports_number BEFORE INSERT ON public.finance_expense_reports
 FOR EACH ROW EXECUTE FUNCTION public.set_finance_expense_report_number();
CREATE TRIGGER set_finance_expense_reports_updated_at BEFORE UPDATE ON public.finance_expense_reports
 FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER finance_expense_items_sync_totals AFTER INSERT OR UPDATE OR DELETE ON public.finance_expense_items
 FOR EACH ROW EXECUTE FUNCTION public.sync_expense_report_totals();
CREATE TRIGGER set_finance_expense_items_updated_at BEFORE UPDATE ON public.finance_expense_items
 FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-000000000011'),('00000000-0000-0000-0000-000000000012'),
 ('00000000-0000-0000-0000-000000000013');
INSERT INTO auth.sessions VALUES
 ('00000000-0000-0000-0000-000000000021','00000000-0000-0000-0000-000000000011','aal2',NULL),
 ('00000000-0000-0000-0000-000000000022','00000000-0000-0000-0000-000000000012','aal2',NULL),
 ('00000000-0000-0000-0000-000000000023','00000000-0000-0000-0000-000000000013','aal2',NULL),
 ('00000000-0000-0000-0000-000000000024','00000000-0000-0000-0000-000000000011','aal1',NULL),
 ('00000000-0000-0000-0000-000000000025','00000000-0000-0000-0000-000000000011','aal2',TIMESTAMPTZ '1900-01-01');
INSERT INTO public.hr_employees VALUES
 ('00000000-0000-0000-0000-000000000031','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011',
 'Recette','Rédacteur','QA-EXP-001',true),
 ('00000000-0000-0000-0000-000000000032','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000012',
 'Recette','Pair','QA-EXP-002',true);
INSERT INTO public.project_projects VALUES
 ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-000000000001','Client synthétique',NULL),
 ('00000000-0000-0000-0000-000000000102','00000000-0000-0000-0000-000000000002','Autre client synthétique',NULL);