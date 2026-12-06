'use client';
import {useQuery} from '@tanstack/react-query';
import {P6CoverageNotice} from '@/components/p6/P6Primitives';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useAuth} from '@/lib/AuthContext';
import {formatBillingDraftCents} from '@/lib/finance/billingDraftPdf';
import {createClient} from '@/lib/supabase/client';

const labels={
 FR:{title:'Ventilation des coûts du projet',missing:'Non disponible',time:'Temps RH approuvés au taux historique',
  receipt:'Réceptions achats attestées HT',expense:'Notes de frais approuvées Finance HT',booked:'Total réalisé enregistré',
  purchaseControl:'Achats enregistrés',expenseControl:'Frais enregistrés',variance:'Écart à rapprocher',
  gap:'Le rapprochement n’est pas calculable sans montants d’origine et postes enregistrés concordants dans la même devise.',
  method:'Les réceptions comprennent le service fait. Les écritures FNP et CCA ne sont pas ajoutées à cette ventilation.',
  pending:'Lecture des sources de coûts…'},
 EN:{title:'Project cost breakdown',missing:'Unavailable',time:'Approved HR time at its historical rate',
  receipt:'Attested purchase receipts excluding tax',expense:'Finance-approved expenses excluding tax',booked:'Recorded actual total',
  purchaseControl:'Recorded purchases',expenseControl:'Recorded expenses',variance:'Difference to reconcile',
  gap:'Reconciliation requires documented source amounts and matching recorded items in the same currency.',
  method:'Receipts include services delivered. Accrual and prepayment entries are not added to this breakdown.',
  pending:'Reading cost sources…'},
} as const;

type Language=keyof typeof labels;
type Breakdown={organizationId:string;projectId:string;month:string;currency:string|null;
 recorded:{totalMinor:number|null;purchaseMinor:number|null;expenseMinor:number|null}|null;
 timeMinor:number|null;receiptMinor:number|null;expenseMinor:number|null;varianceMinor:number|null;};
function exactAmount(value:unknown){
 return value===null||typeof value==='number'&&Number.isSafeInteger(value);
}

export function FinanceProjectCostSources({projectId,reference,language}:{projectId:string;reference:string;language:Language}){
 const tenant=useP6Tenant().active?.id,{rawUser}=useAuth();
 const actor=rawUser?.id,month=reference+'-01',copy=labels[language];
 const costs=useQuery({enabled:Boolean(tenant&&actor),queryKey:['finance-project-cost-sources',actor,tenant,projectId,month],
  retry:false,gcTime:0,refetchOnWindowFocus:false,queryFn:async({signal})=>{
   const {data,error}=await createClient().rpc('p6one_finance_project_cost_sources' as never,{
    p_tenant:tenant,p_project:projectId,p_month:month,
   } as never).abortSignal(signal);
   if(error)throw Error(error.code);
   const v=data as Breakdown|null;
   if(!v||v.organizationId!==tenant||v.projectId!==projectId||v.month!==month
     ||v.currency!==null&&(typeof v.currency!=='string'||!/^[A-Z]{3}$/.test(v.currency))
     ||![v.timeMinor,v.receiptMinor,v.expenseMinor,v.varianceMinor].every(exactAmount)
     ||v.recorded!==null&&(!v.recorded||![v.recorded.totalMinor,v.recorded.purchaseMinor,v.recorded.expenseMinor].every(exactAmount)))
    throw Error('FINANCE_COST_SOURCE_INVALID');
   return v;
  }});
 if(costs.isPending)return <p role="status" className="text-sm">{copy.pending}</p>;
 if(costs.isError)return <P6CoverageNotice title={copy.title} tone="info">{copy.gap}</P6CoverageNotice>;
 const v=costs.data;
 const money=(minor?:number|null)=>minor!=null&&v.currency?formatBillingDraftCents(minor,v.currency,language):copy.missing;
 const rows=[
  [copy.booked,v.recorded?.totalMinor],[copy.time,v.timeMinor],[copy.receipt,v.receiptMinor],[copy.expense,v.expenseMinor],
  [copy.purchaseControl,v.recorded?.purchaseMinor],[copy.expenseControl,v.recorded?.expenseMinor],
  [copy.variance,v.varianceMinor],
 ] as const;
 return <section aria-label={copy.title} className="my-3 space-y-2 rounded-lg border p-3 text-sm dark:border-slate-700">
  <h3 className="font-semibold">{copy.title}</h3>
  <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{rows.map(([label,minor])=>
   <div key={label}><dt>{label}</dt><dd className="font-semibold tabular-nums">{money(minor)}</dd></div>)}</dl>
  <p>{copy.method}</p>
  {v.varianceMinor===null&&<p>{copy.gap}</p>}
 </section>;
}
