-- Retain all recorded invitation and membership dates. Older activation already
-- respects stored ends_at values. Only preparation reverts to its earlier shape.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE v_function regprocedure; v_definition text; v_patch text[][]; v_anchor text[];
BEGIN

 v_function:=to_regprocedure('p6one_admin_invitation.operate(uuid,text,uuid,text,jsonb)');
 v_definition:=replace(pg_get_functiondef(v_function),chr(13)||chr(10),chr(10));
 v_patch:=ARRAY[
  ARRAY[$old$ v_modules text[];
 v_issuer_ends_at timestamptz;
 v_ends_at timestamptz;$old$,$new$ v_modules text[];$new$],
  ARRAY[$old$ SELECT ends_at INTO v_issuer_ends_at FROM public.organization_members
 WHERE organization_id=p_tenant AND user_id=v_actor$old$,$new$ PERFORM 1 FROM public.organization_members
 WHERE organization_id=p_tenant AND user_id=v_actor$new$],
  ARRAY[$old$'email','first_name','last_name','role','module_keys','ends_at'))$old$,$new$'email','first_name','last_name','role','module_keys'))$new$],
  ARRAY[$old$   IF p_payload?'ends_at' THEN
     IF jsonb_typeof(p_payload->'ends_at') IS DISTINCT FROM 'string'
        OR p_payload->>'ends_at' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?Z$'
     THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
     BEGIN
       v_ends_at:=(p_payload->>'ends_at')::timestamptz;
     EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
       RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';
     END;
     IF v_ends_at<=v_now THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
     IF v_issuer_ends_at IS NOT NULL AND v_ends_at>v_issuer_ends_at
     THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   END IF;
   v_role:=p_payload->>'role';$old$,$new$   v_role:=p_payload->>'role';$new$],
  ARRAY[$old$id,organization_id,email,first_name,last_name,intended_role,access_type,module_keys,invited_by,reason,status,ends_at,expires_at)$old$,$new$id,organization_id,email,first_name,last_name,intended_role,access_type,module_keys,invited_by,reason,status)$new$],
  ARRAY[$old$v_role,'subscription',v_modules,v_actor,btrim(p_reason),'pending',v_ends_at,
       least(v_now+interval '7 days',v_ends_at)) RETURNING * INTO STRICT v_row;$old$,$new$v_role,'subscription',v_modules,v_actor,btrim(p_reason),'pending') RETURNING * INTO STRICT v_row;$new$],
  ARRAY[$old$   IF v_row.ends_at IS DISTINCT FROM v_ends_at OR v_row.expires_at IS DISTINCT FROM least(v_now+interval '7 days',v_ends_at)
      OR v_row.status<>'pending' OR v_row.sent_at IS NOT NULL$old$,$new$   IF v_row.status<>'pending' OR v_row.sent_at IS NOT NULL$new$]
 ];
 FOREACH v_anchor SLICE 1 IN ARRAY v_patch LOOP
  IF cardinality(string_to_array(v_definition,v_anchor[1])) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_TERM_ANCHOR'; END IF;
  v_definition:=replace(v_definition,v_anchor[1],v_anchor[2]);
 END LOOP;
 EXECUTE v_definition;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_function) IS DISTINCT FROM '6430d043df4616dc387985167403a95b'
 THEN RAISE EXCEPTION 'ADM_INVITE_TERM_RESTORE_DRIFT'; END IF;

 v_function:=to_regprocedure('p6one_admin_invitation.receipt(public.admin_user_invitations)');
 v_definition:=replace(pg_get_functiondef(v_function),chr(13)||chr(10),chr(10));
 v_patch:=ARRAY[
  ARRAY[$old$   'email_sent',false)
   || CASE WHEN p_row.ends_at IS NOT NULL THEN jsonb_build_object('ends_at',p_row.ends_at) ELSE '{}'::jsonb END$old$,$new$   'email_sent',false)$new$]
 ];
 FOREACH v_anchor SLICE 1 IN ARRAY v_patch LOOP
  IF cardinality(string_to_array(v_definition,v_anchor[1])) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_TERM_ANCHOR'; END IF;
  v_definition:=replace(v_definition,v_anchor[1],v_anchor[2]);
 END LOOP;
 EXECUTE v_definition;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_function) IS DISTINCT FROM 'c9534999402b19a27c70278f5ce6c2e1'
 THEN RAISE EXCEPTION 'ADM_INVITE_TERM_RESTORE_DRIFT'; END IF;

 v_function:=to_regprocedure('p6one_admin_invitation.capability(uuid)');
 v_definition:=replace(pg_get_functiondef(v_function),chr(13)||chr(10),chr(10));
 v_patch:=ARRAY[
  ARRAY[$old$   'actions',jsonb_build_array('create_invitation','cancel_invitation'),'supports_membership_expiry',true);$old$,$new$   'actions',jsonb_build_array('create_invitation','cancel_invitation'));$new$]
 ];
 FOREACH v_anchor SLICE 1 IN ARRAY v_patch LOOP
  IF cardinality(string_to_array(v_definition,v_anchor[1])) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_TERM_ANCHOR'; END IF;
  v_definition:=replace(v_definition,v_anchor[1],v_anchor[2]);
 END LOOP;
 EXECUTE v_definition;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_function) IS DISTINCT FROM '276f9b41856ceb7f20ad5c8d2098a2d5'
 THEN RAISE EXCEPTION 'ADM_INVITE_TERM_RESTORE_DRIFT'; END IF;
END
$patch$;
COMMIT;
