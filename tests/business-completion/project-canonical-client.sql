-- Structural FK proof on the installed local QA schema; all changes are rolled back.
-- No JWT construction/claims, auth changes, role switches, grants or policy changes.
BEGIN;
DO $$
DECLARE
 p public.project_projects%ROWTYPE;
 same_tenant uuid;
 other_tenant uuid;
 client_count bigint;
BEGIN
 SELECT * INTO STRICT p FROM public.project_projects
 WHERE opportunity_id IS NULL AND archived_at IS NULL ORDER BY id LIMIT 1;
 SELECT id INTO STRICT same_tenant FROM public.external_organizations
 WHERE organization_id=p.organization_id ORDER BY id LIMIT 1;
 SELECT id INTO STRICT other_tenant FROM public.external_organizations
 WHERE organization_id<>p.organization_id ORDER BY id LIMIT 1;
 SELECT count(*) INTO client_count FROM public.external_organizations;

 UPDATE public.project_projects SET client_organization_id=same_tenant WHERE id=p.id;
 IF NOT EXISTS(SELECT 1 FROM public.project_projects WHERE id=p.id AND client_organization_id=same_tenant AND client_id IS NOT DISTINCT FROM p.client_id)
 THEN RAISE EXCEPTION 'CANONICAL_CLIENT_REFERENCE_NOT_PRESERVED'; END IF;

 BEGIN
  UPDATE public.project_projects SET client_organization_id=other_tenant WHERE id=p.id;
  RAISE EXCEPTION 'EXPECTED_CROSS_TENANT_FK_DENIAL';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 BEGIN
  UPDATE public.project_projects SET client_organization_id='ffffffff-ffff-4fff-8fff-ffffffffffff' WHERE id=p.id;
  RAISE EXCEPTION 'EXPECTED_UNKNOWN_CLIENT_FK_DENIAL';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;

 UPDATE public.project_projects SET client_organization_id=NULL WHERE id=p.id;
 IF NOT EXISTS(SELECT 1 FROM public.project_projects WHERE id=p.id AND client_organization_id IS NULL AND client_id IS NOT DISTINCT FROM p.client_id)
 THEN RAISE EXCEPTION 'HISTORICAL_CLIENT_REFERENCE_CHANGED'; END IF;
 IF (SELECT count(*) FROM public.external_organizations)<>client_count
 THEN RAISE EXCEPTION 'CLIENT_MASTER_DUPLICATED'; END IF;
END $$;
ROLLBACK;
