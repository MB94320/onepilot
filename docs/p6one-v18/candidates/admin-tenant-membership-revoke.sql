-- Terminate an internal membership using the existing tenant Administration command.
-- Apply after the membership expiry lot. A revoked membership remains in the administrative record.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE
 v_target regprocedure;
 v_definition text;
 v_line_ending text;
 v_old text;
 v_new text;
 routine record;
 anchor record;
BEGIN
 IF md5(pg_get_functiondef(to_regprocedure('p6one_admin_membership.require_authority(uuid)')))
      IS DISTINCT FROM '60ab870969d7b3a589329d376d84aaf3'
    OR md5(pg_get_functiondef(to_regprocedure('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)')))
      IS DISTINCT FROM 'c093205891bbafcf5fb9b057ec186215'
 THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_REVOKE_AUTHORITY_DRIFT'; END IF;

 FOR routine IN SELECT * FROM (VALUES
  ('operation','p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)','d51f50cfe2cbd3ffc69b9f6268fb0d58','0423091a3f7cdcd81447badae40ae6ae'),
  ('cap','public.p6_admin_membership_capabilities(uuid)','c1f1aa80b904efda66067dc32fda7765','017c08765f7cd5cd7f59367366ab744f'),
  ('history','p6one_admin_membership.read_history(uuid,uuid)','4550784bc15bf9245a882e071c0f0ef2','423b4bd2330f58bb0e58398b64e233b1'),
  ('page','p6one_admin_membership.read_history_page(uuid,uuid,timestamptz,bigint)','a45b00f97c05e0b75b452819b1e55d1d','0df6cd272c20046d6f30c782248fc0ae')
 ) AS definitions(key,signature,before_hash,after_hash)
 LOOP
  v_target:=to_regprocedure(routine.signature);
  IF v_target IS NULL OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM routine.before_hash
  THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_REVOKE_BASELINE_DRIFT: %',routine.key; END IF;
  v_definition:=pg_get_functiondef(v_target);
  v_line_ending:=CASE WHEN strpos(v_definition,chr(13)||chr(10))>0 THEN chr(13)||chr(10) ELSE chr(10) END;
  FOR anchor IN SELECT * FROM (VALUES
   ('operation',0,$old$('suspend_membership','reactivate_membership','set_membership_role','set_membership_expiry')$old$,$new$('suspend_membership','reactivate_membership','set_membership_role','set_membership_expiry','revoke_membership')$new$),
   ('operation',1,$old$    OR (v_member.ends_at IS NOT NULL AND v_member.ends_at<=v_now)$old$,$new$    OR (p_action<>'revoke_membership' AND v_member.ends_at IS NOT NULL AND v_member.ends_at<=v_now)$new$),
   ('operation',2,$old$ v_before := jsonb_build_object('status',v_member.status,'suspended_at',v_member.suspended_at);
 IF p_action='set_membership_expiry' THEN$old$,$new$ v_before := jsonb_build_object('status',v_member.status,'suspended_at',v_member.suspended_at);
 IF p_action='revoke_membership' THEN
   IF v_member.role NOT IN ('manager','member','user')
   THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF v_member.status IS NULL OR v_member.status NOT IN ('active','suspended')
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   v_before := v_before||jsonb_build_object('revoked_at',v_member.revoked_at);
   UPDATE public.organization_members SET status='revoked',revoked_at=v_now,suspended_at=NULL
   WHERE organization_id=p_tenant AND user_id=p_target
   RETURNING status,revoked_at,suspended_at INTO STRICT v_member.status,v_member.revoked_at,v_member.suspended_at;
 ELSIF p_action='set_membership_expiry' THEN$new$),
   ('operation',3,$old$   v_result := v_result||jsonb_build_object('ends_at',v_member.ends_at);
 END IF;$old$,$new$   v_result := v_result||jsonb_build_object('ends_at',v_member.ends_at);
 ELSIF p_action='revoke_membership' THEN
   v_result := v_result||jsonb_build_object('revoked_at',v_member.revoked_at);
 END IF;$new$),
   ('cap',0,$old$('suspend_membership','reactivate_membership','set_membership_role','set_membership_expiry')$old$,$new$('suspend_membership','reactivate_membership','set_membership_role','set_membership_expiry','revoke_membership')$new$),
   ('history',0,$old$('admin.suspend_membership','admin.reactivate_membership','admin.set_membership_expiry')$old$,$new$('admin.suspend_membership','admin.reactivate_membership','admin.set_membership_expiry','admin.revoke_membership')$new$),
   ('page',0,$old$('admin.suspend_membership','admin.reactivate_membership','admin.set_membership_expiry')$old$,$new$('admin.suspend_membership','admin.reactivate_membership','admin.set_membership_expiry','admin.revoke_membership')$new$)
  ) AS changes(key,sequence,old_text,new_text) WHERE key=routine.key ORDER BY sequence
  LOOP
   v_old:=replace(anchor.old_text,chr(10),v_line_ending);
   v_new:=replace(anchor.new_text,chr(10),v_line_ending);
   IF cardinality(string_to_array(v_definition,v_old)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_REVOKE_ANCHOR_DRIFT: %/%',routine.key,anchor.sequence; END IF;
   v_definition:=replace(v_definition,v_old,v_new);
  END LOOP;
  EXECUTE v_definition;
  IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM routine.after_hash
  THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_REVOKE_RESULT_DRIFT: %',routine.key; END IF;
 END LOOP;
END
$patch$;
-- Retain historical combinations of status and revoked_at while preventing any change to a completed revocation.
CREATE FUNCTION p6one_admin_membership.reject_revoked_transition()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $guard$
BEGIN
 RAISE EXCEPTION 'ADM_MEMBERSHIP_REVOCATION_TERMINAL' USING ERRCODE='23514';
END
$guard$;
REVOKE ALL ON FUNCTION p6one_admin_membership.reject_revoked_transition() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER organization_members_revocation_terminal
 AFTER UPDATE ON public.organization_members FOR EACH ROW
 WHEN ((OLD.revoked_at IS NOT NULL OR OLD.status='revoked') AND
       (NEW.status IS DISTINCT FROM OLD.status OR NEW.revoked_at IS DISTINCT FROM OLD.revoked_at))
 EXECUTE FUNCTION p6one_admin_membership.reject_revoked_transition();
NOTIFY pgrst,'reload schema';
COMMIT;
