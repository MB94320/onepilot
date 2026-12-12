BEGIN;
SET LOCAL lock_timeout='3s';

DO $patch$
DECLARE
 target regprocedure:='p6one_delivery.avv_detail(uuid,uuid)'::regprocedure;
 definition text;
 source_before constant text:=$before$ RETURN model;$before$;
 source_after constant text:=$after$ IF model IS NOT NULL AND auth.uid() IS NOT NULL AND auth.jwt()->>'aal'='aal2'
    AND public.p6one_authorize(p_tenant,'commerce','READ') IS TRUE
    AND public.p6one_authorize(p_tenant,'resources','READ') IS TRUE
 THEN
  -- The exact opportunity guard above is authoritative. These two flags must
  -- include linked rows hidden by a person's direct table RLS without returning them.
  model:=model||jsonb_build_object('staffingProvenance',jsonb_build_object(
   'hasNonCancelledOrder',EXISTS(
    SELECT FROM public.commercial_documents d
    WHERE d.organization_id=p_tenant AND d.opportunity_id=p_opportunity
      AND d.document_type='order' AND d.status IS DISTINCT FROM 'CANCELLED'
   ),
   'hasTransferredProject',EXISTS(
    SELECT FROM public.project_projects p
    WHERE p.organization_id=p_tenant AND p.opportunity_id=p_opportunity AND p.source_type='opportunity'
   ) OR EXISTS(
    SELECT FROM public.project_skill_requirements n
    WHERE n.organization_id=p_tenant AND n.source_opportunity_id=p_opportunity AND n.project_id IS NOT NULL
   )
  ));
 END IF;
 RETURN model;$after$;
BEGIN
 SELECT pg_get_functiondef(oid) INTO STRICT definition FROM pg_proc WHERE oid=target
  AND prosecdef AND pg_get_userbyid(proowner)='postgres' AND proconfig=ARRAY['search_path=pg_catalog']
  AND pronargdefaults=0 AND md5(btrim(replace(prosrc,E'\r\n',E'\n'), E'\n'))='22821891f0dfa3743f2611d786909688';
 IF cardinality(string_to_array(definition,source_before)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'AVV_STAFFING_PROVENANCE_ANCHOR_DRIFT'; END IF;
 EXECUTE replace(definition,source_before,source_after);
 IF (SELECT md5(btrim(replace(prosrc,E'\r\n',E'\n'),E'\n')) FROM pg_proc WHERE oid=target)<>'27fba2675e07ee9a703fec7cc4b3c2bf'
 THEN RAISE EXCEPTION 'AVV_STAFFING_PROVENANCE_PATCH_DRIFT'; END IF;
END
$patch$;

NOTIFY pgrst,'reload schema';
COMMIT;
