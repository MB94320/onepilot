-- Invoke after the authorized manual command is active in the ADM-07/licence chain.
CREATE TABLE public.admin_user_invitations (
  organization_id uuid, email text, status text, revoked_at timestamptz,
  expires_at timestamptz, invited_user_id uuid
);
-- The runner extracts this view from the canonical LOT1 migration, unchanged.
\ir canonical-tenant-seats.fixture.sql

\ir admin-licence-manual-capacity.sql

DO $test$
DECLARE
 v_org constant uuid := 'd3600000-0000-4000-8003-000000000000';
 v_other constant uuid := 'd3600000-0000-4000-8002-000000000000';
 v_member constant uuid := '20000000-0000-4000-8000-000000000002';
 v_plan_two constant uuid := '40000000-0000-4000-8000-000000000012';
 v_plan_three constant uuid := '40000000-0000-4000-8000-000000000013';
 v_plan_four constant uuid := '40000000-0000-4000-8000-000000000014';
 v_end constant timestamptz := statement_timestamp()+interval '10 days';
 v_previous uuid;
 v_current uuid;
 v_before_acl aclitem[];
BEGIN
 INSERT INTO public.platform_plan_versions(id,version,plan_id,included_seats)
 VALUES (v_plan_two,2,'41000000-0000-4000-8000-000000000001',2),
        (v_plan_three,3,'41000000-0000-4000-8000-000000000001',3),
        (v_plan_four,4,'41000000-0000-4000-8000-000000000001',4);
 INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at)
 VALUES (v_org,v_member,'member','active',statement_timestamp()-interval '1 day');
 INSERT INTO public.admin_user_invitations
 VALUES (v_org,'OCCUPIED@example.invalid','sent',NULL,v_end,v_member),
        (v_org,'reserved@example.invalid','pending',NULL,v_end,NULL),
        (v_org,'RESERVED@example.invalid','sent',NULL,v_end,NULL),
        (v_org,'expired@example.invalid','pending',NULL,statement_timestamp()-interval '1 second',NULL),
        (v_org,'revoked@example.invalid','pending',statement_timestamp(),v_end,NULL),
        (v_other,'other-tenant@example.invalid','pending',NULL,v_end,NULL);

 -- First assignment must use the real projection, even though no preceding row exists.
 SET LOCAL ROLE authenticated;
 BEGIN
   PERFORM public.assign_platform_subscription(v_org,v_plan_two,'manual','trialing',NULL,NULL,v_end,'Fixture first licence too small');
   RAISE EXCEPTION 'ADM18 undercapacity first assignment was accepted';
 EXCEPTION WHEN invalid_parameter_value THEN
   IF SQLERRM <> 'SEAT_LIMIT_EXCEEDED' THEN RAISE; END IF;
 END;
 RESET ROLE;
 IF EXISTS (SELECT FROM public.platform_subscriptions WHERE organization_id=v_org)
    OR EXISTS (SELECT FROM public.authorization_audit_logs WHERE organization_id=v_org)
 THEN RAISE EXCEPTION 'ADM18 partial first assignment or audit'; END IF;

 SET LOCAL ROLE authenticated;
 v_previous := (public.assign_platform_subscription(v_org,v_plan_four,'manual','active',NULL,NULL,v_end,
               'Fixture valid licence with spare seat')->>'subscription_id')::uuid;
 BEGIN
   PERFORM public.assign_platform_subscription(v_org,v_plan_two,'manual','active',NULL,NULL,v_end,'Fixture dangerous reduction');
   RAISE EXCEPTION 'ADM18 licence reduction below occupied and reserved seats was accepted';
 EXCEPTION WHEN invalid_parameter_value THEN
   IF SQLERRM <> 'SEAT_LIMIT_EXCEEDED' THEN RAISE; END IF;
 END;
 RESET ROLE;
 IF (SELECT count(*) FROM public.authorization_audit_logs WHERE organization_id=v_org) <> 1
    OR NOT EXISTS (SELECT FROM public.platform_subscriptions WHERE id=v_previous AND is_current)
 THEN RAISE EXCEPTION 'ADM18 reduction altered history despite rejection'; END IF;

 SET LOCAL ROLE authenticated;
 v_current := (public.assign_platform_subscription(v_org,v_plan_three,'manual','active',NULL,NULL,v_end,
               'Fixture exact seat capacity')->>'subscription_id')::uuid;
 IF (public.assign_platform_subscription(v_org,v_plan_three,'manual','active',NULL,NULL,v_end,
        'Fixture exact seat capacity')->>'subscription_id')::uuid IS DISTINCT FROM v_current
 THEN RAISE EXCEPTION 'ADM18 exact retry changed subscription identity'; END IF;
 RESET ROLE;
 IF NOT EXISTS (SELECT FROM public.canonical_tenant_seats WHERE organization_id=v_org AND seats_limit=3
      AND seats_used=2 AND seats_reserved=1 AND seats_available=0)
    OR NOT EXISTS (SELECT FROM public.authorization_audit_logs WHERE organization_id=v_org AND resource_id=v_current
      AND metadata->>'seats_used'='2' AND metadata->>'seats_reserved'='1')
    OR (SELECT count(*) FROM public.authorization_audit_logs WHERE organization_id=v_org) <> 2
 THEN RAISE EXCEPTION 'ADM18 exact capacity counts or auditable replacement incorrect'; END IF;
END
$test$;

-- A second PostgreSQL session retains the same organization lock used by invitations.
CREATE EXTENSION IF NOT EXISTS dblink;
SELECT dblink_connect('seat_serial', 'dbname='||current_database());
SELECT dblink_exec('seat_serial','BEGIN');
SELECT dblink_exec('seat_serial',
 'UPDATE public.organizations SET slug=slug WHERE id=''d3600000-0000-4000-8003-000000000000''');
DO $lock$
BEGIN
 SET LOCAL lock_timeout='200ms';
 SET LOCAL ROLE authenticated;
 BEGIN
   PERFORM public.assign_platform_subscription(
     'd3600000-0000-4000-8003-000000000000','40000000-0000-4000-8000-000000000014',
     'manual','active',NULL,NULL,statement_timestamp()+interval '10 days','Fixture concurrent reservation lock');
   RAISE EXCEPTION 'ADM18 assignment ignored the canonical organization lock';
 EXCEPTION WHEN lock_not_available THEN NULL;
 END;
 RESET ROLE;
END
$lock$;
SELECT dblink_exec('seat_serial','ROLLBACK');
SELECT dblink_disconnect('seat_serial');

\ir admin-licence-manual-capacity-rollback.sql

DO $test$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(
       'public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)'))
      IS DISTINCT FROM '0ceb165dc54960d4e05a11c376d94759'
    OR (SELECT count(*) FROM public.authorization_audit_logs WHERE organization_id='d3600000-0000-4000-8003-000000000000') <> 2
    OR (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id='d3600000-0000-4000-8003-000000000000') <> 2
 THEN RAISE EXCEPTION 'ADM18 seat rollback changed prior definition or business history'; END IF;
END
$test$;

\echo ADM18_MANUAL_CAPACITY_PASS