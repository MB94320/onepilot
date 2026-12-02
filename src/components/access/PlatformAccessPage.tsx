"use client";

import {use, useState} from "react";
import Link from "next/link";
import {useQuery} from "@tanstack/react-query";
import {Clock3, KeyRound, ShieldCheck, Users} from "lucide-react";
import type {GoldenColumn} from "@/components/golden/GoldenTable";
import {goldenDatasetSelectClassName,goldenSecondaryButtonClassName} from "@/components/golden/GoldenPage";
import {P6BusinessAlert} from "@/components/p6/P6BusinessAlert";
import {P6DataTable} from "@/components/p6/P6DataTable";
import {P6WorkflowSelector} from "@/components/p6/P6LocalSectionSelect";
import {P6Button, P6CoverageNotice, P6Drawer, P6EmptyState, P6EntityCard, P6FilterBar, P6KpiCard, P6KpiGrid, P6Loading, P6PageHeader, P6PageShell} from "@/components/p6/P6Primitives";
import {useP6Tenant} from "@/components/p6/P6TenantContext";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {useWorkspaceQuery} from "@/components/p6/useWorkspaceQuery";
import PageTutorial from "@/components/ui/PageTutorial";
import {formatP6Date,formatP6Number} from "@/lib/p6-ui/formatters";
import {createClient} from "@/lib/supabase/client";
import {accessRegistryResultState,AccessRegistryReadError,readAccessRegistryPage} from "@/lib/pilotage/accessRegistryRead";
import {getPlatformAccessCopy,platformAccessExpiry,platformAccessState} from "./platformAccessEditorCopy";

const supabase = createClient();
const workspaceDefaults={access_view:"pilotage",access_state:"",access_search:""};
const accessStates=["active","scheduled","suspended","expired","archived","unknown"] as const;

async function loadAccess(organizationId: string, canReadResources: boolean, delegated: boolean) {
  const query=supabase.from("platform_access_grants")
    .select("id,employee_id,external_name,external_email,module_key,submodule_keys,permission_matrix,access_level,can_export,can_share,status,starts_at,ends_at,archived_at,effect,justification",{count:"exact"})
    .eq("organization_id",organizationId);
  if(delegated)query.eq("module_key","pilotage").contains("submodule_keys",["accès & partage"]);
  const result=await query.order("created_at",{ascending:false}).order("id").limit(1000);
  const {rows,complete}=readAccessRegistryPage(result);
  const employeeIds=[...new Set(rows.flatMap(row=>row.employee_id?[row.employee_id]:[]))];
  const identities:Record<string,{name:string|null;email:string|null}>={};
  if(canReadResources){
    for(let offset=0;offset<employeeIds.length;offset+=100){
      const {data}=await supabase.from("hr_employee_overview").select("id,full_name,professional_email")
        .eq("organization_id",organizationId).in("id",employeeIds.slice(offset,offset+100));
      for(const employee of data??[]){
        if(employee.id) identities[employee.id]={name:employee.full_name,email:employee.professional_email};
      }
    }
  }
  return {rows,complete,identities};
}

type Grant=Awaited<ReturnType<typeof loadAccess>>["rows"][number];

function knownLabel(labels:Record<string,string>,value:string,fallback:string) {
  return Object.hasOwn(labels,value) ? labels[value] : fallback;
}

export default function PlatformAccessPage({params,delegated=false}:{params:Promise<{orgId:string}>;delegated?:boolean}) {
  const {orgId}=use(params);
  const language=useP6SelectorLanguage();
  const locale=language==="EN"?"en":"fr";
  const copy=getPlatformAccessCopy(language);
  const {active,canAdmin,allowedModules}=useP6Tenant();
  const organizationId=active&&(active.id===orgId||active.slug===orgId)?active.id:null;
  const canReadResources=!delegated&&allowedModules.includes("resources");
  const query=useQuery({queryKey:["platform-access-history",organizationId,canReadResources,delegated],queryFn:()=>loadAccess(organizationId!,canReadResources,delegated),enabled:Boolean(organizationId),retry:false,gcTime:0});
  const [workspace,setWorkspace]=useWorkspaceQuery(workspaceDefaults);
  const [selected,setSelected]=useState<string|null>(null);
  const [now]=useState(()=>Date.now());
  const view=workspace.access_view==="analyses"||workspace.access_view==="alerts"?workspace.access_view:"pilotage";
  const stateFilter=workspace.access_state==="soon"?"soon":accessStates.find(state=>state===workspace.access_state);
  const data=query.isSuccess?query.data:undefined;
  const rows=data?.rows??[];
  const failure=query.error instanceof AccessRegistryReadError ? query.error.reason : "source";
  const errorTitle=failure==="permission"?copy.states.permission:failure==="session"?copy.states.session:copy.states.error;
  const grantState=(row:Grant)=>platformAccessState(row,now);
  const moduleLabel=(row:Grant)=>knownLabel(copy.modules,row.module_key,copy.register.unknown);
  const permission=(value:string)=>knownLabel(copy.levels,value,copy.register.unknown);
  const identity=(row:Grant)=>row.employee_id?data?.identities[row.employee_id]:undefined;
  const recipient=(row:Grant)=>identity(row)?.name||row.external_name||row.external_email||copy.register.identityUnknown;
  const email=(row:Grant)=>identity(row)?.email||row.external_email||copy.register.unknown;
  const effect=(row:Grant)=>row.effect==="allow"?copy.register.allow:row.effect==="deny"?copy.register.deny:copy.register.unknown;
  const date=(value:string|null)=>formatP6Date(value,{locale,fallback:copy.register.unknown});
  const endDate=(row:Grant)=>row.ends_at?date(row.ends_at):copy.register.noEnd;
  const permissions=(row:Grant)=>{
    const matrix=row.permission_matrix&&typeof row.permission_matrix==="object"&&!Array.isArray(row.permission_matrix)?row.permission_matrix:{};
    return row.submodule_keys.length ? row.submodule_keys.map(key=>{
      const level=Object.hasOwn(matrix,key)?matrix[key]:undefined;
      return key+" · "+permission(typeof level==="string"?level:row.access_level);
    }).join(", ") : copy.fullModule+" · "+permission(row.access_level);
  };
  const activeRows=rows.filter(row=>grantState(row)==="active");
  const upcoming=activeRows.filter(row=>platformAccessExpiry(row.ends_at,now)==="soon");
  const search=workspace.access_search.trim().toLocaleLowerCase(locale);
  const visibleRows=rows.filter(row=>(!stateFilter||(stateFilter==="soon"?upcoming.includes(row):grantState(row)===stateFilter))&&(!search||
    [recipient(row),email(row),moduleLabel(row),permission(row.access_level),...row.submodule_keys].join(" ").toLocaleLowerCase(locale).includes(search)));
  const current=selected?visibleRows.find(row=>row.id===selected):undefined;
  const total=(value:number)=>data?.complete?formatP6Number(value,{locale}):copy.register.unknown;
  const resultState=accessRegistryResultState(rows.length,visibleRows.length,data?.complete===true);
  const emptyTitle=resultState==="filtered"?copy.states.filtered:resultState==="incomplete"?copy.states.incomplete:copy.register.empty;
  const resetFilters=()=>setWorkspace({access_search:"",access_state:""});
  const columns:GoldenColumn<Grant>[]=[
    {key:"recipient",label:copy.register.person,value:recipient},
    {key:"module",label:copy.module,value:moduleLabel},
    {key:"permission",label:copy.accessLevel,value:row=>permission(row.access_level)},
    {key:"effect",label:copy.register.effect,value:effect},
    {key:"status",label:copy.register.status,value:row=>copy.register[grantState(row)]},
    {key:"start",label:copy.register.starts,value:row=>row.starts_at,displayValue:row=>date(row.starts_at)},
    {key:"end",label:copy.register.ends,value:row=>row.ends_at,displayValue:endDate},
  ];

  const adminHref=organizationId&&canAdmin&&!delegated?"/"+encodeURIComponent(orgId)+"/admin/utilisateurs":null;
  const help=<PageTutorial compact title={copy.page.title} description={copy.help.description}
    objectives={[copy.register.history]} steps={[]} analyses={[{title:copy.views.analyses,description:copy.help.analysis}]} recommendations={[]}/>;
  return <P6PageShell composition={{
    header:<P6PageHeader title={copy.page.title} description={copy.page.description} helpAction={help}
      actions={adminHref&&<Link className={goldenSecondaryButtonClassName} href={adminHref}>{copy.page.admin}</Link>}/>,
    kpis:<P6KpiGrid>
      <P6KpiCard icon={Users} label={copy.stats.visible} value={total(rows.length)}/>
      <P6KpiCard icon={ShieldCheck} label={copy.stats.valid} value={total(activeRows.length)} accent="emerald"/>
      <P6KpiCard icon={Clock3} label={copy.stats.soon} value={total(upcoming.length)} accent="amber"/>
      <P6KpiCard icon={KeyRound} label={copy.stats.expired} value={total(rows.filter(row=>grantState(row)==="expired").length)}/>
    </P6KpiGrid>,
    scope:view==="pilotage"&&data&&rows.length>0&&<P6FilterBar search={workspace.access_search} onSearch={access_search=>setWorkspace({access_search})}
      active={Boolean(search||stateFilter)} onReset={resetFilters} resultCount={visibleRows.length} totalCount={rows.length}>
      <select aria-label={copy.register.scope} value={stateFilter??""} onChange={event=>setWorkspace({access_state:event.target.value})} className={goldenDatasetSelectClassName}>
        <option value="">{copy.register.all}</option>{accessStates.map(state=><option key={state} value={state}>{copy.register[state]}</option>)}
        <option value="soon">{copy.expiryAlert}</option>
      </select>
    </P6FilterBar>,
    selector:<P6WorkflowSelector label={copy.views.label} value={view} onChange={access_view=>setWorkspace({access_view})}
      items={[{key:"pilotage",label:copy.views.pilotage},{key:"analyses",label:copy.views.analyses},{key:"alerts",label:copy.views.alerts}]}/>,
  }}>
    {!organizationId?<P6EmptyState title={copy.states.context}/>
      :query.isError?<P6EmptyState title={errorTitle} action={failure==="session"
        ?<Link className={goldenSecondaryButtonClassName} href="/login">{copy.states.signIn}</Link>
        :failure==="source"&&<P6Button onClick={()=>void query.refetch()}>{copy.states.retry}</P6Button>}/>
      :!data?<P6Loading label={copy.states.load}/>
      :<>
        {!data.complete&&<P6CoverageNotice title={copy.states.partial} tone="warning">{copy.states.partialDetail}</P6CoverageNotice>}
        {view==="pilotage"&&<P6DataTable label={copy.register.title} legend={copy.register.history} rows={visibleRows} columns={columns}
          canCopy={false} canExport={false} emptyTitle={emptyTitle} emptyDescription={resultState==="filtered"?copy.states.filteredDetail:resultState==="incomplete"?copy.states.partialDetail:copy.states.emptyDetail} onSelect={row=>setSelected(row.id)} selectedId={current?.id}
          searchControl={{value:workspace.access_search,onChange:access_search=>setWorkspace({access_search}),rowsAlreadyFiltered:true}}
          renderCard={row=><P6EntityCard title={recipient(row)} description={moduleLabel(row)} onView={()=>setSelected(row.id)}
            badges={<span>{copy.register[grantState(row)]} · {effect(row)}</span>}>{copy.register.ends} · {endDate(row)}</P6EntityCard>}/>}
        {view==="analyses"&&<P6DataTable label={copy.views.analyses} legend={copy.help.analysis} canCopy={false} canExport={false}
          rows={accessStates.map(state=>({id:state,state:copy.register[state],count:data.complete?rows.filter(row=>grantState(row)===state).length:null}))}
          columns={[{key:"state",label:copy.register.status,value:row=>row.state},{key:"count",label:copy.stats.visible,value:row=>row.count,
            displayValue:row=>row.count===null?copy.register.unknown:formatP6Number(row.count,{locale})}]}/>}
        {view==="alerts"&&(upcoming.length
          ?<P6BusinessAlert tone="warning" title={copy.expiryAlert} observed={formatP6Number(upcoming.length,{locale})}
            recommendation={copy.expiresSoon} action={<P6Button onClick={()=>setWorkspace({access_view:"pilotage",access_state:"soon",access_search:""})}>{copy.views.pilotage}</P6Button>}/>
          :data.complete&&<P6EmptyState title={copy.views.noAlerts}/>)}
      </>}
    {current&&view==="pilotage"&&<P6Drawer title={copy.register.detail} subtitle={recipient(current)} onClose={()=>setSelected(null)}>
      <dl className="grid gap-4 sm:grid-cols-2">
        {[
          [copy.register.email,email(current)],[copy.module,moduleLabel(current)],
          [copy.register.status,copy.register[grantState(current)]],[copy.register.effect,effect(current)],
          [copy.register.starts,date(current.starts_at)],[copy.register.ends,endDate(current)],
          [copy.submodulePermissions,permissions(current)],
          [copy.register.export,current.can_export?copy.register.yes:copy.register.no],
          [copy.register.share,current.can_share?copy.register.yes:copy.register.no],
          [copy.register.reason,current.justification??copy.register.unknown],
        ].map(([label,value])=><div key={label}><dt className="text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</dt>
          <dd className="mt-1 break-words text-sm">{value}</dd></div>)}
      </dl>
    </P6Drawer>}
  </P6PageShell>;
}
