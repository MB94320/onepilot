BEGIN;
WITH revoked AS (
 UPDATE public.canonical_access_grants g SET revoked_at=statement_timestamp()
 FROM public.organizations o,auth.users u
 WHERE g.organization_id=o.id AND o.slug='nexa-conseil' AND o.id::text LIKE 'd3600000-0000-4000-8002-%'
  AND g.user_id=u.id AND u.email IN ('nexa-conseil.owner@demo360.example.test','nexa-conseil.approver@demo360.example.test')
  AND g.module_key='documents' AND g.scope_key='document' AND g.effect='allow'
  AND g.reason='Accès GED exact V11.2 · avenant synthétique EMP-000014'
  AND g.revoked_at IS NULL
 RETURNING g.organization_id,g.id,g.user_id,g.scope_id
)
INSERT INTO public.canonical_audit_events(organization_id,action_key,target_type,target_id,result,metadata)
SELECT organization_id,'admin.synthetic_amendment_document_access.revoked','canonical_access_grant',id,'success',
 jsonb_build_object('source','V11.2 DEMO rollback','userId',user_id,'objectId',scope_id) FROM revoked;
COMMIT;
