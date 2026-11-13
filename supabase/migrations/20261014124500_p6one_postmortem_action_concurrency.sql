BEGIN;
DO $migration$
DECLARE definition text;anchor text;
BEGIN
 definition:=pg_get_functiondef('p6one_delivery.opportunity_update(uuid,uuid,uuid,jsonb,text)'::regprocedure);
 definition:=replace(definition,'''id'',''title'',''ownerId'',''dueDate'',''priority'',''status'',''progress'',''proof''','''id'',''title'',''ownerId'',''dueDate'',''priority'',''status'',''progress'',''proof'',''updatedAt''');
 definition:=replace(definition,'''low'',''normal'',''high'',''critical''','''low'',''normal'',''medium'',''high'',''critical''');
 definition:=replace(definition,'''open'',''in_progress'',''review'',''done'',''closed'',''cancelled''','''draft'',''open'',''todo'',''planned'',''active'',''in_progress'',''pending'',''on_hold'',''blocked'',''review'',''done'',''completed'',''closed'',''cancelled'',''archived''');
 anchor:='IF action_row.id IS NULL THEN RAISE EXCEPTION ''TENANT_DENIED'';END IF;';
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'POSTMORTEM_ACTION_VERSION_ANCHOR_CHANGED';END IF;
 definition:=replace(definition,anchor,anchor||' IF nullif(item->>''updatedAt'','''') IS NULL OR action_row.updated_at IS DISTINCT FROM (item->>''updatedAt'')::timestamptz THEN RAISE EXCEPTION ''POSTMORTEM_STALE_REVISION'';END IF;');
 EXECUTE definition;
 definition:=pg_get_functiondef('public.p6_business_read(uuid,text,integer)'::regprocedure);
 anchor:='''proof_reference'',a.proof_reference';
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'POSTMORTEM_ACTION_VERSION_READ_ANCHOR_CHANGED';END IF;
 EXECUTE replace(definition,anchor,anchor||',''updated_at'',a.updated_at');
END $migration$;
COMMIT;
