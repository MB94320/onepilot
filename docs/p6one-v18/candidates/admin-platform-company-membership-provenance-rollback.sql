-- Recognize the original membership proved by the accepted canonical invitation in the exact tenant.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $company_membership_provenance$
DECLARE
 v_definition text;
 v_old text;
 v_new text;
BEGIN
 SELECT pg_get_functiondef(oid) INTO v_definition FROM pg_proc
 WHERE oid=to_regprocedure('p6one_admin_organization_members.read_page(uuid,uuid)') AND md5(prosrc)='dd0a829ad2ceb870913e65152251cc0e';
 IF v_definition IS NULL THEN RAISE EXCEPTION 'Unexpected definition for p6one_admin_organization_members.read_page(uuid,uuid)'; END IF;
 v_old:=$signature$p6one_admin_company_administrator.eligible_membership_target(m.organization_id,m.user_id,v_now)$signature$;
 v_new:=$signature$p6one_admin_company_administrator.eligible_account(m.user_id,v_now)$signature$;
 IF (length(v_definition)-length(replace(v_definition,v_old,'')))/length(v_old)<>2
 THEN RAISE EXCEPTION 'Unexpected source anchors for p6one_admin_organization_members.read_page(uuid,uuid)'; END IF;
 EXECUTE replace(v_definition,v_old,v_new);
 IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_organization_members.read_page(uuid,uuid)') AND md5(prosrc)='fbf766a8bd190867e5b8f94578f9bc37')
 THEN RAISE EXCEPTION 'Unexpected resulting definition for p6one_admin_organization_members.read_page(uuid,uuid)'; END IF;
 SELECT pg_get_functiondef(oid) INTO v_definition FROM pg_proc
 WHERE oid=to_regprocedure('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)') AND md5(prosrc)='39e58eed18b2a4f3fbbf013e74660b64';
 IF v_definition IS NULL THEN RAISE EXCEPTION 'Unexpected definition for p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'; END IF;
 v_old:=$signature$p6one_admin_company_administrator.eligible_membership_target(p_tenant,p_target,v_now)$signature$;
 v_new:=$signature$p6one_admin_company_administrator.eligible_account(p_target,v_now)$signature$;
 IF (length(v_definition)-length(replace(v_definition,v_old,'')))/length(v_old)<>1
 THEN RAISE EXCEPTION 'Unexpected source anchors for p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'; END IF;
 EXECUTE replace(v_definition,v_old,v_new);
 IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)') AND md5(prosrc)='f3022b6b2ed926f2fee91a37c7dfe446')
 THEN RAISE EXCEPTION 'Unexpected resulting definition for p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'; END IF;
END
$company_membership_provenance$;
DROP FUNCTION p6one_admin_company_administrator.eligible_membership_target(uuid,uuid,timestamptz);
COMMIT;
