-- Forward-only numbering bridge. No row/reference backfill, new privilege,
-- trigger or policy. CREATE OR REPLACE preserves the installed owners/ACL.
-- QA application requires the separate, explicitly authorized rollback recipe.
CREATE OR REPLACE FUNCTION p6one_delivery.next_number(p_tenant uuid, p_entity text)
RETURNS text LANGUAGE plpgsql SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 n bigint; y integer:=extract(year FROM current_date); counter_year integer;
 pad integer:=6; p text; policy p6one_delivery.number_policies%ROWTYPE;
 legacy_kinds text[]; source_table text; source_column text;
 consumed bigint:=0; assigned bigint:=0; head text;
BEGIN
 -- Unchanged allocator for Commerce, Project and all non-Quality entities.
 IF p_entity NOT IN ('audit','risk','ncr','deliverable') THEN
  p:=CASE p_entity WHEN 'opportunity' THEN 'OPP' WHEN 'project' THEN 'PRJ' ELSE upper(p_entity) END;
  SELECT * INTO policy FROM p6one_delivery.number_policies WHERE organization_id=p_tenant AND entity_type=p_entity;
  IF FOUND THEN p:=policy.prefix;pad:=policy.padding;END IF;
  counter_year:=CASE WHEN policy.reset_policy='NEVER' THEN 0 ELSE y END;
  INSERT INTO p6one_delivery.counters(organization_id,entity_type,year,counter,prefix,padding) VALUES(p_tenant,p_entity,counter_year,1,p,pad)
  ON CONFLICT(organization_id,entity_type,year) DO UPDATE SET counter=p6one_delivery.counters.counter+1 RETURNING counter,prefix,padding INTO n,p,pad;
  RETURN p||'-'||y||'-'||lpad(n::text,greatest(pad,length(n::text)),'0');
 END IF;

 -- Same transaction lock is taken by CONFIGURE_NUMBERING: a first allocation
 -- and a policy update cannot race. No session locks survive the transaction.
 PERFORM pg_advisory_xact_lock(hashtextextended('quality-number:'||p_tenant::text||':'||p_entity,0));
 p:=upper(p_entity);
 SELECT * INTO policy FROM p6one_delivery.number_policies WHERE organization_id=p_tenant AND entity_type=p_entity;
 IF FOUND THEN p:=policy.prefix;pad:=policy.padding;END IF;
 counter_year:=CASE WHEN policy.reset_policy='NEVER' THEN 0 ELSE y END;
 -- Once allocated, keep the counter's own frozen formatting.
 SELECT c.prefix,c.padding INTO head,pad FROM p6one_delivery.counters c
 WHERE c.organization_id=p_tenant AND c.entity_type=p_entity AND c.year=counter_year;
 IF FOUND THEN p:=head;ELSE pad:=coalesce(policy.padding,6);END IF;

 CASE p_entity
 WHEN 'audit' THEN legacy_kinds:=ARRAY['aud','audit'];source_table:='project_audits';source_column:='audit_number';
 WHEN 'risk' THEN legacy_kinds:=ARRAY['ris','risk'];source_table:='project_risks';source_column:='code';
 WHEN 'ncr' THEN legacy_kinds:=ARRAY['nc','ncr'];source_table:='project_nonconformities';source_column:='code';
 WHEN 'deliverable' THEN legacy_kinds:=ARRAY['del','liv','deliverable'];source_table:='project_deliverables';source_column:='code';
 END CASE;
 -- Respect already consumed legacy reservations, even if their insert failed.
 SELECT coalesce(max(last_value),0) INTO consumed FROM public.project_number_sequences
 WHERE organization_id=p_tenant AND sequence_kind=ANY(legacy_kinds)
 AND (counter_year=0 OR sequence_year=y);
 -- Match ONLY exact identifiers in the same tenant, never object names. Include
 -- archived rows. A literal prefix comparison avoids regex interpretation of a
 -- configured prefix. All years count for a NEVER-reset counter.
 EXECUTE format('SELECT coalesce(max(suffix::bigint),0) FROM (SELECT substring(%1$I from length($2)+1) suffix FROM public.%2$I WHERE organization_id=$1 AND left(%1$I,length($2))=$2) s WHERE suffix ~ ''^[0-9]+$''',source_column,source_table)
 INTO assigned USING p_tenant,p||'-'||y||'-';
 IF counter_year=0 THEN
  EXECUTE format('SELECT coalesce(max(split_part(%1$I,''-'',array_length(string_to_array(%1$I,''-''),1))::bigint),0) FROM public.%2$I WHERE organization_id=$1 AND left(%1$I,length($2))=$2 AND substring(%1$I from length($2)+1) ~ ''^[0-9]{4}-[0-9]+$''',source_column,source_table)
  INTO assigned USING p_tenant,p||'-';
 END IF;
 consumed:=greatest(consumed,assigned);
 INSERT INTO p6one_delivery.counters(organization_id,entity_type,year,counter,prefix,padding)
 VALUES(p_tenant,p_entity,counter_year,consumed+1,p,pad)
 ON CONFLICT(organization_id,entity_type,year) DO UPDATE
 SET counter=greatest(p6one_delivery.counters.counter,consumed)+1
 RETURNING counter,prefix,padding INTO n,p,pad;
 RETURN p||'-'||y||'-'||lpad(n::text,greatest(pad,length(n::text)),'0');
END
$function$;

-- Keep the installed membership guard and every unrelated allocator branch.
-- Guarded anchors fail closed if a future installed definition has drifted.
DO $migration$
DECLARE definition text;anchor text;replacement text;
BEGIN
 SELECT pg_get_functiondef('public.next_project_code(uuid,integer,text)'::regprocedure) INTO definition;
 anchor:='  sequence_key := lower(normalized_prefix);';
 IF position(anchor IN definition)=0 OR position('quality-number bridge' IN definition)>0 THEN RAISE EXCEPTION 'QUALITY_NUMBER_BRIDGE_ANCHOR_CHANGED';END IF;
 replacement:=$bridge$  -- quality-number bridge; the membership guard above remains authoritative.
  if normalized_prefix in ('AUD','AUDIT','RIS','RISK','NC','NCR','DEL','LIV','DELIVERABLE') then
    if target_year is distinct from extract(year from current_date)::integer then
      raise exception 'QUALITY_NUMBER_CURRENT_YEAR_REQUIRED' using errcode='22023';
    end if;
    return p6one_delivery.next_number(target_organization_id,case
      when normalized_prefix in ('AUD','AUDIT') then 'audit'
      when normalized_prefix in ('RIS','RISK') then 'risk'
      when normalized_prefix in ('NC','NCR') then 'ncr'
      else 'deliverable' end);
  end if;

  sequence_key := lower(normalized_prefix);$bridge$;
 EXECUTE replace(definition,anchor,replacement);

 SELECT pg_get_functiondef('p6one_delivery.command(uuid,text,uuid,uuid,jsonb,text)'::regprocedure) INTO definition;
 anchor:=$anchor$WHEN 'CONFIGURE_NUMBERING' THEN
 PERFORM p6one_delivery.guard(p_tenant,'admin','ADMIN');$anchor$;
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'QUALITY_NUMBER_CONFIG_ANCHOR_CHANGED';END IF;
 replacement:=anchor||$lock$
 IF p_payload->>'entity' IN ('audit','risk','ncr','deliverable') THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('quality-number:'||p_tenant::text||':'||(p_payload->>'entity'),0));
 END IF;$lock$;
 EXECUTE replace(definition,anchor,replacement);
END
$migration$;
