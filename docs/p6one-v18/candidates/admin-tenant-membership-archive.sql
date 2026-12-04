-- Archive a completed revocation using the canonical membership command and audit log.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $patch$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)');
 v_definition text;
 v_line_ending text;
 v_old text;
 v_new text;
 anchor record;
BEGIN
 IF md5(pg_get_functiondef(to_regprocedure('p6one_admin_membership.require_authority(uuid)')))
      IS DISTINCT FROM '60ab870969d7b3a589329d376d84aaf3'
    OR md5(pg_get_functiondef(to_regprocedure('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)')))
      IS DISTINCT FROM 'c093205891bbafcf5fb9b057ec186215'
    OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_target)
      IS DISTINCT FROM '0423091a3f7cdcd81447badae40ae6ae'
 THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_ARCHIVE_BASELINE_DRIFT'; END IF;

 v_definition:=pg_get_functiondef(v_target);
 v_line_ending:=CASE WHEN strpos(v_definition,chr(13)||chr(10))>0 THEN chr(13)||chr(10) ELSE chr(10) END;
 FOR anchor IN SELECT * FROM (VALUES
  (0,$old$'set_membership_expiry','revoke_membership')$old$,$new$'set_membership_expiry','revoke_membership','archive_membership')$new$),
  (1,$old$ IF v_member.revoked_at IS NOT NULL OR v_member.starts_at IS NULL OR v_member.starts_at>v_now
    OR (p_action<>'revoke_membership' AND v_member.ends_at IS NOT NULL AND v_member.ends_at<=v_now)$old$,$new$ IF p_action='archive_membership' THEN
   IF v_member.role NOT IN ('manager','member','user')
   THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF v_member.status IS DISTINCT FROM 'revoked' OR v_member.revoked_at IS NULL OR v_member.suspended_at IS NOT NULL
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   IF EXISTS (SELECT FROM public.canonical_audit_events
               WHERE organization_id=p_tenant AND target_id=p_target AND target_type='membership'
                 AND action_key='admin.archive_membership' AND result='success')
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   v_context := jsonb_build_object('actor',v_actor,'scope','tenant','authority_source',v_role,
     'active_context',p_tenant,'target_tenant',p_tenant);
   v_result := jsonb_build_object('user_id',p_target,'organization_id',p_tenant,
     'status',v_member.status,'revoked_at',v_member.revoked_at,'archived_at',v_now);
   INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata,occurred_at)
   VALUES(v_actor,p_tenant,'admin.archive_membership','membership',p_target,'success',
     v_context||jsonb_build_object('reason',btrim(p_reason),'previous_state',v_result-'archived_at','resulting_state',v_result),v_now);
   RETURN jsonb_build_object('result',v_result,'audit_context',v_context);
 END IF;
 IF v_member.revoked_at IS NOT NULL OR v_member.starts_at IS NULL OR v_member.starts_at>v_now
    OR (p_action<>'revoke_membership' AND v_member.ends_at IS NOT NULL AND v_member.ends_at<=v_now)$new$)
 ) AS changes(sequence,old_text,new_text) ORDER BY sequence
 LOOP
  v_old:=replace(anchor.old_text,chr(10),v_line_ending);
  v_new:=replace(anchor.new_text,chr(10),v_line_ending);
  IF cardinality(string_to_array(v_definition,v_old)) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_ARCHIVE_ANCHOR_DRIFT: %',anchor.sequence; END IF;
  v_definition:=replace(v_definition,v_old,v_new);
 END LOOP;
 EXECUTE v_definition;
END
$patch$;

CREATE UNIQUE INDEX canonical_audit_membership_archive_idx ON public.canonical_audit_events(organization_id,target_id)
 WHERE action_key='admin.archive_membership' AND target_type='membership' AND result='success';

CREATE FUNCTION p6one_admin_membership.read_archive(p_tenant uuid,p_target uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog AS $archive$
DECLARE
 v_member public.organization_members%ROWTYPE;
 v_archived_at timestamptz;
BEGIN
 PERFORM p6one_admin_membership.require_authority(p_tenant);
 SELECT * INTO v_member FROM public.organization_members
 WHERE organization_id=p_tenant AND user_id=p_target;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF p_target IS NOT DISTINCT FROM auth.uid()
    OR v_member.role IS NULL OR v_member.role NOT IN ('manager','member','user')
    OR EXISTS (SELECT FROM public.organizations WHERE id=p_tenant AND owner_user_id=p_target)
    OR EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=p_target)
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 IF v_member.status IS DISTINCT FROM 'revoked' OR v_member.revoked_at IS NULL OR v_member.suspended_at IS NOT NULL
 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
 SELECT occurred_at INTO v_archived_at FROM public.canonical_audit_events
 WHERE organization_id=p_tenant AND target_id=p_target AND target_type='membership'
   AND action_key='admin.archive_membership' AND result='success';
 RETURN jsonb_build_object('organization_id',p_tenant,'user_id',p_target,'status',v_member.status,
   'revoked_at',v_member.revoked_at,'archived_at',v_archived_at);
END
$archive$;

CREATE FUNCTION public.p6_admin_membership_archive_status(p_tenant uuid,p_target uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER STABLE SET search_path=pg_catalog AS $archive$
 SELECT p6one_admin_membership.read_archive(p_tenant,p_target)
$archive$;

REVOKE ALL ON FUNCTION p6one_admin_membership.read_archive(uuid,uuid),public.p6_admin_membership_archive_status(uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_membership.read_archive(uuid,uuid),public.p6_admin_membership_archive_status(uuid,uuid)
 TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
