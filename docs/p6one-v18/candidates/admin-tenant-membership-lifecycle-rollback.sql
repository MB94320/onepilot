-- Withdraws the two endpoints supplied by this candidate without changing memberships or audit.
BEGIN;
SET LOCAL lock_timeout = '3s';

DO $preflight$
DECLARE
 expected record;
 definition text;
BEGIN
 FOR expected IN SELECT * FROM (VALUES
   ('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)','2c5a9b9b2bde156621d7ffdc63e2126d8f849bf37190f39147bbb6094dd01263'),
   ('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)','519affffc6296c6562d67be14be92bb858856d5bd83ac8fe6f8b569acb499d92'),
   ('public.p6_admin_membership_capabilities(uuid)','6e14e76809d115c12a20795a4e7bf186a2fa3afb2cb128639a607e004dcb11eb'),
   ('p6one_admin_membership.require_authority(uuid)','4c2cb76625880421cdc0fa2973863658f655e5a73b254eb425ed880ce50482c8')
 ) AS functions(signature,sha256)
 LOOP
   definition := pg_get_functiondef(to_regprocedure(expected.signature));
   IF definition IS NULL OR encode(sha256(convert_to(definition,'UTF8')),'hex') <> expected.sha256
   THEN RAISE EXCEPTION 'ADMIN_MEMBERSHIP_LIFECYCLE_ROLLBACK_DRIFT'; END IF;
 END LOOP;
END
$preflight$;

DROP FUNCTION public.p6_admin_membership_capabilities(uuid);
DROP FUNCTION public.p6_admin_command(text,uuid,text,uuid,text,jsonb);
DROP FUNCTION p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb);
DROP FUNCTION p6one_admin_membership.require_authority(uuid);
DROP SCHEMA p6one_admin_membership;

NOTIFY pgrst, 'reload schema';
COMMIT;
