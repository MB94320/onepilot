BEGIN;
-- Same internal owner as governance_detail/project_gate_ready. No PUBLIC or authenticated EXECUTE.
ALTER FUNCTION p6one_delivery.project_closeout_unresolved(uuid,uuid) OWNER TO postgres;
COMMIT;
