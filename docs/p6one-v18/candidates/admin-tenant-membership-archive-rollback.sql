-- Disable the archival command and read contract. The immutable audit entries remain.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $rollback$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)');
 v_definition text:=pg_get_functiondef(v_target);
 v_line_ending text;
 v_begin text;
 v_finish text;
 v_start integer;
 v_end integer;
 v_actions constant text:=$actions$'set_membership_expiry','revoke_membership','archive_membership')$actions$;
BEGIN
 IF v_definition IS NULL OR cardinality(string_to_array(v_definition,v_actions)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_ARCHIVE_ROLLBACK_DRIFT'; END IF;
 v_line_ending:=CASE WHEN strpos(v_definition,chr(13)||chr(10))>0 THEN chr(13)||chr(10) ELSE chr(10) END;
 v_begin:=v_line_ending||$start$ IF p_action='archive_membership' THEN$start$||v_line_ending;
 v_finish:=v_line_ending||$stop$ IF v_member.revoked_at IS NOT NULL OR v_member.starts_at IS NULL OR v_member.starts_at>v_now$stop$;
 IF cardinality(string_to_array(v_definition,v_begin)) IS DISTINCT FROM 2
    OR cardinality(string_to_array(v_definition,v_finish)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_ARCHIVE_ROLLBACK_ANCHOR_DRIFT'; END IF;
 v_start:=strpos(v_definition,v_begin);
 v_end:=strpos(v_definition,v_finish);
 IF v_end<=v_start THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_ARCHIVE_ROLLBACK_ANCHOR_ORDER'; END IF;
 v_definition:=overlay(v_definition placing '' from v_start for v_end-v_start);
 EXECUTE replace(v_definition,v_actions,$actions$'set_membership_expiry','revoke_membership')$actions$);
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_target)
    IS DISTINCT FROM '0423091a3f7cdcd81447badae40ae6ae'
 THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_ARCHIVE_ROLLBACK_RESULT_DRIFT'; END IF;
END
$rollback$;

DROP FUNCTION public.p6_admin_membership_archive_status(uuid,uuid);
DROP FUNCTION p6one_admin_membership.read_archive(uuid,uuid);
DROP INDEX public.canonical_audit_membership_archive_idx;
NOTIFY pgrst,'reload schema';
COMMIT;
