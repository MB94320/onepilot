BEGIN;
DO $$ BEGIN IF current_database() NOT LIKE 'p6one_v18_lot4_%' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'WRONG_LOCAL_RUNTIME';END IF;END $$;
INSERT INTO auth.users(id,email,aud,role,raw_user_meta_data) VALUES
('b6400000-0000-4000-8000-000000000001','lea.martin@example.invalid','authenticated','authenticated','{}'),
('b6400000-0000-4000-8000-000000000002','paul.renaud@example.invalid','authenticated','authenticated','{}');
INSERT INTO public.profiles(id,email,full_name) VALUES ('b6400000-0000-4000-8000-000000000001','lea.martin@example.invalid','Léa Martin'),('b6400000-0000-4000-8000-000000000002','paul.renaud@example.invalid','Paul Renaud') ON CONFLICT(id) DO UPDATE SET full_name=excluded.full_name;
INSERT INTO auth.sessions(id,user_id,created_at,updated_at,aal) VALUES
('c6400000-0000-4000-8000-000000000001','b6400000-0000-4000-8000-000000000001',now(),now(),'aal1'),
('c6400000-0000-4000-8000-000000000002','b6400000-0000-4000-8000-000000000002',now(),now(),'aal1');
INSERT INTO public.organization_members(organization_id,user_id,role,status,module_keys) VALUES
('a5700000-0000-4000-8000-000000000001','b6400000-0000-4000-8000-000000000001','admin','active',ARRAY['admin','profile']),
('a5700000-0000-4000-8000-000000000001','b6400000-0000-4000-8000-000000000002','member','active',ARRAY['profile']);
CREATE FUNCTION pg_temp.deny(sql text,code text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN BEGIN EXECUTE sql;EXCEPTION WHEN OTHERS THEN IF position(code IN SQLERRM)>0 THEN RETURN;ELSE RAISE;END IF;END;RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING';END $$;
SELECT set_config('request.jwt.claims','{"sub":"b6400000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","session_id":"c6400000-0000-4000-8000-000000000001"}',true);
SET LOCAL ROLE authenticated;
SELECT public.p6_save_self_profile('{"firstName":"Léa","lastName":"Martin","displayName":"Léa Martin Conseil","phone":""}');
SELECT public.p6_save_self_profile('{"kind":"profile_preferences","language":"es","theme":"system","dateFormat":"yyyy-MM-dd","timezone":"Asia/Tokyo"}');
DO $$ DECLARE sessions jsonb;BEGIN
 sessions:=public.p6_self_sessions();IF jsonb_array_length(sessions)<>1 OR sessions->0->>'id'<>'c6400000-0000-4000-8000-000000000001' THEN RAISE EXCEPTION 'SESSION_LEAK';END IF;
 PERFORM pg_temp.deny('select public.p6_save_self_profile(''{"firstName":"X","lastName":"Y","displayName":"Other","phone":"","user_id":"b6400000-0000-4000-8000-000000000002"}'')','VALIDATION_ERROR');
 PERFORM pg_temp.deny('select public.p6_save_self_profile(''{"firstName":"X","lastName":"Y","displayName":"  ","phone":""}'')','VALIDATION_ERROR');
 PERFORM pg_temp.deny('select public.p6_save_self_profile(''{"kind":"profile_preferences","language":"es","theme":"system","dateFormat":"yyyy-MM-dd","timezone":"Asia/Tokyo","user_id":"foreign"}'')','VALIDATION_ERROR');
 PERFORM pg_temp.deny('select public.p6_save_self_profile(''{"kind":"profile_preferences","language":"de","theme":"system","dateFormat":"yyyy-MM-dd","timezone":"Asia/Tokyo"}'')','VALIDATION_ERROR');
 PERFORM pg_temp.deny('select public.p6_save_self_profile(''{"kind":"profile_preferences","language":"fr","theme":"white","dateFormat":"yyyy-MM-dd","timezone":"Asia/Tokyo"}'')','VALIDATION_ERROR');
 PERFORM pg_temp.deny('select public.p6_save_self_profile(''{"kind":"profile_preferences","language":"fr","theme":"dark","dateFormat":"yyyy-MM-dd","timezone":"Invalid/Zone"}'')','VALIDATION_ERROR');
 PERFORM public.p6_admin_command('tenant','a5700000-0000-4000-8000-000000000001','set_membership_role','b6400000-0000-4000-8000-000000000002','Besoin','{"role":"member"}');
 PERFORM pg_temp.deny('select public.p6_admin_command(''tenant'',''a5700000-0000-4000-8000-000000000002'',''set_membership_role'',''b6400000-0000-4000-8000-000000000002'',''Besoin'',''{"role":"member"}'')','TENANT_DENIED');
 PERFORM pg_temp.deny('select public.p6_admin_command(''tenant'',''a5700000-0000-4000-8000-000000000001'',''set_membership_role'',''b6400000-0000-4000-8000-000000000002'',E'' \t\n '',''{"role":"member"}'')','VALIDATION_ERROR');
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT full_name FROM public.profiles WHERE id='b6400000-0000-4000-8000-000000000001')<>'Léa Martin Conseil' THEN RAISE EXCEPTION 'CANONICAL_SAVE_MISSING';END IF;
 IF (SELECT raw_user_meta_data->>'full_name' FROM auth.users WHERE id='b6400000-0000-4000-8000-000000000001')<>'Léa Martin Conseil' THEN RAISE EXCEPTION 'AUTH_SYNC_MISSING';END IF;
 IF (SELECT full_name FROM public.profiles WHERE id='b6400000-0000-4000-8000-000000000002')<>'Paul Renaud' THEN RAISE EXCEPTION 'CROSS_USER_WRITE';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE actor_user_id='b6400000-0000-4000-8000-000000000001' AND action_key='profile.self_updated') THEN RAISE EXCEPTION 'SELF_AUDIT_MISSING';END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id='b6400000-0000-4000-8000-000000000001' AND raw_user_meta_data @> '{"language":"es","theme":"system","date_format":"yyyy-MM-dd","timezone":"Asia/Tokyo"}') THEN RAISE EXCEPTION 'PREFERENCES_NOT_PERSISTED';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE actor_user_id='b6400000-0000-4000-8000-000000000001' AND action_key='profile.preferences_updated') THEN RAISE EXCEPTION 'PREFERENCES_AUDIT_MISSING';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE action_key='admin.set_membership_role' AND metadata->>'reason'='Besoin') THEN RAISE EXCEPTION 'REASON_LOST';END IF;
END $$;
SET LOCAL ROLE anon;
SELECT pg_temp.deny('select public.p6_profile_capabilities()','permission denied');
RESET ROLE;
ROLLBACK;
SELECT 'LOT4_SELF_REASON_ISOLATION_AUDIT_PASS';
