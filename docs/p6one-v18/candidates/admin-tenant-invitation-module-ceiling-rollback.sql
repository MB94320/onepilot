-- The preparatory schema may be removed only while no restrictions are recorded.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
LOCK TABLE p6one_admin_invite_claim.membership_module_ceilings IN ACCESS EXCLUSIVE MODE;

DO $preflight$
BEGIN
 IF EXISTS(SELECT FROM p6one_admin_invite_claim.membership_module_ceilings)
 THEN RAISE EXCEPTION 'ADM_INVITE_MODULE_CEILING_POPULATED'; END IF;
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure(
       'p6one_admin_invite_claim.module_excluded(uuid,uuid,text)')) IS DISTINCT FROM '0fc4d06f1eb0bfa675e5a4250dd88886'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure(
       'p6one_admin_invite_claim.bind_partial_module_ceiling(uuid,uuid,text)')) IS DISTINCT FROM 'd804dc4e5513e5b67957d4503892bda1'
 THEN RAISE EXCEPTION 'ADM_INVITE_MODULE_CEILING_ROLLBACK_DRIFT'; END IF;
END
$preflight$;

DROP FUNCTION p6one_admin_invite_claim.bind_partial_module_ceiling(uuid,uuid,text);
DROP FUNCTION p6one_admin_invite_claim.module_excluded(uuid,uuid,text);
DROP TABLE p6one_admin_invite_claim.membership_module_ceilings;
COMMIT;
