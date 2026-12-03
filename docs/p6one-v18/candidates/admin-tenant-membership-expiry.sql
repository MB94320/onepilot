-- Add first expiry and extensions to active internal memberships using the existing tenant command.
-- Apply after the external-role transition and pagination of membership history.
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
 THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_EXPIRY_AUTHORITY_DRIFT'; END IF;

 FOR routine IN SELECT * FROM (VALUES
  ('operation','p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)','9b335fad4ebb692deea168983a1f23f9','d51f50cfe2cbd3ffc69b9f6268fb0d58'),
  ('cap','public.p6_admin_membership_capabilities(uuid)','0d61f8c0e66f899fadca5f63204037dd','c1f1aa80b904efda66067dc32fda7765'),
  ('history','p6one_admin_membership.read_history(uuid,uuid)','bd8b028edc1761ba2e33acb57aecb21f','4550784bc15bf9245a882e071c0f0ef2'),
  ('page','p6one_admin_membership.read_history_page(uuid,uuid,timestamptz,bigint)','02f233f3da1178a52f41ec66bdf4297b','a45b00f97c05e0b75b452819b1e55d1d')
 ) AS definitions(key,signature,before_hash,after_hash)
 LOOP
  v_target:=to_regprocedure(routine.signature);
  IF v_target IS NULL OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM routine.before_hash
  THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_EXPIRY_BASELINE_DRIFT: %',routine.key; END IF;
  v_definition:=pg_get_functiondef(v_target);
  v_line_ending:=CASE WHEN strpos(v_definition,chr(13)||chr(10))>0 THEN chr(13)||chr(10) ELSE chr(10) END;
  FOR anchor IN SELECT * FROM (VALUES
   ('operation',0,$old$('suspend_membership','reactivate_membership','set_membership_role')$old$,$new$('suspend_membership','reactivate_membership','set_membership_role','set_membership_expiry')$new$),
   ('operation',1,$old$ v_before jsonb;$old$,$new$ v_before jsonb;
 v_new_ends_at timestamptz;$new$),
   ('operation',2,$old$    OR (p_action<>'set_membership_role' AND p_payload IS DISTINCT FROM '{}'::jsonb)$old$,$new$    OR (p_action NOT IN ('set_membership_role','set_membership_expiry') AND p_payload IS DISTINCT FROM '{}'::jsonb)
    OR (p_action='set_membership_expiry' AND (
      jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
      OR p_payload IS DISTINCT FROM jsonb_build_object('ends_at',p_payload->'ends_at')
      OR jsonb_typeof(p_payload->'ends_at') IS DISTINCT FROM 'string'
      OR p_payload->>'ends_at' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?Z$'))$new$),
   ('operation',3,$old$ v_before := jsonb_build_object('status',v_member.status,'suspended_at',v_member.suspended_at);
 IF p_action='set_membership_role' THEN$old$,$new$ v_before := jsonb_build_object('status',v_member.status,'suspended_at',v_member.suspended_at);
 IF p_action='set_membership_expiry' THEN
   IF v_member.role NOT IN ('manager','member','user')
   THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF v_member.status IS DISTINCT FROM 'active' OR v_member.suspended_at IS NOT NULL
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   BEGIN
     v_new_ends_at := (p_payload->>'ends_at')::timestamptz;
   EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
     RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';
   END;
   IF v_new_ends_at<=v_now OR (v_member.ends_at IS NOT NULL AND v_new_ends_at<=v_member.ends_at)
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   v_before := v_before||jsonb_build_object('ends_at',v_member.ends_at);
   UPDATE public.organization_members SET ends_at=v_new_ends_at
   WHERE organization_id=p_tenant AND user_id=p_target
   RETURNING ends_at INTO STRICT v_member.ends_at;
 ELSIF p_action='set_membership_role' THEN$new$),
   ('operation',4,$old$   v_result := v_result||jsonb_build_object('role',v_member.role);
 END IF;$old$,$new$   v_result := v_result||jsonb_build_object('role',v_member.role);
 ELSIF p_action='set_membership_expiry' THEN
   v_result := v_result||jsonb_build_object('ends_at',v_member.ends_at);
 END IF;$new$),
   ('cap',0,$old$('suspend_membership','reactivate_membership','set_membership_role')$old$,$new$('suspend_membership','reactivate_membership','set_membership_role','set_membership_expiry')$new$),
   ('history',0,$old$('admin.suspend_membership','admin.reactivate_membership')$old$,$new$('admin.suspend_membership','admin.reactivate_membership','admin.set_membership_expiry')$new$),
   ('page',0,$old$('admin.suspend_membership','admin.reactivate_membership')$old$,$new$('admin.suspend_membership','admin.reactivate_membership','admin.set_membership_expiry')$new$)
  ) AS changes(key,sequence,old_text,new_text) WHERE key=routine.key ORDER BY sequence
  LOOP
   v_old:=replace(anchor.old_text,chr(10),v_line_ending);
   v_new:=replace(anchor.new_text,chr(10),v_line_ending);
   IF cardinality(string_to_array(v_definition,v_old)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_EXPIRY_ANCHOR_DRIFT: %/%',routine.key,anchor.sequence; END IF;
   v_definition:=replace(v_definition,v_old,v_new);
  END LOOP;
  EXECUTE v_definition;
  IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM routine.after_hash
  THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_EXPIRY_RESULT_DRIFT: %',routine.key; END IF;
 END LOOP;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
