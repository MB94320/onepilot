"use client";
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {use,useState} from 'react';
import {useQuery,useQueryClient,useMutation} from '@tanstack/react-query';
import {CheckCircle2,Clock3,ListChecks,Plus,AlertTriangle,TrendingUp} from 'lucide-react';
import {Bar,BarChart,CartesianGrid,Legend,PolarAngleAxis,PolarGrid,PolarRadiusAxis,Radar,RadarChart,ResponsiveContainer} from 'recharts';
import {P6ChartTooltip as Tooltip,P6ChartXAxis as XAxis,P6ChartYAxis as YAxis} from '@/components/p6/P6ChartFormatting';
import {BusinessWorkflowNav} from '@/components/layout/BusinessLocalNav';
import PageTutorial from '@/components/ui/PageTutorial';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {P6KpiGrid,P6PageShell,P6PageHeader,P6FilterBar,P6Button,P6EmptyState} from '@/components/p6/P6Primitives';
import {GoldenBlock} from '@/components/golden/GoldenPage';
import {ResourceKpiCard} from './ResourceKpiCard';
import {ResourceDataTable} from './ResourceDataTable';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {GovernedResourceChartCard as HrChartCard} from './ResourceChartCard';
import {ResourceOperationalRegister} from './ResourceOperationalRegister';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {HrOnboardingForm} from './HrOnboardingForm';

import {useResourceCapabilities} from './ResourceCapabilities';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {hrSelectClassName,hrCancelButtonClassName,hrSaveButtonClassName} from './HrReferenceUi';
import {createClient} from '@/lib/supabase/client';
import {assertResourceCollectionComplete} from '@/lib/hr/resourceCollection';
import {onboardingThemes as themes,resourceOnboardingSteps,resourceOnboardingSchedule,resourceOnboardingStats as stats,type OnboardingStep} from '@/lib/hr/resourceOnboarding';
import {resourceOnboardingIdentities,type OnboardingDirectoryRow,type OnboardingPerson as Person} from '@/lib/hr/resourceOnboardingIdentities';
type OnboardingRow=Record<string,unknown>&{id:string;employee_id:string;organization_id:string;full_name:string;employee_number:string|null;manager_name:string|null;department_name:string|null;status:string;target_end_date:string|null;archived_at:string|null;risk_level:string;updated_at:string;checklist_items:OnboardingStep[]};
const db=createClient();
const colors={indigo:'#6366f1',emerald:'#10b981',amber:'#f59e0b',rose:'#f43f5e',sky:'#0ea5e9',slate:'#64748b'};
const statusLabels:Record<string,string>={draft:'Brouillon',prepared:'Préparé',in_progress:'En cours',completed:'Terminé',delayed:'En retard',cancelled:'Annulé',archived:'Archivé'};
const statusLabel=(status?:string|null)=>statusLabels[status??'']??'Non renseigné';
const defaults={search:'',status:'all',resource:'all',department:'all',risk:'all',tab:'paths'};
const aliases={search:'onboarding_search',status:'onboarding_status',resource:'resource',department:'onboarding_department',risk:'onboarding_risk',tab:'onboarding_view'};
async function loadData(org:string){
 const base=db.from('organizations').select('id,name,slug');
 const organization=await (/^[a-f0-9-]{36}$/i.test(org)?base.eq('id',org):base.eq('slug',org)).single();
 if(organization.error||!organization.data)throw Error('L’organisation n’est pas accessible.');
 const [people,plans]=await Promise.all([
  db.from('hr_employee_overview').select('id,full_name,employee_number,department_name').eq('organization_id',organization.data.id).limit(1000),
  db.from('hr_onboarding_plans').select('*').eq('organization_id',organization.data.id).order('created_at',{ascending:false}).limit(1000),
 ]);
 if(people.error||plans.error)throw Error('Les ressources ou les plans d’intégration ne sont pas accessibles. Vérifiez les droits ou réessayez.');
 assertResourceCollectionComplete(people.data);assertResourceCollectionComplete(plans.data);
 const employees=people.data as unknown as Person[];
 const byId=await resourceOnboardingIdentities(organization.data.id,plans.data??[],employees,async(tenantId,ids)=>{
  const result=await db.from('p6_hr_safe_directory' as never).select('id,organization_id,employee_number,first_name,last_name')
   .eq('organization_id',tenantId).in('id',ids).limit(ids.length)
   .overrideTypes<OnboardingDirectoryRow[],{merge:false}>();
  return result.error?[]:result.data??[];
 });
 const rows=(plans.data??[]).map(plan=>{const raw=plan as unknown as Record<string,unknown>,person=byId.get(String(raw.employee_id)),manager=byId.get(String(raw.manager_employee_id??''));return {...raw,full_name:person?.full_name??person?.employee_number??'Ressource non accessible',employee_number:person?.employee_number??null,manager_name:manager?.full_name??manager?.employee_number??null,department_name:person?.department_name??null,checklist_items:resourceOnboardingSteps(raw.checklist_items)} as OnboardingRow;});
 return {organization:organization.data,employees,identities:[...byId.values()],rows};
}
function GraphsPanel({ rows }: { rows: OnboardingRow[] }) {
  const themeData = rows.some(row=>row.checklist_items.length) ? [...new Set([...themes,...rows.flatMap(row=>row.checklist_items.map(item=>item.theme))])].map((theme) => {
    const all = rows.flatMap((row) =>
      row.checklist_items.filter((item) => item.theme === theme),
    );
    const value = stats(all);
    return {
      name: theme.replace(" & ", " / "),
      score: value.progress,
      OK: value.ok,
      NOK: value.nok,
      NA: value.na,
    };
  }) : [];
  const serviceMap = new Map<string, number>();
  rows.forEach((row) =>
    serviceMap.set(
      row.department_name || "Non renseigné",
      (serviceMap.get(row.department_name || "Non renseigné") || 0) + 1,
    ),
  );
  const serviceData = Array.from(serviceMap, ([name, value]) => ({
    name,
    value,
  }));
  const statusMap = new Map<string, number>();
  rows.forEach((row) =>
    statusMap.set(
      statusLabel(row.status),
      (statusMap.get(statusLabel(row.status)) || 0) + 1,
    ),
  );
  const statusData = Array.from(statusMap, ([name, value]) => ({
    name,
    value,
  }));
  return (
    <div className="space-y-5">

      <P6ChartGrid>
        <HrChartCard
          title="Réalisation des étapes par thème"
          description="Part des étapes réalisées parmi les étapes applicables ; donnée absente distincte de zéro."
          exportConfig={{
            type: "radar",
            data: themeData,
            nameKey: "name",
            series: [{ key: "score", label: "Réalisation", color: colors.indigo }],
            unit: "%",
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={themeData}>
              <PolarGrid />
              <PolarAngleAxis dataKey="name" tick={{ fontSize: 11 }} />
              <PolarRadiusAxis domain={[0, 100]} />
              <Tooltip />
              <Legend />
              <Radar
                dataKey="score"
                name="Réalisation (%)"
                stroke={colors.indigo}
                fill={colors.indigo}
                fillOpacity={0.24}
              />
            </RadarChart>
          </ResponsiveContainer>
        </HrChartCard>
        <HrChartCard
          title="Onboarding par service"
          description="Répartition des parcours actifs et terminés par service."
          exportConfig={{
            type: "bar",
            data: serviceData,
            nameKey: "name",
            series: [
              { key: "value", label: "Parcours", color: colors.emerald },
            ],
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={serviceData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar
                dataKey="value"
                name="Parcours"
                fill={colors.emerald}
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </HrChartCard>
        <HrChartCard
          title="Étapes réalisées / à réaliser / non applicables"
          description="Détail des critères complets, bloquants ou non applicables."
          exportConfig={{
            type: "bar",
            data: themeData,
            nameKey: "name",
            series: [
              { key: "OK", label: "OK", color: colors.emerald },
              { key: "NOK", label: "À réaliser", color: colors.rose },
              { key: "NA", label: "NA", color: colors.indigo },
            ],
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={themeData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="OK" stackId="a" fill={colors.emerald} />
              <Bar dataKey="NOK" stackId="a" fill={colors.rose} />
              <Bar
                dataKey="NA"
                stackId="a"
                fill={colors.indigo}
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </HrChartCard>
        <HrChartCard
          title="Répartition par statut"
          description="À faire, en cours, terminé, bloqué ou refusé."
          exportConfig={{
            type: "bar",
            data: statusData,
            nameKey: "name",
            series: [{ key: "value", label: "Parcours", color: colors.amber }],
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={statusData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar
                dataKey="value"
                name="Parcours"
                fill={colors.amber}
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </HrChartCard>
      </P6ChartGrid>
    </div>
  );
}


export default function HrOnboardingPage({params}:{params:Promise<{orgId:string}>}){
 const {orgId}=use(params),cap=useResourceCapabilities(),client=useQueryClient();
 const english=useP6SelectorLanguage()==='EN';
 const t=(fr:string,en:string)=>english?en:fr;
 const [scope,setScope]=useWorkspaceQuery(defaults,aliases),[selected,setSelected]=useState<OnboardingRow|null|undefined>(),[history,setHistory]=useState(false);
 const query=useQuery({queryKey:['hr-onboarding',orgId],queryFn:()=>loadData(orgId)});
 const refresh=async()=>{await client.invalidateQueries({queryKey:['hr-onboarding',orgId]});};
 const archive=useMutation({mutationFn:async({row,restore}:{row:OnboardingRow;restore:boolean})=>{
  const result=await db.rpc('p6one_hr_save_onboarding' as never,{p_organization_id:row.organization_id,p_id:row.id,p_expected_updated_at:row.updated_at,p_values:{archived_at:restore?null:new Date().toISOString()}} as never);
  if(result.error)throw Error('Cette action nécessite une autorité habilitée et une version à jour. Aucun état de validation n’est réinitialisé.');},onSuccess:refresh});
 const data=query.data;
 if(query.isLoading)return <p role="status">Chargement des plans d’intégration…</p>;
 if(query.error||!data)return <div role="alert" className="space-y-3 rounded-lg border p-4"><p>{query.error?.message??'Les données ne sont pas accessibles.'}</p><button type="button" className={hrCancelButtonClassName} onClick={()=>void query.refetch()}>Réessayer</button></div>;
 const today=new Date().toLocaleDateString('en-CA');
 const rows=data.rows.filter(row=>(scope.status==='archived'?!!row.archived_at:!row.archived_at)&&(scope.status==='all'||scope.status==='archived'||row.status===scope.status)&&(scope.resource==='all'||row.employee_id===scope.resource)&&(scope.department==='all'||row.department_name===scope.department)&&(scope.risk==='all'||row.risk_level===scope.risk)&&(!scope.search||[row.full_name,row.employee_number,row.manager_name,row.department_name,row.notes].some(value=>String(value??'').toLocaleLowerCase('fr').includes(scope.search.toLocaleLowerCase('fr')))));
 const measured=stats(rows.flatMap(row=>row.checklist_items));
 const late=rows.filter(row=>row.target_end_date&&row.target_end_date<today&&!['completed','cancelled'].includes(row.status));
 const view=['paths','graphs','planning','alerts'].includes(scope.tab)?scope.tab:'paths';
 const isActive=(row:OnboardingRow)=>!row.archived_at&&!['completed','cancelled'].includes(row.status);
 const people=new Map(data.identities.map(person=>[person.id,person.full_name??person.employee_number]));
 const planning=view==='planning'?rows.flatMap(row=>resourceOnboardingSchedule(row.checklist_items,today,isActive(row))
  .map(({step,...schedule})=>({
   id:row.id+'/'+step.id,
   row,
   step,
   owner:typeof step.owner_employee_id==='string'?people.get(step.owner_employee_id)??null:null,
   ...schedule,
  }))).sort((a,b)=>(a.due??'9999-12-31').localeCompare(b.due??'9999-12-31')):[];
 const stepState=(row:typeof planning[number])=>row.overdue?t('En retard','Overdue'):
  row.step.status==='OK'?t('Réalisée','Completed'):row.step.status==='NOK'?t('À réaliser','To do'):
  row.step.status==='NA'?t('Non applicable','Not applicable'):t('Non qualifiée','Unknown');
 const displayDate=(date:string|null)=>formatP6Date(date,{locale:english?'en':'fr'});
 const alertRows=view==='alerts'?rows.flatMap(row=>{
  const checklist=stats(row.checklist_items);
  const reasons=[
   late.includes(row)?'Fin cible dépassée.':'',
   resourceOnboardingSchedule(row.checklist_items,today,isActive(row)).some(step=>step.overdue)
    ?t('Au moins une étape est en retard.','At least one step is overdue.'):'',
   row.risk_level==='high'?'Risque élevé déclaré.':'',
   !row.manager_employee_id?'Responsable non renseigné.':'',
   !checklist.applicable?'Aucune étape applicable renseignée.':'',
   checklist.unknown>0?'Des états d’étape ne sont pas qualifiés.':'',
  ].filter(Boolean);
  return reasons.length?[{row,reasons}]:[];
 }):[];
 const metrics=[{meaning:'context' as const,label:'Plans d’intégration',value:rows.length,description:'Plans canoniques du périmètre chargé.',icon:ListChecks},{meaning:'completed' as const,label:'Clôturés',value:rows.filter(row=>row.status==='completed').length,description:'Clôture enregistrée après contrôles serveur.',icon:CheckCircle2},{meaning:'overdue' as const,label:'Échéances dépassées',value:late.length,description:'Fin cible passée, hors plans terminés ou annulés.',icon:AlertTriangle},{meaning:'context' as const,available:measured.progress!==null,label:'Étapes réalisées',value:measured.progress===null?'Non calculable':measured.progress+' %',description:'Étapes réalisées / étapes applicables ; les états inconnus empêchent le calcul.',icon:TrendingUp}];
 return <P6PageShell composition={{
  header: <P6PageHeader title="Onboarding" subtitle="Intégration opérationnelle des ressources · responsables, échéances, preuves et décisions" helpAction={<> <PageTutorial compact title="Guide du parcours" description="Préparer le plan, affecter les étapes, suivre les preuves et enregistrer les décisions indépendantes."/> </>} actions={<>

{<><button type="button" className={hrCancelButtonClassName} onClick={()=>setHistory(!history)}><Clock3 className="h-4 w-4"/>Historique RH</button><button type="button" className={hrSaveButtonClassName} disabled={!cap.canWrite} onClick={()=>setSelected(null)}><Plus className="h-4 w-4"/>Nouveau plan</button></>}
</>}/>,
  form: selected!==undefined&&<HrOnboardingForm organizationId={data.organization.id} employees={data.employees} row={selected} onClose={()=>setSelected(undefined)} onSaved={refresh}/>,
  kpis: <P6KpiGrid>{metrics.map(metric=><ResourceKpiCard key={metric.label} {...metric}/>)}</P6KpiGrid>,
  scope: <P6FilterBar search={scope.search} onSearch={search=>setScope({search})} resultCount={rows.length} totalCount={data.rows.length} active={Object.keys(defaults).some(key=>key!=='tab'&&scope[key as keyof typeof scope]!==defaults[key as keyof typeof defaults])} onReset={()=>setScope({...defaults,tab:view})}>
   <select aria-label="Statut des plans" className={hrSelectClassName} value={scope.status} onChange={e=>setScope({status:e.target.value})}><option value="all">Tous les statuts</option>{Object.entries(statusLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
   <select aria-label="Ressource des plans" className={hrSelectClassName} value={scope.resource} onChange={e=>setScope({resource:e.target.value})}><option value="all">Toutes les ressources</option>{data.identities.map(p=><option key={p.id} value={p.id}>{p.full_name??p.employee_number??p.id}</option>)}</select>
   <select aria-label="Service des plans" className={hrSelectClassName} value={scope.department} onChange={e=>setScope({department:e.target.value})}><option value="all">Tous les services</option>{[...new Set(data.employees.map(p=>p.department_name).filter((n):n is string=>!!n))].map(n=><option key={n} value={n}>{n}</option>)}</select>
   <select aria-label="Risque des plans" className={hrSelectClassName} value={scope.risk} onChange={e=>setScope({risk:e.target.value})}><option value="all">Tous les risques</option><option value="normal">Courant</option><option value="watch">À surveiller</option><option value="high">Élevé</option></select>
  </P6FilterBar>,
  selector: <div className="space-y-3">
   <BusinessWorkflowNav/>
   <P6WorkflowSelector label="Espace Onboarding" value={view} onChange={tab=>setScope({tab})} items={[{key:'paths',label:'Plans d’intégration'},{key:'graphs',label:'Analyses'},{key:'planning',label:t('Planning','Schedule')},{key:'alerts',label:'Alertes'}]}/>
  </div>,
 }}>
  {archive.error&&<p role="alert">{archive.error.message}</p>}
  {history&&<ResourceAuditPanel organizationId={data.organization.id} employeeId={scope.resource==='all'?undefined:scope.resource}/>}
  {view==='paths'&&<ResourceOperationalRegister kind="onboarding" rows={rows} onOpen={row=>setSelected(row as OnboardingRow)} onArchive={row=>archive.mutate({row:row as OnboardingRow,restore:false})} onRestore={row=>archive.mutate({row:row as OnboardingRow,restore:true})}/>}
  {view==='graphs'&&<GraphsPanel rows={rows}/>}
  {view==='planning'&&<ResourceDataTable
   label={t('Planning des étapes d’intégration','Onboarding step schedule')}
   contextKey="rh-onboarding-schedule"
   rows={planning}
   selectablePageSize
   emptyDescription={t('Aucune étape enregistrée dans les plans du périmètre sélectionné.','No saved steps in the selected plans.')}
   exportConfig={{fileName:'onboarding-planning'}}
   actions={item=><P6Button variant="secondary" onClick={()=>setSelected(item.row)}>{t('Ouvrir le plan','Open plan')}</P6Button>}
   columns={[
    {key:'step',label:t('Étape','Step'),value:item=>item.step.label},
    {key:'employee',label:t('Ressource','Employee'),value:item=>item.row.full_name},
    {key:'theme',label:t('Thème','Theme'),value:item=>item.step.theme},
    {key:'owner',label:t('Responsable','Owner'),value:item=>item.owner},
    {key:'start',label:t('Début prévu','Planned start'),value:item=>item.plannedStart,render:item=>displayDate(item.plannedStart),filter:{kind:'date'}},
    {key:'due',label:t('Échéance','Due date'),value:item=>item.due,render:item=>displayDate(item.due),filter:{kind:'date'}},
    {key:'completed',label:t('Date réelle','Completion date'),value:item=>item.completed,render:item=>displayDate(item.completed),filter:{kind:'date'}},
    {key:'status',label:t('Statut','Status'),value:stepState,render:item=>item.overdue?<strong className="text-rose-700 dark:text-rose-300">{stepState(item)}</strong>:stepState(item)},
   ]}
  />}
  {view==='alerts'&&<GoldenBlock semantic="alert" icon={AlertTriangle} title="Points à traiter" counter={alertRows.length}>
   {alertRows.length>0?<ul className="space-y-3">{alertRows.map(({row,reasons})=><li key={row.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
    <div className="min-w-0">
     <h3 className="text-sm font-semibold">{row.full_name}</h3>
     <p className="mt-1 text-sm">{reasons.join(' ')}</p>
    </div>
    <P6Button variant="secondary" onClick={()=>setSelected(row)}>Ouvrir le plan</P6Button>
   </li>)}</ul>:<P6EmptyState title="Aucun point à traiter" description="Les plans du périmètre sélectionné ne présentent aucun des signaux suivis dans cette vue."/>}
   <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">L’absence d’alerte ne constitue pas une validation du plan.</p>
  </GoldenBlock>}
 </P6PageShell>;
}
