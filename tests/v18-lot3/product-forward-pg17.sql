-- Local restored DEV clone only. All fixture/business changes are rolled back.
BEGIN;
CREATE TEMP TABLE product_actors AS
SELECT m.organization_id,m.user_id,m.role,s.id AS session_id,u.email
FROM public.organization_members m JOIN auth.users u ON u.id=m.user_id
JOIN LATERAL(SELECT id FROM auth.sessions WHERE user_id=m.user_id ORDER BY created_at DESC LIMIT 1)s ON true
WHERE m.status='active';
CREATE TEMP TABLE product_founder AS
SELECT ps.user_id,s.id AS session_id FROM public.platform_superadmins ps
JOIN LATERAL(SELECT id FROM auth.sessions WHERE user_id=ps.user_id ORDER BY created_at DESC LIMIT 1)s ON true
WHERE ps.status='active';
GRANT SELECT ON product_actors,product_founder TO authenticated;
INSERT INTO public.hr_employees(id,organization_id,employee_number,first_name,last_name,professional_email)
SELECT x.id,a.organization_id,x.code,'Élise','Morel',a.email FROM product_actors a
CROSS JOIN(VALUES('fac30000-0000-4000-8000-000000000001'::uuid,'AST-RATT-01'),('fac30000-0000-4000-8000-000000000002'::uuid,'AST-RATT-02'))x(id,code)
WHERE a.organization_id='a5700000-0000-4000-8000-000000000001' AND a.role='member';
-- Privileged SQL observer for DB/audit assertions, as in the remote read-only
-- verifier. Every operator still resolves the restored actor/session/AAL from
-- request.jwt.claims. The separate status proof runs under authenticated;
-- catalog checks below enforce the authenticated/anon RPC execution ACLs.
DO $proof$
DECLARE a uuid;s uuid;u uuid;t uuid:='a5700000-0000-4000-8000-000000000001';pr uuid;g uuid;q uuid;
 r jsonb;v jsonb;old_name text;old_modules text[];email text;n bigint;baseline_used integer;baseline_reserved integer;actor record;foreign_tenant uuid;owner_id uuid;
 reason text:='Recette locale LOT3 réversible avec audit et seconde lecture';
BEGIN
 SELECT user_id,session_id INTO a,s FROM product_founder;
 SELECT pa.user_id,pa.email INTO u,email FROM product_actors pa WHERE pa.organization_id=t AND pa.role='member';
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated','aal','aal2','session_id',s)::text,true);
 SELECT id INTO pr FROM public.project_projects WHERE organization_id=t LIMIT 1;
 IF a IS NULL OR s IS NULL OR u IS NULL OR pr IS NULL THEN RAISE EXCEPTION 'REAL_RESTORED_FIXTURE_REQUIRED';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated','aal','aal2','session_id',s)::text,true);
 SELECT full_name INTO old_name FROM public.profiles WHERE id=u;
 SELECT module_keys INTO old_modules FROM public.organization_members WHERE organization_id=t AND user_id=u;
 SELECT seats_used,seats_reserved INTO baseline_used,baseline_reserved FROM public.canonical_tenant_seats WHERE organization_id=t;
 SELECT count(*) INTO n FROM public.canonical_audit_events WHERE action_key<>'admin.people.read';

 -- Full name is the canonical profile field, never Auth metadata or a UI-only label.
 r:=public.p6_admin_command('tenant',t,'modify_profile',u,reason,'{"full_name":"Julien Cormier — recette locale"}');
 IF (SELECT full_name FROM public.profiles WHERE id=u)<>'Julien Cormier — recette locale' THEN RAISE EXCEPTION 'PROFILE_DB_FAIL';END IF;
 v:=public.p6_admin_people('tenant',t);
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v->'rows')x WHERE x->>'id'=u::text AND x->>'full_name'='Julien Cormier — recette locale') THEN RAISE EXCEPTION 'PROFILE_SECOND_READ_FAIL';END IF;
 PERFORM public.p6_admin_command('tenant',t,'modify_profile',u,reason,jsonb_build_object('full_name',old_name));

 -- Membership and scopes remain separate; canonical modules only, no role change.
 r:=public.p6_admin_command('tenant',t,'set_membership_modules',u,reason,'{"module_keys":["profile","projects"]}');
 IF (SELECT module_keys FROM public.organization_members WHERE organization_id=t AND user_id=u)<>ARRAY['profile','projects'] THEN RAISE EXCEPTION 'MEMBERSHIP_MODULES_FAIL';END IF;
 PERFORM public.p6_admin_command('tenant',t,'set_membership_modules',u,reason,jsonb_build_object('module_keys',to_jsonb(old_modules)));
 BEGIN PERFORM public.p6_admin_command('tenant',t,'set_membership_modules',u,reason,'{"module_keys":["invented_module"]}');RAISE EXCEPTION 'UNKNOWN_ENTITLEMENT_ALLOWED';EXCEPTION WHEN insufficient_privilege THEN IF position('ENTITLEMENT_DENIED' IN SQLERRM)=0 THEN RAISE;END IF;END;

 -- Canonical grant on the actual project source; no second person/legacy grant.
 r:=public.p6_admin_command('tenant',t,'create_project_grant',u,reason,jsonb_build_object('project_id',pr,'effect','allow'));
 g:=(r->'result'->>'grant_id')::uuid;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_access_grants WHERE id=g AND user_id=u AND organization_id=t AND scope_id=pr AND scope_key='project' AND permission_key='READ') THEN RAISE EXCEPTION 'GRANT_DB_FAIL';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','aal','aal1','session_id',(SELECT session_id FROM product_actors WHERE user_id=u))::text,true);
 IF NOT public.p6one_authorize(t,'projects','READ','project',pr) THEN RAISE EXCEPTION 'GRANT_AUTHORIZATION_FAIL';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated','aal','aal2','session_id',s)::text,true);
 PERFORM public.p6_admin_command('tenant',t,'revoke_project_grant',g,reason,'{}');
 IF NOT EXISTS(SELECT 1 FROM public.canonical_access_grants WHERE id=g AND revoked_at IS NOT NULL) THEN RAISE EXCEPTION 'GRANT_REVOKE_FAIL';END IF;
 IF (public.p6_admin_people('tenant',t)->>'total')::int<>5 THEN RAISE EXCEPTION 'GRANT_DUPLICATES_PERSON';END IF;
 BEGIN PERFORM public.p6_admin_command('tenant',t,'create_project_grant',u,reason,'{"project_id":"c2900000-0000-4000-8000-000000000002","effect":"allow"}');RAISE EXCEPTION 'FOREIGN_PROJECT_ALLOWED';EXCEPTION WHEN insufficient_privilege THEN IF position('TENANT_DENIED' IN SQLERRM)=0 THEN RAISE;END IF;END;

 -- No SMTP operation, no Auth account or fake SENT. Reservation is released.
 r:=public.p6_admin_command('tenant',t,'create_invitation','fac30000-0000-4000-8000-000000000003',reason,'{"email":"elise.morel.recette@asteria-industries.example","first_name":"Élise","last_name":"Morel","role":"member","module_keys":["profile","projects"]}');
 IF r->'result'->>'delivery_state'<>'READY_TO_SEND' OR (r->'result'->>'email_sent')::boolean THEN RAISE EXCEPTION 'FALSE_EMAIL_DELIVERY';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.admin_user_invitations WHERE id='fac30000-0000-4000-8000-000000000003' AND status='pending' AND sent_at IS NULL AND invited_user_id IS NULL) THEN RAISE EXCEPTION 'INVITATION_DB_FAIL';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_tenant_seats WHERE organization_id=t AND seats_used=baseline_used AND seats_reserved=baseline_reserved+1) THEN RAISE EXCEPTION 'SEAT_RESERVATION_FAIL';END IF;
 BEGIN PERFORM public.p6_admin_command('tenant',t,'create_invitation','fac30000-0000-4000-8000-000000000004',reason,'{"email":"elise.morel.recette@asteria-industries.example","role":"member","module_keys":[]}');RAISE EXCEPTION 'DUPLICATE_INVITATION_ALLOWED';EXCEPTION WHEN invalid_parameter_value THEN IF position('CONFLICT' IN SQLERRM)=0 THEN RAISE;END IF;END;
 PERFORM public.p6_admin_command('tenant',t,'cancel_invitation','fac30000-0000-4000-8000-000000000003',reason,'{}');
 IF NOT EXISTS(SELECT 1 FROM public.admin_user_invitations WHERE id='fac30000-0000-4000-8000-000000000003' AND status='revoked' AND revoked_at IS NOT NULL AND sent_at IS NULL) OR NOT EXISTS(SELECT 1 FROM public.canonical_tenant_seats WHERE organization_id=t AND seats_reserved=baseline_reserved AND seats_used=baseline_used) THEN RAISE EXCEPTION 'INVITATION_CANCEL_RELEASE_FAIL';END IF;

 -- Explicit identity comparison/confirmation. Ambiguity never auto-merges.
 BEGIN PERFORM public.p6_admin_command('tenant',t,'attach_resource','fac30000-0000-4000-8000-000000000001',reason,jsonb_build_object('user_id',u,'expected_email',email,'confirmed',false));RAISE EXCEPTION 'UNCONFIRMED_ATTACH_ALLOWED';EXCEPTION WHEN invalid_parameter_value THEN IF position('VALIDATION_ERROR' IN SQLERRM)=0 THEN RAISE;END IF;END;
 BEGIN PERFORM public.p6_admin_command('tenant',t,'attach_resource','fac30000-0000-4000-8000-000000000001',reason,jsonb_build_object('user_id',u,'expected_email','wrong@asteria-industries.example','confirmed',true));RAISE EXCEPTION 'EMAIL_CONFLICT_ALLOWED';EXCEPTION WHEN invalid_parameter_value THEN IF position('CONFLICT' IN SQLERRM)=0 THEN RAISE;END IF;END;
 PERFORM public.p6_admin_command('tenant',t,'attach_resource','fac30000-0000-4000-8000-000000000001',reason,jsonb_build_object('user_id',u,'expected_email',email,'confirmed',true));
 IF NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id='fac30000-0000-4000-8000-000000000001' AND user_id=u) THEN RAISE EXCEPTION 'ATTACH_DB_FAIL';END IF;
 BEGIN PERFORM public.p6_admin_command('tenant',t,'attach_resource','fac30000-0000-4000-8000-000000000002',reason,jsonb_build_object('user_id',u,'expected_email',email,'confirmed',true));RAISE EXCEPTION 'AMBIGUOUS_AUTO_MERGE';EXCEPTION WHEN invalid_parameter_value THEN IF position('CONFLICT' IN SQLERRM)=0 THEN RAISE;END IF;END;
 PERFORM public.p6_admin_command('tenant',t,'detach_resource','fac30000-0000-4000-8000-000000000001',reason,jsonb_build_object('user_id',u,'confirmed',true));
 IF NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id='fac30000-0000-4000-8000-000000000001' AND user_id IS NULL) THEN RAISE EXCEPTION 'DETACH_RESTORE_FAIL';END IF;

 -- Manual privacy request, never automatic erasure or mutation of Founder.
 r:=public.p6_admin_command('tenant',t,'create_privacy_request',u,reason,'{"request_type":"rectification"}');q:=(r->'result'->>'request_id')::uuid;
 IF NOT EXISTS(SELECT 1 FROM public.account_privacy_requests WHERE id=q AND user_id=u AND organization_id=t AND status='submitted') OR (r->'result'->>'automatic_processing')::boolean THEN RAISE EXCEPTION 'PRIVACY_REQUEST_FAIL';END IF;
 PERFORM public.p6_admin_command('tenant',t,'cancel_privacy_request',q,reason,'{}');
 IF NOT EXISTS(SELECT 1 FROM public.account_privacy_requests WHERE id=q AND status='cancelled' AND handled_by=a) THEN RAISE EXCEPTION 'PRIVACY_CANCEL_FAIL';END IF;
 IF (SELECT count(*) FROM public.canonical_audit_events WHERE action_key<>'admin.people.read')<>n+12 OR EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE metadata->>'reason'=reason AND (actor_user_id<>a OR organization_id<>t OR metadata->>'authority_source'<>'platform_superadmin' OR metadata->>'target_tenant'<>t::text OR result<>'success')) THEN RAISE EXCEPTION 'CANONICAL_AUDIT_FAIL';END IF;
 BEGIN PERFORM public.p6_admin_command('tenant',t,'modify_profile',a,reason,'{"full_name":"Forbidden Founder edit"}');RAISE EXCEPTION 'FOUNDER_MUTATED';EXCEPTION WHEN insufficient_privilege THEN NULL;END;

 -- Actual Owner/Admin actor and restored session, six cross-tenant boundaries.
 FOR actor IN SELECT * FROM product_actors WHERE role IN ('owner','admin') LOOP
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor.user_id,'role','authenticated','aal','aal1','session_id',actor.session_id)::text,true);
  FOR foreign_tenant IN SELECT id FROM public.organizations WHERE id<>actor.organization_id LOOP
   BEGIN PERFORM public.p6_admin_command('tenant',foreign_tenant,'modify_profile',u,reason,'{"full_name":"Cross tenant denied"}');RAISE EXCEPTION 'CROSS_TENANT_COMMAND_ALLOWED';EXCEPTION WHEN insufficient_privilege THEN IF position('TENANT_DENIED' IN SQLERRM)=0 THEN RAISE;END IF;END;
  END LOOP;
  IF actor.role='admin' THEN
   SELECT user_id INTO owner_id FROM public.organization_members WHERE organization_id=actor.organization_id AND role='owner';
   BEGIN PERFORM public.p6_admin_command('tenant',actor.organization_id,'modify_profile',owner_id,reason,'{"full_name":"Owner denied"}');RAISE EXCEPTION 'ADMIN_ESCALATED_OWNER';EXCEPTION WHEN insufficient_privilege THEN IF position('ROLE_DENIED' IN SQLERRM)=0 THEN RAISE;END IF;END;
  END IF;
 END LOOP;
 FOR actor IN SELECT * FROM product_actors WHERE role IN ('manager','member','external') LOOP
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor.user_id,'role','authenticated','aal','aal1','session_id',actor.session_id)::text,true);
  BEGIN PERFORM public.p6_admin_command('tenant',actor.organization_id,'modify_profile',u,reason,'{"full_name":"Role denied"}');RAISE EXCEPTION 'LOW_ROLE_ALLOWED';EXCEPTION WHEN insufficient_privilege THEN IF position('ROLE_DENIED' IN SQLERRM)=0 THEN RAISE;END IF;END;
 END LOOP;
 IF has_function_privilege('anon','p6one_admin.product_command(text,uuid,text,uuid,text,jsonb)','EXECUTE') OR has_function_privilege('anon','public.p6_admin_command(text,uuid,text,uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'ANON_COMMAND_ALLOWED';END IF;
 IF NOT has_function_privilege('authenticated','public.p6_admin_command(text,uuid,text,uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'AUTHENTICATED_COMMAND_NOT_GRANTED';END IF;
END $proof$;
ROLLBACK;
SELECT 'PRODUCT_OPERATORS_AUDIT_SECOND_READ_BOUNDARIES_PASS';
