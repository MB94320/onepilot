BEGIN;
DO $$ BEGIN IF current_database() NOT LIKE 'p6one_v18_lot5_%' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'WRONG_LOCAL_RUNTIME';END IF;END $$;
CREATE FUNCTION pg_temp.deny(sql text,code text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN BEGIN EXECUTE sql;EXCEPTION WHEN OTHERS THEN IF position(code IN SQLERRM)>0 THEN RETURN;ELSE RAISE;END IF;END;RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING: %',sql;END $$;
INSERT INTO auth.users(id,email,aud,role,raw_user_meta_data) SELECT ('b6500000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'commercial.'||n||'@example.invalid','authenticated','authenticated','{}' FROM generate_series(1,4)n;
INSERT INTO auth.sessions(id,user_id,created_at,updated_at,aal) SELECT ('c6500000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,('b6500000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,now(),now(),'aal1' FROM generate_series(1,4)n;
INSERT INTO public.organization_members(organization_id,user_id,role,status,module_keys) VALUES
('a5700000-0000-4000-8000-000000000001','b6500000-0000-4000-8000-000000000001','admin','active',ARRAY['admin','subscriptions']),
('a5700000-0000-4000-8000-000000000002','b6500000-0000-4000-8000-000000000002','admin','active',ARRAY['admin','subscriptions']),
('a5700000-0000-4000-8000-000000000003','b6500000-0000-4000-8000-000000000003','owner','active',ARRAY['admin','subscriptions']),
('a5700000-0000-4000-8000-000000000001','b6500000-0000-4000-8000-000000000004','member','active',ARRAY['subscriptions']);
-- Local synthetic founder authority; never touches real Founder MFA or remote registry.
INSERT INTO public.platform_superadmins(user_id,reason,t0_reference,approved_by,governance_context) VALUES('b6500000-0000-4000-8000-000000000004','Local LOT5 proof','Local LOT5 proof','b6500000-0000-4000-8000-000000000004','dev_founder_self_approval');
SELECT set_config('request.jwt.claims','{"sub":"b6500000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1","session_id":"c6500000-0000-4000-8000-000000000004"}',true);
-- Guarantees on local historical launch subscriptions exercise metadata isolation, no current reassignment.
INSERT INTO public.platform_subscriptions(id,organization_id,plan_version_id,billing_cycle,status,starts_at,is_current,source,reason,created_by)
SELECT ('d6500000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,('a5700000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'f6500000-0000-4000-8000-000000000001','monthly','active',now()+make_interval(days=>n),false,'manual_admin','Local guarantee proof','b6500000-0000-4000-8000-000000000004' FROM generate_series(1,3)n;
INSERT INTO p6one_commercial.price_guarantees(organization_id,subscription_id,pricing_version,billing_cycle,promotional_price_cents,promotion_started_at,promotion_guaranteed_until,promotion_source,reason,created_by)
SELECT organization_id,id,plan_version_id,billing_cycle,990,starts_at,(starts_at AT TIME ZONE 'UTC'+interval '12 months') AT TIME ZONE 'UTC','P6ONE_LAUNCH','Local proof','b6500000-0000-4000-8000-000000000004' FROM public.platform_subscriptions WHERE id BETWEEN 'd6500000-0000-4000-8000-000000000001' AND 'd6500000-0000-4000-8000-000000000003';
SET LOCAL ROLE authenticated;
DO $$ DECLARE r jsonb;tenant uuid;BEGIN
 r:=public.p6_subscription_foundation('platform',NULL);IF (SELECT count(DISTINCT x->>'organization_id') FROM jsonb_array_elements(r->'subscriptions')x)<>3 THEN RAISE EXCEPTION 'PLATFORM_SCOPE';END IF;
 FOR tenant IN SELECT ('a5700000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid FROM generate_series(1,3)n LOOP
  r:=public.p6_subscription_foundation('tenant',tenant);
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'subscriptions')x WHERE x->>'organization_id'<>tenant::text) OR EXISTS(SELECT 1 FROM jsonb_array_elements(r->'guarantees')x WHERE x->>'organization_id'<>tenant::text) OR jsonb_array_length(r->'discounts')<>0 THEN RAISE EXCEPTION 'FOUNDER_TENANT_METADATA_LEAK';END IF;
 END LOOP;
 PERFORM pg_temp.deny('select public.p6_subscription_foundation(''self'',''a5700000-0000-4000-8000-000000000002'')','TENANT_DENIED');
END $$;
RESET ROLE;
DO $$ DECLARE n integer;foreign_n integer;r jsonb;claims jsonb;own uuid;other uuid;BEGIN
 FOR n IN 1..3 LOOP
  own:=('a5700000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid;
  claims:=jsonb_build_object('sub','b6500000-0000-4000-8000-'||lpad(n::text,12,'0'),'role','authenticated','aal','aal1','session_id','c6500000-0000-4000-8000-'||lpad(n::text,12,'0'));
  PERFORM set_config('request.jwt.claims',claims::text,true);SET LOCAL ROLE authenticated;
  r:=public.p6_subscription_foundation('self',own);
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'subscriptions')x WHERE x->>'organization_id'<>own::text) OR EXISTS(SELECT 1 FROM jsonb_array_elements(r->'guarantees')x WHERE x->>'organization_id'<>own::text) THEN RAISE EXCEPTION 'SELF_METADATA_LEAK';END IF;
  PERFORM pg_temp.deny('select public.p6_subscription_foundation(''platform'',NULL)','ROLE_DENIED');
  FOR foreign_n IN 1..3 LOOP IF foreign_n<>n THEN
   other:=('a5700000-0000-4000-8000-'||lpad(foreign_n::text,12,'0'))::uuid;
   PERFORM pg_temp.deny(format('select public.p6_subscription_foundation(''tenant'',%L)',other),'TENANT_DENIED');
   PERFORM pg_temp.deny(format('select public.p6_subscription_command(''tenant'',%L,''cancel'',NULL,''{}'',''Besoin'')',other),'TENANT_DENIED');
  END IF;END LOOP;
  PERFORM pg_temp.deny('select * from p6one_commercial.education_eligibilities','permission denied');RESET ROLE;
 END LOOP;
END $$;
-- Licence contract 10 / used 8 / reserved 1 / available 1, independent of technical 50.
RESET ROLE;
INSERT INTO auth.users(id,email,aud,role,raw_user_meta_data) VALUES('b6500000-0000-4000-8000-000000000005','commercial.5@example.invalid','authenticated','authenticated','{}');
INSERT INTO public.organization_members(organization_id,user_id,role,status,module_keys) VALUES('a5700000-0000-4000-8000-000000000001','b6500000-0000-4000-8000-000000000005','member','active',ARRAY['projects']);
INSERT INTO public.admin_user_invitations(organization_id,email,intended_role,invited_by,reason) VALUES('a5700000-0000-4000-8000-000000000001','license.reservation@example.invalid','member','b6500000-0000-4000-8000-000000000004','Local licence reservation');
SELECT set_config('request.jwt.claims','{"sub":"b6500000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1","session_id":"c6500000-0000-4000-8000-000000000004"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE sub uuid;r jsonb;BEGIN
 SELECT id INTO sub FROM public.platform_subscriptions WHERE organization_id='a5700000-0000-4000-8000-000000000001' AND is_current;
 PERFORM public.p6_subscription_command('platform','a5700000-0000-4000-8000-000000000001','set_licensed_seats',sub,'{"licensed_seats":10}','Contrat synthétique');
 r:=public.p6_subscription_foundation('tenant','a5700000-0000-4000-8000-000000000001')->'licenses'->0;
 IF r->>'licensed_seats'<>'10' OR r->>'used_seats'<>'8' OR r->>'reserved_seats'<>'1' OR r->>'available_seats'<>'1' OR r->>'technical_limit'<>'50' THEN RAISE EXCEPTION 'LICENSE_ACCOUNTING_DIVERGENCE: %',r;END IF;
END $$;
RESET ROLE;
-- LOCAL versions only, same historical subscriptions; no remote reassignment.
SET LOCAL ROLE authenticated;
SELECT public.p6_subscription_command('platform','a5700000-0000-4000-8000-000000000002','set_licensed_seats',(SELECT id FROM public.platform_subscriptions WHERE organization_id='a5700000-0000-4000-8000-000000000002' AND is_current),'{"licensed_seats":5}','Contrat synthétique Pro');
RESET ROLE;
UPDATE public.platform_subscriptions SET plan_version_id='f6500000-0000-4000-8000-000000000003' WHERE organization_id='a5700000-0000-4000-8000-000000000001' AND is_current;
UPDATE public.platform_subscriptions SET plan_version_id='f6500000-0000-4000-8000-000000000002' WHERE organization_id='a5700000-0000-4000-8000-000000000002' AND is_current;
SET CONSTRAINTS lot5_validate_subscription_licenses IMMEDIATE;
SELECT pg_temp.deny('UPDATE public.platform_subscriptions SET plan_version_id=''f6500000-0000-4000-8000-000000000002'' WHERE organization_id=''a5700000-0000-4000-8000-000000000003'' AND is_current','LICENSE_CONTRACT_REQUIRED');
SET CONSTRAINTS lot5_validate_subscription_licenses DEFERRED;
DO $$ DECLARE record_json jsonb;known_id uuid;changed integer;r jsonb;BEGIN
 SELECT to_jsonb(a),a.id INTO record_json,known_id FROM public.project_audits a WHERE organization_id='a5700000-0000-4000-8000-000000000002' LIMIT 1;
 IF known_id IS NULL THEN RAISE EXCEPTION 'QUALITY_FIXTURE_REQUIRED';END IF;
 PERFORM set_config('request.jwt.claims','{"sub":"b6500000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"c6500000-0000-4000-8000-000000000002"}',true);
 SET LOCAL ROLE authenticated;
 IF NOT public.p6_feature_authorized('a5700000-0000-4000-8000-000000000002','resources.capacity') OR NOT public.p6_feature_authorized('a5700000-0000-4000-8000-000000000002','quality.risks') OR public.p6_feature_authorized('a5700000-0000-4000-8000-000000000002','quality.capa') THEN RAISE EXCEPTION 'PRO_CAPACITY_QUALITY_DIVERGENCE';END IF;
 IF EXISTS(SELECT 1 FROM public.project_audits WHERE id=known_id) OR EXISTS(SELECT 1 FROM public.project_nonconformities WHERE organization_id='a5700000-0000-4000-8000-000000000002') THEN RAISE EXCEPTION 'PRO_ADVANCED_QUALITY_READ_LEAK';END IF;
 UPDATE public.project_audits SET decision='Forbidden local edit' WHERE id=known_id;GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>0 THEN RAISE EXCEPTION 'PRO_ADVANCED_WRITE_LEAK';END IF;
 DELETE FROM public.project_audits WHERE id=known_id;GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>0 THEN RAISE EXCEPTION 'PRO_ADVANCED_DELETE_LEAK';END IF;
 PERFORM pg_temp.deny(format('INSERT INTO public.project_audits SELECT (jsonb_populate_record(NULL::public.project_audits,%L::jsonb)).*',(record_json||jsonb_build_object('id',gen_random_uuid()))::text),'row-level security');
 PERFORM pg_temp.deny(format('select public.refresh_project_audit_score(%L)',known_id),'ENTITLEMENT_DENIED');
 IF public.p6_feature_authorized('a5700000-0000-4000-8000-000000000001','quality.capa') THEN RAISE EXCEPTION 'CROSS_TENANT_FEATURE_LEAK';END IF;
 RESET ROLE;
 PERFORM set_config('request.jwt.claims','{"sub":"b6500000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","session_id":"c6500000-0000-4000-8000-000000000001"}',true);
 SET LOCAL ROLE authenticated;
 IF NOT public.p6_feature_authorized('a5700000-0000-4000-8000-000000000001','quality.capa') OR NOT EXISTS(SELECT 1 FROM public.project_audits WHERE organization_id='a5700000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'BUSINESS_ADVANCED_QUALITY_DENIED';END IF;
 r:=public.p6_subscription_foundation('tenant','a5700000-0000-4000-8000-000000000001');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'licenses')x WHERE x->>'organization_id'<>'a5700000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'LICENSE_CONTRACT_METADATA_LEAK';END IF;
 RESET ROLE;
 PERFORM set_config('request.jwt.claims','{"sub":"b6500000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1","session_id":"c6500000-0000-4000-8000-000000000004"}',true);
END $$;
-- Membership/invitation writes cannot exceed paid licences even though technical ceiling is 50.
DO $$ BEGIN
 INSERT INTO public.admin_user_invitations(organization_id,email,intended_role,invited_by,reason) VALUES('a5700000-0000-4000-8000-000000000001','license.second@example.invalid','member','b6500000-0000-4000-8000-000000000004','Local reservation');
 PERFORM pg_temp.deny('INSERT INTO public.admin_user_invitations(organization_id,email,intended_role,invited_by,reason) VALUES(''a5700000-0000-4000-8000-000000000001'',''license.third@example.invalid'',''member'',''b6500000-0000-4000-8000-000000000004'',''Local denial'')','LICENSE_LIMIT');
 UPDATE public.admin_user_invitations SET status='revoked',revoked_at=now() WHERE email='license.second@example.invalid';
 IF (p6one_commercial.licenses((SELECT id FROM public.platform_subscriptions WHERE organization_id='a5700000-0000-4000-8000-000000000001' AND is_current))->>'available_seats')::integer<>1 THEN RAISE EXCEPTION 'CANCEL_DID_NOT_RELEASE_LICENSE';END IF;
END $$;
-- Removing LOCAL founder registration proves Member refusal without bypassing context guards.
DELETE FROM public.platform_superadmins WHERE user_id='b6500000-0000-4000-8000-000000000004';
SELECT set_config('request.jwt.claims','{"sub":"b6500000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1","session_id":"c6500000-0000-4000-8000-000000000004"}',true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.deny('select public.p6_subscription_foundation(''tenant'',''a5700000-0000-4000-8000-000000000001'')','ROLE_DENIED');
RESET ROLE;
UPDATE public.organization_members SET role='manager' WHERE user_id='b6500000-0000-4000-8000-000000000004';
SET LOCAL ROLE authenticated;
SELECT pg_temp.deny('select public.p6_subscription_foundation(''tenant'',''a5700000-0000-4000-8000-000000000001'')','ROLE_DENIED');
RESET ROLE;
INSERT INTO public.platform_superadmins(user_id,reason,t0_reference,approved_by,governance_context) VALUES('b6500000-0000-4000-8000-000000000004','Local LOT5 proof','Local LOT5 proof','b6500000-0000-4000-8000-000000000004','dev_founder_self_approval');
-- Only one real Solo seat in the capacity scenario; synthetic admin C removed locally.
DELETE FROM public.organization_members WHERE user_id='b6500000-0000-4000-8000-000000000003';
SET LOCAL ROLE authenticated;
DO $$ DECLARE s uuid;r jsonb;change uuid;BEGIN
 SELECT id INTO s FROM public.platform_subscriptions WHERE organization_id='a5700000-0000-4000-8000-000000000003' AND is_current;
 r:=public.p6_subscription_command('platform','a5700000-0000-4000-8000-000000000003','upgrade',s,'{"target_version":"f6500000-0000-4000-8000-000000000002","billing_cycle":"monthly"}','Projet pro');
 s:=(r->>'subscription_id')::uuid;
 r:=public.p6_subscription_command('tenant','a5700000-0000-4000-8000-000000000003','downgrade',s,jsonb_build_object('target_version','f6500000-0000-4000-8000-000000000001','effective_at',now()+interval '30 days'),'Retour Solo');change:=(r->>'change_id')::uuid;
 PERFORM pg_temp.deny(format('select public.p6_subscription_command(''platform'',''a5700000-0000-4000-8000-000000000003'',''apply_change'',%L,%L,''Besoin'')',s,jsonb_build_object('change_id',change)),'NOT_DUE');
 PERFORM public.p6_subscription_command('platform','a5700000-0000-4000-8000-000000000003','cancel_change',s,jsonb_build_object('change_id',change),'Annulation');
 PERFORM public.p6_subscription_command('platform','a5700000-0000-4000-8000-000000000003','cancel',s,jsonb_build_object('effective_at',now()+interval '30 days'),'Fin prévue');
 PERFORM public.p6_subscription_command('platform','a5700000-0000-4000-8000-000000000003','reactivate',s,'{}','Maintien');
 PERFORM pg_temp.deny(format('select public.p6_subscription_command(''tenant'',''a5700000-0000-4000-8000-000000000001'',''cancel'',%L,''{}'',''Besoin'')',s),'TENANT_DENIED');
END $$;
RESET ROLE;
DO $$ BEGIN
 PERFORM pg_temp.deny('update public.platform_plan_versions set price_monthly=1 where id=''f6500000-0000-4000-8000-000000000002''','PUBLISHED_PRICING_IMMUTABLE');
 PERFORM pg_temp.deny('update public.canonical_plan_entitlements set enabled=false where plan_version_id=''f6500000-0000-4000-8000-000000000002''','SUBSCRIBED_ENTITLEMENTS_IMMUTABLE');
 IF NOT EXISTS(SELECT 1 FROM p6one_commercial.discount_versions WHERE price_cents=799 AND status='DRAFT') THEN RAISE EXCEPTION 'EDUCATION_NOT_DRAFT';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE action_key='subscription.upgrade' AND metadata->>'reason'='Projet pro') OR NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE action_key='subscription.reactivate') THEN RAISE EXCEPTION 'AUDIT_MISSING';END IF;
 IF (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id='a5700000-0000-4000-8000-000000000003' AND is_current)<>1 THEN RAISE EXCEPTION 'CURRENT_SUBSCRIPTION_CONFLICT';END IF;
 IF EXISTS(SELECT 1 FROM public.platform_plan_versions WHERE version=3 AND trial_days<>15) THEN RAISE EXCEPTION 'TRIAL_NOT_15';END IF;
 PERFORM pg_temp.deny('insert into p6one_commercial.education_eligibilities(organization_id,user_id,status,verified_at,verification_method,verified_by) values(''a5700000-0000-4000-8000-000000000003'',''b6500000-0000-4000-8000-000000000003'',''VERIFIED'',now(),''manual'',''b6500000-0000-4000-8000-000000000004'')','check constraint');
 INSERT INTO p6one_commercial.education_eligibilities(organization_id,user_id,status,verified_at,valid_until,verification_method,verified_by) VALUES('a5700000-0000-4000-8000-000000000003','b6500000-0000-4000-8000-000000000003','EXPIRED',now()-interval '365 days',now()-interval '1 day','manual','b6500000-0000-4000-8000-000000000004');
 IF NOT EXISTS(SELECT 1 FROM public.platform_subscriptions WHERE organization_id='a5700000-0000-4000-8000-000000000003' AND is_current AND status='active') THEN RAISE EXCEPTION 'EDUCATION_EXPIRY_REMOVED_ACCESS';END IF;
 UPDATE p6one_commercial.discount_versions SET status='ACTIVE',effective_from=now();
 PERFORM pg_temp.deny('update p6one_commercial.discount_versions set price_cents=1','DISCOUNT_VERSION_IMMUTABLE');
 PERFORM pg_temp.deny('update p6one_commercial.discount_versions set status=''DRAFT''','DISCOUNT_VERSION_IMMUTABLE');
END $$;
DO $$ DECLARE used_before bigint;BEGIN
 SELECT seats_used INTO used_before FROM public.canonical_tenant_seats WHERE organization_id='a5700000-0000-4000-8000-000000000001';
 UPDATE public.organization_members SET ends_at=now()-interval '1 second',starts_at=now()-interval '1 day' WHERE user_id='b6500000-0000-4000-8000-000000000001';
 IF (SELECT seats_used FROM public.canonical_tenant_seats WHERE organization_id='a5700000-0000-4000-8000-000000000001')<>used_before-1 THEN RAISE EXCEPTION 'EXPIRED_MEMBERSHIP_SEAT';END IF;
END $$;
SET LOCAL ROLE anon;
SELECT pg_temp.deny('select public.p6_subscription_foundation(''platform'',NULL)','permission denied');
RESET ROLE;
ROLLBACK;
SELECT 'LOT5_LIFECYCLE_ISOLATION_AUDIT_PASS';
