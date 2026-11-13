BEGIN;
DO $migration$
DECLARE definition text;anchor text:='''opportunityUpdateV2'',true,';
BEGIN
 definition:=pg_get_functiondef('public.p6_business_read(uuid,text,integer)'::regprocedure);
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'POSTMORTEM_OWNERS_ANCHOR_CHANGED';END IF;
 definition:=replace(definition,anchor,$owners$'postMortemOwners',CASE WHEN public.p6one_authorize(p_tenant,'resources','READ') THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.employee_id,'label',e.full_name) ORDER BY e.full_name) FROM public.project_staffing_employee_overview e WHERE e.organization_id=p_tenant),'[]'::jsonb) ELSE '[]'::jsonb END,'opportunityUpdateV2',true,$owners$);
 EXECUTE definition;
END $migration$;
COMMIT;
