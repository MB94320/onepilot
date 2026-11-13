-- S1.2 derived candidate: historical 20260707005000_hr_rpc_v2.sql with Platform Superadmin bypass removed.
-- Superadmin remains subject to organization membership, explicit ACL/ABAC and RLS.
-- CANDIDATE ONLY - CLONE VALIDATED, NEVER APPLIED TO ONEPILOT REMOTE IN PHASE 1A.4.
BEGIN;

CREATE OR REPLACE FUNCTION public.validate_hr_absence_status_transition()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF TG_OP <> 'UPDATE' OR NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'draft' AND NEW.status IN ('submitted', 'cancelled') THEN
    RETURN NEW;
  END IF;
  IF OLD.status = 'submitted' AND NEW.status IN ('manager_approved', 'approved', 'rejected', 'cancelled') THEN
    RETURN NEW;
  END IF;
  IF OLD.status = 'manager_approved' AND NEW.status IN ('approved', 'rejected', 'cancelled') THEN
    RETURN NEW;
  END IF;
  IF OLD.status = 'rejected' AND NEW.status = 'draft' THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Invalid absence transition: % -> %', OLD.status, NEW.status;
END
$function$;

CREATE OR REPLACE FUNCTION public.audit_hr_absence_request_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
SET row_security = off
AS $function$
DECLARE
  event_action text;
  event_previous_status text;
  event_actor_employee uuid;
  event_actor_role text;
  event_comment text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    event_action := CASE WHEN NEW.status = 'submitted' THEN 'submitted' ELSE 'created' END;
    event_previous_status := NULL;
  ELSIF NEW.is_archived AND NOT OLD.is_archived THEN
    event_action := COALESCE(NULLIF(current_setting('onepilot.hr_action', true), ''), 'archive');
    event_previous_status := OLD.status;
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    event_action := COALESCE(
      NULLIF(current_setting('onepilot.hr_action', true), ''),
      CASE NEW.status
        WHEN 'submitted' THEN 'submitted'
        WHEN 'manager_approved' THEN 'manager_approve'
        WHEN 'approved' THEN 'hr_approve'
        WHEN 'rejected' THEN 'reject'
        WHEN 'cancelled' THEN 'cancel'
        WHEN 'draft' THEN 'reopen'
        ELSE 'transition'
      END
    );
    event_previous_status := OLD.status;
  ELSE
    RETURN NEW;
  END IF;

  event_actor_employee := NULLIF(current_setting('onepilot.hr_actor_employee_id', true), '')::uuid;
  event_actor_role := COALESCE(
    NULLIF(current_setting('onepilot.hr_actor_role', true), ''),
    public.current_organization_role(NEW.organization_id),
    'member'
  );
  event_comment := NULLIF(current_setting('onepilot.hr_action_comment', true), '');

  INSERT INTO public.hr_absence_approvals (
    organization_id,
    request_id,
    action,
    previous_status,
    next_status,
    actor_user_id,
    actor_employee_id,
    actor_role,
    comment
  )
  VALUES (
    NEW.organization_id,
    NEW.id,
    event_action,
    event_previous_status,
    NEW.status,
    auth.uid(),
    event_actor_employee,
    event_actor_role,
    event_comment
  );

  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS hr_absence_requests_audit_transition ON public.hr_absence_requests;
CREATE TRIGGER hr_absence_requests_audit_transition
AFTER INSERT OR UPDATE OF status, is_archived
ON public.hr_absence_requests
FOR EACH ROW
EXECUTE FUNCTION public.audit_hr_absence_request_transition();

REVOKE ALL ON FUNCTION public.audit_hr_absence_request_transition() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.audit_hr_absence_request_transition() TO service_role;

CREATE OR REPLACE FUNCTION public.transition_hr_absence_request_v2(
  target_request_id uuid,
  target_action text,
  action_comment text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
SET row_security = off
AS $function$
DECLARE
  actor_user uuid := auth.uid();
  actor_employee uuid;
  actor_role text;
  request_row public.hr_absence_requests%ROWTYPE;
  next_status text;
BEGIN
  IF actor_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO request_row
  FROM public.hr_absence_requests
  WHERE id = target_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Absence request not found';
  END IF;

  IF NOT public.is_organization_member(request_row.organization_id) THEN
    RAISE EXCEPTION 'Organization access denied' USING ERRCODE = '42501';
  END IF;

  actor_employee := public.current_hr_employee_id(request_row.organization_id);
  actor_role := public.current_organization_role(request_row.organization_id);

  CASE target_action
    WHEN 'manager_approve' THEN
      IF request_row.status <> 'submitted' THEN
        RAISE EXCEPTION 'Invalid transition % -> manager_approved', request_row.status;
      END IF;
      IF actor_employee IS DISTINCT FROM request_row.manager_employee_id
         AND NOT public.has_organization_role(request_row.organization_id, ARRAY['owner', 'admin', 'rh']) THEN
        RAISE EXCEPTION 'Direct manager or HR role required' USING ERRCODE = '42501';
      END IF;
      next_status := 'manager_approved';

    WHEN 'hr_approve' THEN
      IF request_row.status NOT IN ('submitted', 'manager_approved') THEN
        RAISE EXCEPTION 'Invalid transition % -> approved', request_row.status;
      END IF;
      IF NOT public.has_organization_role(request_row.organization_id, ARRAY['owner', 'admin', 'rh']) THEN
        RAISE EXCEPTION 'HR role required' USING ERRCODE = '42501';
      END IF;
      next_status := 'approved';

    WHEN 'reject' THEN
      IF NULLIF(btrim(action_comment), '') IS NULL THEN
        RAISE EXCEPTION 'A rejection comment is required';
      END IF;
      IF request_row.status NOT IN ('submitted', 'manager_approved') THEN
        RAISE EXCEPTION 'Invalid transition % -> rejected', request_row.status;
      END IF;
      IF request_row.status = 'submitted'
         AND actor_employee IS DISTINCT FROM request_row.manager_employee_id
         AND NOT public.has_organization_role(request_row.organization_id, ARRAY['owner', 'admin', 'rh']) THEN
        RAISE EXCEPTION 'Direct manager or HR role required' USING ERRCODE = '42501';
      END IF;
      IF request_row.status = 'manager_approved'
         AND NOT public.has_organization_role(request_row.organization_id, ARRAY['owner', 'admin', 'rh']) THEN
        RAISE EXCEPTION 'HR role required' USING ERRCODE = '42501';
      END IF;
      next_status := 'rejected';

    WHEN 'archive' THEN
      IF request_row.status NOT IN ('approved', 'rejected', 'cancelled') THEN
        RAISE EXCEPTION 'Only terminal requests can be archived';
      END IF;
      IF NOT public.has_organization_role(request_row.organization_id, ARRAY['owner', 'admin', 'rh']) THEN
        RAISE EXCEPTION 'HR role required' USING ERRCODE = '42501';
      END IF;
      IF request_row.is_archived THEN
        RAISE EXCEPTION 'Absence request is already archived';
      END IF;
      next_status := request_row.status;

    ELSE
      RAISE EXCEPTION 'Unsupported action %', target_action;
  END CASE;

  PERFORM set_config('onepilot.hr_action', target_action, true);
  PERFORM set_config('onepilot.hr_action_comment', COALESCE(btrim(action_comment), ''), true);
  PERFORM set_config('onepilot.hr_actor_employee_id', COALESCE(actor_employee::text, ''), true);
  PERFORM set_config('onepilot.hr_actor_role', COALESCE(actor_role, ''), true);

  UPDATE public.hr_absence_requests
  SET
    status = next_status,
    is_archived = CASE WHEN target_action = 'archive' THEN true ELSE is_archived END,
    archived_at = CASE WHEN target_action = 'archive' THEN now() ELSE archived_at END,
    archived_by = CASE WHEN target_action = 'archive' THEN actor_user ELSE archived_by END,
    manager_reviewed_at = CASE
      WHEN target_action IN ('manager_approve', 'reject') AND request_row.status = 'submitted' THEN now()
      ELSE manager_reviewed_at
    END,
    manager_reviewed_by = CASE
      WHEN target_action IN ('manager_approve', 'reject') AND request_row.status = 'submitted' THEN actor_user
      ELSE manager_reviewed_by
    END,
    hr_reviewed_at = CASE
      WHEN target_action IN ('hr_approve', 'reject') THEN now()
      ELSE hr_reviewed_at
    END,
    hr_reviewed_by = CASE
      WHEN target_action IN ('hr_approve', 'reject') THEN actor_user
      ELSE hr_reviewed_by
    END,
    approved_at = CASE WHEN target_action = 'hr_approve' THEN now() ELSE approved_at END,
    rejected_at = CASE WHEN target_action = 'reject' THEN now() ELSE rejected_at END,
    updated_by = actor_user,
    updated_at = now()
  WHERE id = target_request_id
    AND organization_id = request_row.organization_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Concurrent request update failed';
  END IF;

  RETURN target_request_id;
END
$function$;

CREATE OR REPLACE FUNCTION public.approve_hr_absence_request_manager_v2(
  target_request_id uuid,
  action_comment text DEFAULT NULL
)
RETURNS uuid
LANGUAGE sql
SET search_path = pg_catalog, public
AS $function$
  SELECT public.transition_hr_absence_request_v2(target_request_id, 'manager_approve', action_comment)
$function$;

CREATE OR REPLACE FUNCTION public.approve_hr_absence_request_hr_v2(
  target_request_id uuid,
  action_comment text DEFAULT NULL
)
RETURNS uuid
LANGUAGE sql
SET search_path = pg_catalog, public
AS $function$
  SELECT public.transition_hr_absence_request_v2(target_request_id, 'hr_approve', action_comment)
$function$;

CREATE OR REPLACE FUNCTION public.reject_hr_absence_request_v2(
  target_request_id uuid,
  action_comment text
)
RETURNS uuid
LANGUAGE sql
SET search_path = pg_catalog, public
AS $function$
  SELECT public.transition_hr_absence_request_v2(target_request_id, 'reject', action_comment)
$function$;

CREATE OR REPLACE FUNCTION public.archive_hr_absence_request_v2(
  target_request_id uuid,
  action_comment text DEFAULT NULL
)
RETURNS uuid
LANGUAGE sql
SET search_path = pg_catalog, public
AS $function$
  SELECT public.transition_hr_absence_request_v2(target_request_id, 'archive', action_comment)
$function$;

REVOKE ALL ON FUNCTION public.transition_hr_absence_request_v2(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.approve_hr_absence_request_manager_v2(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.approve_hr_absence_request_hr_v2(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reject_hr_absence_request_v2(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.archive_hr_absence_request_v2(uuid, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.transition_hr_absence_request_v2(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_manager_v2(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_hr_v2(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reject_hr_absence_request_v2(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.archive_hr_absence_request_v2(uuid, text) TO authenticated, service_role;

-- Clone-only cutover rehearsal: old spoofable/invalid overloads are no longer app-callable.
REVOKE ALL ON FUNCTION public.approve_hr_absence_request_manager(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.approve_hr_absence_request_manager(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.approve_hr_absence_request_hr(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.approve_hr_absence_request_hr(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reject_hr_absence_request(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reject_hr_absence_request(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.archive_hr_absence_request(uuid, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_manager(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_manager(uuid, uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_hr(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_hr(uuid, uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.reject_hr_absence_request(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.reject_hr_absence_request(uuid, uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.archive_hr_absence_request(uuid, text) TO service_role;

COMMIT;
