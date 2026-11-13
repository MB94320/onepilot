'use client';
import {useMemo} from 'react';
import {useQuery} from '@tanstack/react-query';
import {CartesianGrid,Legend,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {createClient} from '@/lib/supabase/client';
import {periodCostCurve,type ProjectPeriod} from '@/lib/business/projectCostCurve';
import {p6ChartAxis,p6ChartGrid,p6ChartMargins,p6ChartTooltip,p6MoneyAxis} from '@/lib/p6-ui/chartStyle';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {P6EmptyState} from '@/components/p6/P6Primitives';
import {ProjectChartPanel} from './ProjectChartPanel';
export default function ProjectCostSCurve({projectIds}:{projectIds:readonly string[]}){
 const tenant=useP6Tenant(),ids=useMemo(()=>[...new Set(projectIds)].sort(),[projectIds]);
 const query=useQuery({queryKey:['p6-project-cost-curve',tenant.active?.id,ids],enabled:Boolean(tenant.active)&&ids.length>0&&tenant.allowedModules.includes('projects'),queryFn:async({signal})=>{const {data,error}=await createClient().from('project_financial_periods').select('project_id,period_start,period_end,planned_value,actual_cost,forecast_cost_amount').eq('organization_id',tenant.active!.id).in('project_id',ids).is('archived_at',null).order('period_start').limit(501).abortSignal(signal);if(error)throw new Error('Données financières indisponibles.');if((data??[]).length>500)throw new Error('Périmètre trop large : sélectionnez moins de projets pour cette courbe.');return periodCostCurve((data??[]) as ProjectPeriod[]);}});
 const data=(query.data??[]).map(r=>({...r,planned:r.planned??'Non disponible',actual:r.actual??'Non disponible',forecast:r.forecast??'Non disponible'}));
 return <ProjectChartPanel title="Courbe en S — coûts planifiés, réels et prévisionnels" description="Somme des montants de période du périmètre Projet, en EUR. Prévisions renseignées, sans extrapolation automatique." exportConfig={{type:'line',data,nameKey:'month',series:[{key:'planned',label:'Planifié (€)',color:'#6366f1'},{key:'actual',label:'Réel (€)',color:'#10b981'},{key:'forecast',label:'Prévisionnel (€)',color:'#f59e0b'}],unit:' €'}}>
 {query.isPending&&ids.length?<p role="status">Chargement des périodes financières…</p>:query.error?<P6EmptyState title="Courbe indisponible" description={query.error.message}/>:query.data?.length?<ResponsiveContainer width="100%" height="100%" minWidth={1}><LineChart data={query.data} margin={{...p6ChartMargins,bottom:24}}><CartesianGrid {...p6ChartGrid}/><XAxis {...p6ChartAxis} dataKey="month" height={50} label={{value:'Mois de la période',position:'insideBottom',offset:0,fill:'var(--p6-table-text)',fontSize:11}}/><YAxis {...p6ChartAxis} width={80} domain={[0,'auto']} tickFormatter={p6MoneyAxis}/><Tooltip {...p6ChartTooltip}/><Legend verticalAlign="top" height={28}/><Line type="linear" dataKey="planned" name="Planifié (€)" stroke="#6366f1" strokeWidth={2} connectNulls={false} isAnimationActive={false}/><Line type="linear" dataKey="actual" name="Réel (€)" stroke="#10b981" strokeWidth={2} connectNulls={false} isAnimationActive={false}/><Line type="linear" dataKey="forecast" name="Prévisionnel (€)" stroke="#f59e0b" strokeDasharray="5 3" strokeWidth={2} connectNulls={false} isAnimationActive={false}/></LineChart></ResponsiveContainer>:<P6EmptyState title="Aucune période financière" description="Renseignez les coûts de période et leurs prévisions. Aucune courbe théorique ni vente n’est inventée."/>}
 </ProjectChartPanel>;
}
