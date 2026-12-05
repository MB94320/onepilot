BEGIN;

-- Add delegable READ/WRITE for a personal expense draft. No assignment or RH access.
DO $migration$
DECLARE
 step record;
 edit record;
 source text;
 changed boolean;
BEGIN
 IF to_regprocedure('p6one_finance_expense.allowed(uuid,text)') IS NULL OR NOT EXISTS (
   SELECT FROM public.canonical_scope_registry WHERE scope_key='finance.expenses' AND resource_bound
 ) THEN RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_REQUIRED'; END IF;
 FOR step IN SELECT * FROM (VALUES
    ('p6one_admin_access_delegation.tenant_submodule_contracts()','003948322214a837f018cb1f75043f81'),
    ('p6one_admin_access_delegation.options(uuid)','f33e0c5c0c92b8329d7caed238160670'),
    ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamp with time zone,timestamp with time zone)','30029a07c8115d7488b17f145802d224'),
    ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','99ee48b34989325679d5d4f262db1792'),
    ('p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)','91294b150f9bc2ae2818f8b88095566e'),
    ('p6one_admin_access_delegation.tenant_submodule_membership(uuid,uuid,uuid,text)','7a59cc6127fea18c6d140990d1dbf9da')
 ) AS guards(signature,fingerprint) LOOP
   source:=replace(pg_get_functiondef(to_regprocedure(step.signature)),chr(13),'');
   IF md5(source) IS DISTINCT FROM step.fingerprint THEN
     RAISE EXCEPTION 'FINANCE_EXPENSE_DELEGATION_PREDECESSOR %',step.signature;
   END IF;
 END LOOP;

 FOR step IN SELECT * FROM (VALUES
    ('p6one_admin_access_delegation.tenant_submodule_contracts()','003948322214a837f018cb1f75043f81'),
    ('p6one_admin_access_delegation.options(uuid)','f33e0c5c0c92b8329d7caed238160670'),
    ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamp with time zone,timestamp with time zone)','30029a07c8115d7488b17f145802d224'),
    ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','99ee48b34989325679d5d4f262db1792'),
    ('p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)','91294b150f9bc2ae2818f8b88095566e'),
    ('p6one_admin_access_delegation.tenant_submodule_membership(uuid,uuid,uuid,text)','7a59cc6127fea18c6d140990d1dbf9da')
 ) AS targets(signature,fingerprint) LOOP
   source:=replace(pg_get_functiondef(to_regprocedure(step.signature)),chr(13),'');
   changed:=false;
   FOR edit IN SELECT * FROM (VALUES
    (1,'p6one_admin_access_delegation.tenant_submodule_contracts()',$old$('finance.overview','finance','READ','finance.overview',interval '2 hours',ARRAY['finance_director'])$old$,$new$('finance.overview','finance','READ','finance.overview',interval '2 hours',ARRAY['finance_director']),
   ('finance.expenses','finance','READ','finance.expenses',interval '2 hours',ARRAY['manager','member','user']),
   ('finance.expenses','finance','WRITE','finance.expenses',interval '2 hours',ARRAY['manager','member','user'])$new$),
    (2,'p6one_admin_access_delegation.options(uuid)',$old$LEFT JOIN p6one_admin_access_delegation.tenant_submodule_contracts() tc ON tc.scope_key=catalog.scope_key$old$,$new$LEFT JOIN p6one_admin_access_delegation.tenant_submodule_contracts() tc
     ON (tc.scope_key,tc.module_key,tc.permission_key)=(catalog.scope_key,m.module_key,permission.permission_key)$new$),
    (3,'p6one_admin_access_delegation.options(uuid)',$old$CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE))$old$,$new$CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE
       AND (permission.permission_key IN ('READ','SHARE')
         OR public.p6one_authorize(p_tenant,m.module_key,permission.permission_key,
           CASE WHEN public.is_platform_superadmin() THEN tc.founder_authority_scope ELSE catalog.scope_key END,
           CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE)))$new$),
    (4,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamp with time zone,timestamp with time zone)',$old$SELECT * INTO v_tenant_contract FROM p6one_admin_access_delegation.tenant_submodule_contracts() c WHERE c.scope_key=v_scope;$old$,$new$SELECT * INTO v_tenant_contract FROM p6one_admin_access_delegation.tenant_submodule_contracts() c
 WHERE (c.scope_key,c.module_key,c.permission_key)=(v_scope,v_module,v_permission);$new$),
    (5,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$old$ELSE p_permission='READ' OR (p_module,p_permission,p_scope)=('documents','EXPORT','document') END$old$,$new$ELSE p_permission='READ'
           OR (p_module,p_permission,p_scope)=('documents','EXPORT','document')
           OR (v_tenant_scope AND (p_module,p_permission,p_scope)=('finance','WRITE','finance.expenses')) END$new$),
    (6,'p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',$old$ v_contract record;$old$,$new$ v_contract record;
 v_options jsonb;$new$),
    (7,'p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',$old$ SELECT * INTO v_contract FROM p6one_admin_access_delegation.tenant_submodule_contracts() WHERE scope_key=p_scope;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 v_tuple:=jsonb_build_object('module_key',v_contract.module_key,'permission_key',v_contract.permission_key,'scope_key',p_scope);
$old$,$new$ IF NOT EXISTS (SELECT FROM p6one_admin_access_delegation.tenant_submodule_contracts() WHERE scope_key=p_scope)
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
$new$),
    (8,'p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',$old$ SELECT m.ends_at INTO v_recipient_end$old$,$new$ v_options:=p6one_admin_access_delegation.options(p_tenant)->'options';
 FOR v_contract IN
  SELECT * FROM p6one_admin_access_delegation.tenant_submodule_contracts()
  WHERE scope_key=p_scope ORDER BY module_key,permission_key
 LOOP
 v_tuple:=jsonb_build_object('module_key',v_contract.module_key,'permission_key',v_contract.permission_key,'scope_key',p_scope);
 SELECT m.ends_at INTO v_recipient_end$new$),
    (9,'p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',$old$ IF v_max_end>v_now AND (p6one_admin_access_delegation.options(p_tenant)->'options') @> jsonb_build_array(v_tuple)$old$,$new$ IF v_max_end>v_now AND v_options @> jsonb_build_array(v_tuple)$new$),
    (10,'p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',$old$THEN v_offers:=jsonb_build_array(v_tuple||jsonb_build_object('max_ends_at',v_max_end)); END IF;$old$,$new$THEN v_offers:=v_offers || jsonb_build_array(v_tuple||jsonb_build_object('max_ends_at',v_max_end)); END IF;
 END LOOP;$new$)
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
