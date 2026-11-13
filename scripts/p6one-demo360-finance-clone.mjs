import assert from "node:assert/strict";

const table="public.project_financial_periods";
const fields="id,organization_id,project_id,period_start,period_end,production_amount,actual_cost,period_margin_amount,period_margin_percent";
const inserted="organization_id,project_id,period_start,period_end,production_amount,actual_cost";
const updated="production_amount,actual_cost";

export const financeCloneAccessSql=[
  "BEGIN;",
  "DO $$ BEGIN IF current_database()<>'p6one_demo360_v25' OR EXISTS(SELECT FROM auth.users) OR EXISTS(SELECT FROM public.organizations)",
  "OR NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='public.project_financial_periods'::regclass AND tgname='audit_pmo_project_financial_periods' AND tgenabled='O')",
  "THEN RAISE EXCEPTION 'DEMO_FINANCE_CLONE_PRECONDITION'; END IF; END $$;",
  "SET LOCAL ROLE postgres;",
  "CREATE POLICY demo_finance_project_ref ON public.project_projects FOR SELECT TO authenticated",
  "USING ((SELECT auth.uid()) IS NOT NULL AND public.p6one_authorize(organization_id,'projects','READ','project',id));",
  "GRANT SELECT(id,organization_id) ON public.project_projects TO authenticated;",
  ...["SELECT","INSERT","UPDATE"].map(command=>{
    const permit=command==="SELECT"?"READ":"WRITE";
    const scope="((SELECT auth.uid()) IS NOT NULL AND public.p6one_authorize(organization_id,'finance','"+permit+"')",
    boundary=" AND public.p6one_authorize(organization_id,'projects','"+permit+"','project',project_id)",
    project=" AND EXISTS(SELECT FROM public.project_projects p WHERE p.id=project_financial_periods.project_id AND p.organization_id=project_financial_periods.organization_id))";
    const condition=scope+boundary+project;
    return "CREATE POLICY demo_finance_"+command.toLowerCase()+" ON "+table+" FOR "+command+" TO authenticated"
      +(command==="INSERT"?"":" USING "+condition)
      +(command==="SELECT"?"":" WITH CHECK "+condition)+";";
  }),
  "GRANT SELECT("+fields+") ON "+table+" TO authenticated;",
  "GRANT INSERT("+inserted+") ON "+table+" TO authenticated;",
  "GRANT UPDATE("+updated+") ON "+table+" TO authenticated;",
  "COMMIT;",
].join("\n");

export function checkFinanceClone({reader,writer,approver,project,calls,psql,scratch,bank,requireResponse}) {
  psql(scratch,bank,[
    "INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,reason,created_by)",
    "VALUES ('"+writer.id+"','"+writer.user+"','projects','WRITE','project','"+project.id+"','allow','Écriture de la période Finance en clone','"+approver.user+"');",
  ].join("\n"));
  const path="/project_financial_periods";
  const select="?select="+fields;
  const payload={organization_id:writer.id,project_id:project.id,period_start:"2026-11-01",period_end:"2026-11-30",
    production_amount:12500,actual_cost:7400};
  const got=requireResponse(calls(path+select,{token:writer.token,method:"POST",payload,prefer:"return=representation"}),"Création période Finance");
  assert.equal(got.length,1);
  const period=got[0];
  assert.equal(Number(period.period_margin_amount),5100);
  const patch=path+"?id=eq."+period.id+"&select="+fields;
  const updatedPeriod=requireResponse(calls(patch,{token:writer.token,method:"PATCH",payload:{actual_cost:7500},prefer:"return=representation"}),"Mise à jour période Finance");
  assert.equal(Number(updatedPeriod[0]?.period_margin_amount),5000);
  const after=requireResponse(calls(patch,{token:writer.token}),"Relecture période Finance");
  assert.equal(Number(after[0]?.period_margin_amount),5000);
  assert.deepEqual(requireResponse(calls(patch,{token:reader.token}),"Refus lecture Finance intertenant"),[]);
  const foreignInsert=calls(path,{token:reader.token,method:"POST",payload});
  assert.ok([401,403].includes(foreignInsert.status));
  const foreignPatch=calls(patch,{token:reader.token,method:"PATCH",payload:{actual_cost:0},prefer:"return=representation"});
  assert.deepEqual(requireResponse(foreignPatch,"Aucune période Finance modifiable hors tenant"),[]);
  const transfer=calls(patch,{token:writer.token,method:"PATCH",payload:{project_id:project.id}});
  assert.ok([401,403].includes(transfer.status));
  assert.ok([401,403,404].includes(calls(path+"?select=id").status));
  const audit=JSON.parse(psql(scratch,bank,"SELECT json_build_object('events',count(*),'actor',bool_and(actor_user_id='"+writer.user+"')) FROM public.project_audit_events WHERE entity_table='project_financial_periods' AND entity_id='"+period.id+"'"));
  assert.deepEqual(audit,{events:2,actor:true});
  return {checks:9,scope:"FINANCE_PROJECT_PERIOD_CLONE",margin:5000,auditEvents:2};
}
