BEGIN;
ALTER TABLE public.project_audits
 ADD COLUMN IF NOT EXISTS audit_title text,
 ADD COLUMN IF NOT EXISTS audit_scope text,
 ADD COLUMN IF NOT EXISTS auditee_employee_ids uuid[] NOT NULL DEFAULT '{}',
 ADD COLUMN IF NOT EXISTS external_auditees text;
SET LOCAL ROLE postgres;
DO $$ DECLARE body text; BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_record_guard()'::regprocedure) INTO body;
 IF position(' IF jsonb_typeof(NEW.theme_reviews)' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_METADATA_ANCHOR_MISSING';END IF;
 body:=replace(body,' IF jsonb_typeof(NEW.theme_reviews)',$guard$
 IF cardinality(NEW.auditee_employee_ids)>50 OR EXISTS(SELECT 1 FROM unnest(NEW.auditee_employee_ids) person WHERE NOT EXISTS(SELECT 1 FROM public.hr_employees e WHERE e.id=person AND e.organization_id=NEW.organization_id)) THEN RAISE EXCEPTION 'AUDIT_AUDITEE_SCOPE_DENIED' USING ERRCODE='42501';END IF;
 IF length(NEW.audit_title)>240 OR length(NEW.audit_scope)>12000 OR length(NEW.external_auditees)>2000 THEN RAISE EXCEPTION 'AUDIT_METADATA_TOO_LONG';END IF;
 IF jsonb_typeof(NEW.theme_reviews)$guard$);
 EXECUTE body;
END $$;
COMMIT;
