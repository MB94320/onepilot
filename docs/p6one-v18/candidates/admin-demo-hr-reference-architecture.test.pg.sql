\set ON_ERROR_STOP on
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO authenticated;

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('fixture.uid',true),'')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('iss',current_setting('fixture.iss',true),'aal',current_setting('fixture.aal',true))
$$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT auth.uid()='20000000-0000-4000-8000-000000000001'
$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $1 IS NOT NULL AND $2='resources' AND
  CASE $3 WHEN 'READ' THEN current_setting('fixture.read',true)='yes'
   WHEN 'WRITE' THEN current_setting('fixture.write',true)='yes' ELSE false END
$$;

CREATE TABLE public.hr_functions(id uuid PRIMARY KEY,organization_id uuid NOT NULL);
CREATE TABLE public.hr_sites(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL,
 code text NOT NULL,name text NOT NULL,country_code text NOT NULL DEFAULT 'FR',is_head_office boolean NOT NULL DEFAULT false,
 is_active boolean NOT NULL DEFAULT true,UNIQUE(organization_id,code));
CREATE TABLE public.hr_holiday_calendars(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL,
 code text NOT NULL,name text NOT NULL,site_id uuid REFERENCES hr_sites(id),country_code text NOT NULL DEFAULT 'FR',
 is_default boolean NOT NULL DEFAULT false,is_active boolean NOT NULL DEFAULT true,UNIQUE(organization_id,code));
CREATE TABLE public.hr_absence_types(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL,
 code text NOT NULL,name text NOT NULL,is_active boolean NOT NULL DEFAULT true,UNIQUE(organization_id,code));
ALTER TABLE public.hr_functions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_holiday_calendars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_absence_types ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.hr_sites,public.hr_holiday_calendars,public.hr_absence_types TO authenticated;
CREATE POLICY rh_catalogue_read ON public.hr_functions FOR SELECT TO authenticated
 USING(organization_id='d3600000-0000-4000-8002-000000000000'::uuid AND public.p6one_authorize(organization_id,'resources','READ'));
CREATE POLICY rh_catalogue_insert ON public.hr_functions FOR INSERT TO authenticated
 WITH CHECK(organization_id='d3600000-0000-4000-8002-000000000000'::uuid AND public.p6one_authorize(organization_id,'resources','WRITE'));

INSERT INTO public.hr_sites(id,organization_id,code,name,is_head_office)
VALUES ('10000000-0000-4000-8000-000000000001','d3600000-0000-4000-8002-000000000000','HISTORICAL','Historical NEXA site',true),
 ('10000000-0000-4000-8000-000000000002','d3600000-0000-4000-8003-000000000000','QA-ADM08-COHORT','Other tenant site',false);
INSERT INTO public.hr_holiday_calendars(id,organization_id,code,name,is_default)
VALUES ('10000000-0000-4000-8000-000000000003','d3600000-0000-4000-8002-000000000000','HISTORICAL','Historical default',true);
INSERT INTO public.hr_absence_types(id,organization_id,code,name)
VALUES ('10000000-0000-4000-8000-000000000004','d3600000-0000-4000-8002-000000000000','SANS_SOLDE','Historical absence type');

\ir admin-demo-hr-reference-architecture.sql

SET ROLE authenticated;
SET fixture.uid='20000000-0000-4000-8000-000000000001';
SET fixture.iss='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.aal='aal2';
SET fixture.read='yes';
SET fixture.write='yes';

DO $$
DECLARE
 nexa constant uuid:='d3600000-0000-4000-8002-000000000000';
 orion constant uuid:='d3600000-0000-4000-8003-000000000000';
 site uuid;
 calendar uuid;
 absence_type uuid;
 reached integer;
BEGIN
 INSERT INTO public.hr_sites(organization_id,code,name) VALUES (nexa,'QA-ADM08-COHORT','Synthetic cohort site')
 RETURNING id INTO STRICT site;
 INSERT INTO public.hr_holiday_calendars(organization_id,site_id,code,name)
 VALUES (nexa,site,'QA-ADM08-COHORT','Synthetic cohort calendar') RETURNING id INTO STRICT calendar;
 INSERT INTO public.hr_absence_types(organization_id,code,name) VALUES (nexa,'QA-ADM08-UNPAID','Synthetic cohort absence')
 RETURNING id INTO STRICT absence_type;
 IF NOT EXISTS(SELECT FROM public.hr_sites s WHERE s.id=site AND s.organization_id=nexa AND NOT s.is_head_office)
 OR NOT EXISTS(SELECT FROM public.hr_holiday_calendars c WHERE c.id=calendar AND c.organization_id=nexa AND NOT c.is_default AND c.site_id=site)
 OR NOT EXISTS(SELECT FROM public.hr_absence_types t WHERE t.id=absence_type AND t.organization_id=nexa)
 THEN RAISE EXCEPTION 'Cannot reread exact INSERT RETURNING references'; END IF;

 IF EXISTS(SELECT FROM public.hr_sites s WHERE s.organization_id=orion)
 THEN RAISE EXCEPTION 'Read leaked to another company'; END IF;
 UPDATE public.hr_sites SET name='unexpected' WHERE id=site OR code='HISTORICAL';
 GET DIAGNOSTICS reached=ROW_COUNT;
 IF reached<>0 THEN RAISE EXCEPTION 'Site update was inadvertently allowed'; END IF;
 DELETE FROM public.hr_holiday_calendars WHERE is_default OR id=calendar;
 GET DIAGNOSTICS reached=ROW_COUNT;
 IF reached<>0 THEN RAISE EXCEPTION 'Calendar deletion was inadvertently allowed'; END IF;

 BEGIN INSERT INTO public.hr_sites(organization_id,code,name,is_head_office) VALUES (nexa,'QA-ADM08-DENIED','Head office',true);
  RAISE EXCEPTION 'Recipe could change the headquarters'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.hr_sites(organization_id,code,name) VALUES (orion,'QA-ADM08-DENIED','Other tenant');
  RAISE EXCEPTION 'Cross-tenant mutation succeeded'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.hr_absence_types(organization_id,code,name) VALUES (nexa,'NON-RECIPE','Outside synthetic scope');
  RAISE EXCEPTION 'Recipe could add an ordinary reference'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.hr_holiday_calendars(organization_id,site_id,code,name,is_default)
  VALUES (nexa,site,'QA-ADM08-COHORT','Unsafe tenant-default calendar',true);
  RAISE EXCEPTION 'Tenant-wide default calendar allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.hr_holiday_calendars(organization_id,code,name) VALUES (nexa,'QA-ADM08-DENIED','Unsafe country calendar');
  RAISE EXCEPTION 'Country-wide calendar allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.hr_holiday_calendars(organization_id,site_id,code,name)
  VALUES (nexa,'10000000-0000-4000-8000-000000000001','QA-ADM08-COHORT','Unsafe historical site calendar');
  RAISE EXCEPTION 'Calendar attached to historical site'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.hr_holiday_calendars(organization_id,site_id,code,name)
  VALUES (nexa,'10000000-0000-4000-8000-000000000002','QA-ADM08-COHORT','Unsafe cross-tenant site calendar');
  RAISE EXCEPTION 'Calendar attached to foreign site'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 PERFORM set_config('fixture.aal','aal1',false);
 IF EXISTS(SELECT FROM public.hr_sites) THEN RAISE EXCEPTION 'AAL1 gained a read'; END IF;
 BEGIN INSERT INTO public.hr_sites(organization_id,code,name) VALUES (nexa,'QA-ADM08-DENIED','AAL1');
  RAISE EXCEPTION 'AAL1 gained a write'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',false),set_config('fixture.uid','20000000-0000-4000-8000-000000000002',false);
 IF EXISTS(SELECT FROM public.hr_sites) THEN RAISE EXCEPTION 'Ordinary profile gained a read'; END IF;
 BEGIN INSERT INTO public.hr_sites(organization_id,code,name) VALUES (nexa,'QA-ADM08-DENIED','Ordinary user with catalogue write');
  RAISE EXCEPTION 'Ordinary profile gained a write'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.uid','20000000-0000-4000-8000-000000000001',false),set_config('fixture.write','no',false);
 IF NOT EXISTS(SELECT FROM public.hr_sites WHERE id=site) THEN RAISE EXCEPTION 'Eligible READ was blocked'; END IF;
 BEGIN INSERT INTO public.hr_sites(organization_id,code,name) VALUES (nexa,'QA-ADM08-DENIED','Missing canonical write');
  RAISE EXCEPTION 'Canonical action denial ignored'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.write','yes',false),set_config('fixture.read','no',false);
 BEGIN INSERT INTO public.hr_sites(organization_id,code,name) VALUES (nexa,'QA-ADM08-DENIED','Missing canonical read') RETURNING id INTO site;
  RAISE EXCEPTION 'Write-only caller could acquire a receipt'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.read','yes',false),set_config('fixture.iss','https://foreign.invalid/auth/v1',false);
 IF EXISTS(SELECT FROM public.hr_absence_types) THEN RAISE EXCEPTION 'Unapproved issuer gained a read'; END IF;
END
$$;
RESET ROLE;

\ir admin-demo-hr-reference-architecture-rollback.sql
DO $$
BEGIN
 IF EXISTS(SELECT FROM pg_policies WHERE schemaname='public' AND tablename IN('hr_sites','hr_holiday_calendars','hr_absence_types'))
 OR (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='hr_functions')<>2
 OR (SELECT count(*) FROM pg_class WHERE oid IN ('public.hr_sites'::regclass,'public.hr_holiday_calendars'::regclass,
  'public.hr_absence_types'::regclass) AND relrowsecurity)<>3
 OR (SELECT count(*) FROM public.hr_sites)<>3
 OR (SELECT count(*) FROM public.hr_holiday_calendars)<>2
 OR (SELECT count(*) FROM public.hr_absence_types)<>2
 OR NOT EXISTS(SELECT FROM public.hr_sites WHERE code='HISTORICAL' AND is_head_office AND name='Historical NEXA site')
 OR NOT EXISTS(SELECT FROM public.hr_holiday_calendars WHERE code='HISTORICAL' AND is_default AND site_id IS NULL)
 OR NOT EXISTS(SELECT FROM public.hr_absence_types WHERE code='SANS_SOLDE' AND name='Historical absence type')
 THEN RAISE EXCEPTION 'Rollback or historical references drifted'; END IF;
END
$$;
\echo ADMIN_DEMO_HR_REFERENCE_ARCHITECTURE_PASS
