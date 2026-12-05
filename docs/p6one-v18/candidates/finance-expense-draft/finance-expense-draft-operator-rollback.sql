BEGIN;

-- Keep revoked/expired delegation receipts and refuse invalidation of active or suspended rules.
LOCK TABLE public.canonical_access_grants IN SHARE ROW EXCLUSIVE MODE;
DO $migration$
DECLARE
 step record;
 edit record;
 source text;
 changed boolean;
BEGIN
 IF EXISTS (SELECT FROM public.canonical_access_grants WHERE module_key='finance'
   AND permission_key IN ('READ','WRITE') AND scope_key='finance.expenses' AND effect='allow'
   AND revoked_at IS NULL AND (ends_at IS NULL OR ends_at>statement_timestamp()))
   OR EXISTS (SELECT FROM public.canonical_access_grants g
     JOIN public.canonical_audit_events a ON a.organization_id=g.organization_id AND a.target_id=g.id
     WHERE g.module_key='finance' AND g.permission_key IN ('READ','WRITE') AND g.scope_key='finance.expenses'
       AND g.effect='allow' AND g.revoked_at IS NULL AND a.target_type='grant' AND a.result='success'
       AND a.action_key IN ('admin.access_delegation.suspend','admin.access_delegation.reactivate')
       AND a.action_key=(SELECT newest.action_key FROM public.canonical_audit_events newest
         WHERE newest.organization_id=g.organization_id AND newest.target_id=g.id AND newest.target_type='grant'
           AND newest.result='success' ORDER BY newest.id DESC LIMIT 1)
       AND a.action_key='admin.access_delegation.suspend')
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_DELEGATIONS_MUST_BE_REVOKED'; END IF;
 FOR step IN SELECT * FROM (VALUES
    ('p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)','9c4e30ed318ab7e3d03f43ce285827bf'),
    ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','bd3441134b6d64ee5e158717435a8e99'),
    ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamp with time zone,timestamp with time zone)','cca0ea241400ec94d505868909457080'),
    ('p6one_admin_access_delegation.options(uuid)','aee4ac206a1a60f94102eec7e8b30583'),
    ('p6one_admin_access_delegation.tenant_submodule_contracts()','9c44a601a1e266611ee20d04e67de1ea'),
    ('p6one_admin_access_delegation.tenant_submodule_membership(uuid,uuid,uuid,text)','7a59cc6127fea18c6d140990d1dbf9da')
 ) AS guards(signature,fingerprint) LOOP
   source:=replace(pg_get_functiondef(to_regprocedure(step.signature)),chr(13),'');
   IF md5(source) IS DISTINCT FROM step.fingerprint THEN
     RAISE EXCEPTION 'FINANCE_EXPENSE_DELEGATION_PREDECESSOR %',step.signature;
   END IF;
 END LOOP;

 FOR step IN SELECT * FROM (VALUES
    ('p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)','9c4e30ed318ab7e3d03f43ce285827bf'),
    ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','bd3441134b6d64ee5e158717435a8e99'),
    ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamp with time zone,timestamp with time zone)','cca0ea241400ec94d505868909457080'),
    ('p6one_admin_access_delegation.options(uuid)','aee4ac206a1a60f94102eec7e8b30583'),
    ('p6one_admin_access_delegation.tenant_submodule_contracts()','9c44a601a1e266611ee20d04e67de1ea'),
    ('p6one_admin_access_delegation.tenant_submodule_membership(uuid,uuid,uuid,text)','7a59cc6127fea18c6d140990d1dbf9da')
 ) AS targets(signature,fingerprint) LOOP
   source:=replace(pg_get_functiondef(to_regprocedure(step.signature)),chr(13),'');
   changed:=false;
   FOR edit IN SELECT * FROM (VALUES
    (1,'p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',$old$THEN v_offers:=v_offers || jsonb_build_array(v_tuple||jsonb_build_object('max_ends_at',v_max_end)); END IF;
 END LOOP;$old$,$new$THEN v_offers:=jsonb_build_array(v_tuple||jsonb_build_object('max_ends_at',v_max_end)); END IF;$new$),
    (2,'p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',$old$ IF v_max_end>v_now AND v_options @> jsonb_build_array(v_tuple)$old$,$new$ IF v_max_end>v_now AND (p6one_admin_access_delegation.options(p_tenant)->'options') @> jsonb_build_array(v_tuple)$new$),
    (3,'p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',$old$ v_options:=p6one_admin_access_delegation.options(p_tenant)->'options';
 FOR v_contract IN
  SELECT * FROM p6one_admin_access_delegation.tenant_submodule_contracts()
  WHERE scope_key=p_scope ORDER BY module_key,permission_key
 LOOP
 v_tuple:=jsonb_build_object('module_key',v_contract.module_key,'permission_key',v_contract.permission_key,'scope_key',p_scope);
 SELECT m.ends_at INTO v_recipient_end$old$,$new$ SELECT m.ends_at INTO v_recipient_end$new$),
    (4,'p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',$old$ IF NOT EXISTS (SELECT FROM p6one_admin_access_delegation.tenant_submodule_contracts() WHERE scope_key=p_scope)
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
$old$,$new$ SELECT * INTO v_contract FROM p6one_admin_access_delegation.tenant_submodule_contracts() WHERE scope_key=p_scope;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 v_tuple:=jsonb_build_object('module_key',v_contract.module_key,'permission_key',v_contract.permission_key,'scope_key',p_scope);
$new$),
    (5,'p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',$old$ v_contract record;
 v_options jsonb;$old$,$new$ v_contract record;$new$),
    (6,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$old$ELSE p_permission='READ'
           OR (p_module,p_permission,p_scope)=('documents','EXPORT','document')
           OR (v_tenant_scope AND (p_module,p_permission,p_scope)=('finance','WRITE','finance.expenses')) END$old$,$new$ELSE p_permission='READ' OR (p_module,p_permission,p_scope)=('documents','EXPORT','document') END$new$),
    (7,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamp with time zone,timestamp with time zone)',$old$SELECT * INTO v_tenant_contract FROM p6one_admin_access_delegation.tenant_submodule_contracts() c
 WHERE (c.scope_key,c.module_key,c.permission_key)=(v_scope,v_module,v_permission);$old$,$new$SELECT * INTO v_tenant_contract FROM p6one_admin_access_delegation.tenant_submodule_contracts() c WHERE c.scope_key=v_scope;$new$),
    (8,'p6one_admin_access_delegation.options(uuid)',$old$CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE
       AND (permission.permission_key IN ('READ','SHARE')
         OR public.p6one_authorize(p_tenant,m.module_key,permission.permission_key,
           CASE WHEN public.is_platform_superadmin() THEN tc.founder_authority_scope ELSE catalog.scope_key END,
           CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE)))$old$,$new$CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE))$new$),
    (9,'p6one_admin_access_delegation.options(uuid)',$old$LEFT JOIN p6one_admin_access_delegation.tenant_submodule_contracts() tc
     ON (tc.scope_key,tc.module_key,tc.permission_key)=(catalog.scope_key,m.module_key,permission.permission_key)$old$,$new$LEFT JOIN p6one_admin_access_delegation.tenant_submodule_contracts() tc ON tc.scope_key=catalog.scope_key$new$),
    (10,'p6one_admin_access_delegation.tenant_submodule_contracts()',$old$('finance.overview','finance','READ','finance.overview',interval '2 hours',ARRAY['finance_director']),
   ('finance.expenses','finance','READ','finance.expenses',interval '2 hours',ARRAY['manager','member','user']),
   ('finance.expenses','finance','WRITE','finance.expenses',interval '2 hours',ARRAY['manager','member','user'])$old$,$new$('finance.overview','finance','READ','finance.overview',interval '2 hours',ARRAY['finance_director'])$new$)
   ) AS edits(ordinal,signature,needle,replacement) WHERE signature=step.signature ORDER BY ordinal LOOP
     IF (length(source)-length(replace(source,edit.needle,'')))<>length(edit.needle) THEN
       RAISE EXCEPTION 'FINANCE_EXPENSE_DELEGATION_ANCHOR %',step.signature;
     END IF;
     source:=replace(source,edit.needle,edit.replacement);
     changed:=true;
   END LOOP;
   IF changed THEN EXECUTE source; END IF;
 END LOOP;
END
$migration$;

COMMIT;
