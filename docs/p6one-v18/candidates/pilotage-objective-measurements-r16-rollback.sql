-- Reviewed rollback only, inside a single transaction. Keep measurements and audit history.
-- Restore direct historical privileges separately, only from an approved pre-apply snapshot.

DROP FUNCTION public.p6_record_pilotage_objective_measurement(uuid,uuid,uuid,date,numeric,numeric,text,text);
DROP POLICY pilotage_r16_writer_objective_read ON public.pilotage_objectives;
DROP POLICY pilotage_r16_writer_objective_lock ON public.pilotage_objectives;
DROP POLICY pilotage_r16_writer_project_read ON public.project_projects;
DROP POLICY pilotage_r16_writer_measurement_read ON public.pilotage_objective_measurements;
DROP POLICY pilotage_r16_writer_measurement_insert ON public.pilotage_objective_measurements;
DROP POLICY pilotage_r16_writer_audit_insert ON public.canonical_audit_events;

REVOKE USAGE ON SCHEMA public, auth FROM p6_pilotage_measurement_writer;
REVOKE EXECUTE ON FUNCTION auth.uid(), public.p6one_authorize(uuid,text,text,text,uuid) FROM p6_pilotage_measurement_writer;
REVOKE SELECT ON public.pilotage_objectives, public.project_projects FROM p6_pilotage_measurement_writer;
REVOKE UPDATE(id) ON public.pilotage_objectives FROM p6_pilotage_measurement_writer;
REVOKE SELECT, INSERT ON public.pilotage_objective_measurements FROM p6_pilotage_measurement_writer;
REVOKE INSERT ON public.canonical_audit_events FROM p6_pilotage_measurement_writer;
DROP ROLE p6_pilotage_measurement_writer;

-- Keep the audit action reserved and direct mutation closed after rollback.
-- Both changes require a separate decision to reverse.
