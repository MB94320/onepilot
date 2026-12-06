-- F16 author-only authority. The existing delegation chain issues and audits the exact tenant rule.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE FUNCTION p6one_finance_closure.operating_author_delegate_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION p6one_finance_closure.operating_author_delegate_enabled() FROM PUBLIC,anon,authenticated,service_role;

DO $registered$
BEGIN
 IF EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key='finance.operating_statement')
 THEN RAISE EXCEPTION 'FINANCE_OPERATING_SCOPE_COLLISION'; END IF;
END
$registered$;
INSERT INTO public.canonical_scope_registry(scope_key,fr_label,resource_bound)
 VALUES ('finance.operating_statement','Extraits d’exploitation EBITDA',true);

DO $changes$
DECLARE v_target record; v_source text; v_updated text;
 v_old_contract text:=$a$('finance.expenses','finance','WRITE','finance.expenses',interval '2 hours',ARRAY['manager','member','user'])$a$;
 v_old_write text:=$a$(v_tenant_scope AND (p_module,p_permission,p_scope)=('finance','WRITE','finance.expenses'))$a$;
BEGIN
 FOR v_target IN SELECT * FROM (VALUES
 ('p6one_admin_access_delegation.tenant_submodule_contracts()','9c44a601a1e266611ee20d04e67de1ea','offers'),
 ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','94be83f8dce8e5b62dd8387cad9550ab','resolve')
 ) entry(signature,digest,kind) LOOP
  v_source:=replace(pg_get_functiondef(to_regprocedure(v_target.signature)),chr(13),'');
  IF md5(v_source) IS DISTINCT FROM v_target.digest
  THEN RAISE EXCEPTION 'FINANCE_OPERATING_AUTHORITY_PREDECESSOR %',v_target.signature; END IF;
  v_updated:=CASE v_target.kind
   WHEN 'offers' THEN replace(replace(v_source,v_old_contract,v_old_contract||$a$,
   ('finance.operating_statement','finance','READ','finance.margins',interval '2 hours',ARRAY['manager','member','user']),
   ('finance.operating_statement','finance','WRITE','finance.margins',interval '2 hours',ARRAY['manager','member','user'])$a$),
    'WHERE s.resource_bound AND m.active',
    'WHERE s.resource_bound AND m.active AND (c.scope_key<>''finance.operating_statement'' OR p6one_finance_closure.operating_author_delegate_enabled())')
   WHEN 'resolve' THEN replace(v_source,v_old_write,
    $a$(v_tenant_scope AND p_module='finance' AND p_permission='WRITE' AND p_scope IN ('finance.expenses','finance.operating_statement'))$a$)
  END;
  IF v_updated IS NOT DISTINCT FROM v_source THEN RAISE EXCEPTION 'FINANCE_OPERATING_AUTHORITY_ANCHOR %',v_target.signature; END IF;
  EXECUTE v_updated;
 END LOOP;
END
$changes$;
COMMIT;
