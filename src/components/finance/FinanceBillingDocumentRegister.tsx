'use client';

import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6ExportPolicyProvider, useP6ExportPolicy} from '@/components/p6/P6ExportPolicy';
import {P6SemanticBadge} from '@/components/p6/P6BusinessBadge';
import {P6Button, P6Drawer, P6EmptyState, P6PropertyGrid} from '@/components/p6/P6Primitives';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useAuth} from '@/lib/AuthContext';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {FinanceBillingBlAvailabilityLookup} from './FinanceBillingBlReceipt';
import {FinanceIssuedBillingPdf} from './FinanceBillingIssueAction';
import {FinanceBillingInvoicePanel} from './FinanceBillingInvoicePanel';
import {FinanceBillingLifecyclePanel,FinanceBillingVisaQueue} from './FinanceBillingLifecyclePanel';
import {createClient} from '@/lib/supabase/client';
import type {BillingDraftKind} from '@/lib/finance/billingDraftRead';
import {
  billingRegisterError, billingRegisterProjectIds, billingRegisterQueryKey, matchesBillingRegisterScope,
  readBillingRegisterPage, readBillingSupervisionPage, type BillingRegisterRow,
} from '@/lib/finance/billingDocumentRegister';

type Project = {id:string;organization_id:string;code?:string|null;name?:string|null;title?:string|null;client_id?:string|null;client_name?:string|null};
type Props = {organizationId:string;kind:BillingDraftKind;projects:readonly Project[];projectId?:string;month?:string;year?:string};
type RegisterView = 'authored' | 'supervision';
const pageSize = 25;
const missing = '—';

async function readRegister(organizationId:string, kind:BillingDraftKind, after:string|null, signal:AbortSignal,
  view:RegisterView, limit=pageSize) {
  const rpc=view==='supervision'?'p6one_billing_document_supervision_register':'p6one_billing_document_register';
  const {data,error}=await createClient().rpc(rpc as never, {
    p_tenant:organizationId,p_kind:kind,p_after:after,p_limit:limit,
  } as never).abortSignal(signal);
  if (error) throw new Error(error.code);
  return view==='supervision'?readBillingSupervisionPage(data,kind,limit,after):readBillingRegisterPage(data,kind,limit,after);
}

async function checkOrdinaryRestitution(organizationId:string,kind:BillingDraftKind,after:string|null,expected:{id:string;version:number}[],view:RegisterView,signal?:AbortSignal) {
  const request=createClient().rpc('p6one_billing_document_ordinary_restitution' as never,{
    p_tenant:organizationId,p_kind:kind,p_after:after,p_expected:expected, ...(view==="supervision"?{p_view:view}:{}),
  } as never);
  const {data,error}=await (signal?request.abortSignal(signal):request);
  if (error?.code==='PGRST202'&&view==='authored') return 'legacy' as const;
  if (error) return 'denied' as const;
  return data===true?'allowed' as const:'denied' as const;
}

function formatCents(cents:string|undefined, currency:string, locale:'en'|'fr') {
  if (cents===undefined) return missing;
  const amount=BigInt(cents);
  const centsPerUnit=BigInt(100);
  const fraction=(amount%centsPerUnit).toString().padStart(2,'0');
  return new Intl.NumberFormat(locale==='en'?'en-GB':'fr-FR',{
    style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:2,
  }).formatToParts(amount/centsPerUnit).map(part=>part.type==='fraction'?fraction:part.value).join('');
}

export function FinanceBillingDocumentRegister(props:Props) {
  const {rawUser}=useAuth();
  const tenant=useP6Tenant();
  if (!rawUser?.id||tenant.loading||tenant.switching||tenant.error
    ||tenant.active?.id!==props.organizationId||!tenant.allowedModules.includes('finance')) return null;
  return <BillingRegisterView key={rawUser.id+':'+props.organizationId+':'+props.kind} {...props} actorId={rawUser.id}/>;
}

function BillingRegisterView(props:Props&{actorId:string}) {
  const english=useP6SelectorLanguage()==='EN';
  const [view,setView]=useState<RegisterView>('authored');
  const supervision=useQuery({
    queryKey:['finance-billing-supervision-availability',props.actorId,props.organizationId,props.kind],
    queryFn:async({signal})=>{
      // Only the capability is cached. The endpoint authorizes the caller before
      // returning even this bounded page, including when there are no results.
      await readRegister(props.organizationId,props.kind,null,signal,'supervision',1);
      return true;
    },
    gcTime:0,staleTime:0,retry:false,
  });
  const switchVisible=view==='supervision'||supervision.isSuccess&&!supervision.isFetching;
  return <>
    {switchVisible&&<div role="group" aria-label={english?'Document scope':'Périmètre des documents'} className="flex flex-wrap gap-2">
      <P6Button variant={view==='authored'?'primary':'secondary'} aria-pressed={view==='authored'} onClick={()=>setView('authored')}>
        {english?'My documents':'Mes documents'}
      </P6Button>
      <P6Button variant={view==='supervision'?'primary':'secondary'} aria-pressed={view==='supervision'} onClick={()=>setView('supervision')}>
        {english?'Issued documents · Steering':'Documents émis · COPIL'}
      </P6Button>
    </div>}
    {props.kind==='bl'&&<FinanceBillingBlAvailabilityLookup organizationId={props.organizationId} language={english?'EN':'FR'} canRecord/>}
    <FinanceBillingVisaQueue organizationId={props.organizationId} actorId={props.actorId} kind={props.kind} language={english?'EN':'FR'}/>
    <BillingDocumentRegister key={view} {...props} view={view}/>
  </>;
}

function BillingDocumentRegister({organizationId,kind,projects,projectId,month,year,actorId,view}:Props&{actorId:string;view:RegisterView}) {
  const locale=useP6SelectorLanguage()==='EN'?'en':'fr';
  const text=(fr:string,en:string)=>locale==='en'?en:fr;
  const policy=useP6ExportPolicy();
  const supervision=view==='supervision';
  const [history,setHistory]=useState<(string|null)[]>([null]);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const after=history.at(-1)??null;
  const query=useQuery({
    queryKey:[...billingRegisterQueryKey(actorId,organizationId,kind),view,after],
    queryFn:({signal})=>readRegister(organizationId,kind,after,signal,view),
    gcTime:0,staleTime:0,retry:false,
  });
  const rows=(query.data?.rows??[]).filter(row=>matchesBillingRegisterScope(row,{projectId,month,year}));
  const expected=rows.map(({id,version})=>({id,version}));
  const ordinary=useQuery({
    queryKey:['finance-billing-ordinary-restitution',actorId,organizationId,kind,view,after,expected],
    queryFn:({signal})=>checkOrdinaryRestitution(organizationId,kind,after,expected,view,signal),
    enabled:expected.length>0,gcTime:0,staleTime:0,retry:false,
  });
  const authorizeOrdinary=async()=>{
    if(await checkOrdinaryRestitution(organizationId,kind,after,expected,view)!=='allowed') {
      throw Error(text('La restitution est indisponible ou les droits ont changé.','Restitution is unavailable or your permissions have changed.'));
    }
  };
  const currentRestitution=!query.isFetching&&!query.isError&&!ordinary.isFetching&&!ordinary.isError&&rows.length>0;
  const legacy=!supervision&&currentRestitution&&ordinary.data==='legacy';
  const allowed=currentRestitution&&ordinary.data==='allowed';
  const tablePolicy=legacy?policy:{allowed,authorize:authorizeOrdinary,copy:{allowed,authorize:authorizeOrdinary}};
  const title=supervision
    ?kind==='bl'?text('BL émis · COPIL','Issued delivery notes · Steering'):text('BdF émis · COPIL','Issued billing requests · Steering')
    :kind==='bl'?text('Registre des bons de livraison','Delivery note register'):text('Registre des bons de facturation','Billing request register');
  const error=query.error?billingRegisterError(query.error.message):null;
  if (error==='unavailable'||error==='restricted') {
    const message=supervision
      ?error==='unavailable'
        ?text('Le registre COPIL est indisponible sur ce serveur.','The steering register is unavailable on this server.')
        :text('Le registre COPIL exige une session AAL2 et des droits Finance sur les documents émis.','The steering register requires an AAL2 session and Finance access to the issued documents.')
      :error==='unavailable'
        ?text('La lecture du registre BL/BdF est indisponible sur ce serveur.','The BL/BdF register is unavailable on this server.')
        :text('La lecture du registre exige un accès Finance habilité et une session AAL2.','Reading this register requires authorised Finance access and an AAL2 session.');
    return <P6EmptyState title={title} description={message}/>;
  }

  const selected=rows.find(row=>row.id===selectedId);
  const tenantProjects=projects.filter(project=>project.organization_id===organizationId);
  const projectMap=new Map(tenantProjects.map(project=>[project.id,project]));
  const clientNames=new Map(tenantProjects.flatMap(project=>project.client_id&&project.client_name
    ?[[project.client_id,project.client_name] as const]:[]));
  const projectField=(row:BillingRegisterRow,field:'code'|'name')=>billingRegisterProjectIds(row)
    .map(id=>{
      const project=projectMap.get(id);
      return (field==='code'?project?.code:project?.name||project?.title)||missing;
    }).join(' · ')||missing;
  const noReference=text('Sans numéro','Unnumbered');
  const statuses={
    cancelled:text('Annulé','Cancelled'),archived:text('Archivé','Archived'),
    draft:text('Brouillon','Draft'),issued:text('Émis','Issued'),unavailable:text('État d’émission indisponible','Issuance state unavailable'),
  };
  const badge=(row:BillingRegisterRow)=><P6SemanticBadge label={statuses[row.lifecycleStatus??row.status]}
    tone={row.status==='issued'&&!row.lifecycleStatus?'info':'neutral'} semanticValue={row.lifecycleStatus??row.status}/>;
  const date=(value:string|undefined)=>formatP6Date(value,{locale,fallback:missing});
  const amount=(row:BillingRegisterRow)=>formatCents(row.totalCents,row.currency,locale);
  const client=(row:BillingRegisterRow)=>clientNames.get(row.clientId)??missing;
  const linkedDelivery=(row:BillingRegisterRow)=>row.relatedDeliveryReferences?.join(' · ')||missing;
  const linkedOrders=(row:BillingRegisterRow)=>row.relatedOrderReferences?.join(' · ')||missing;
  const back=()=>{setHistory(current=>current.length>1?current.slice(0,-1):current);setSelectedId(null);};
  const goToStart=()=>{setHistory([null]);setSelectedId(null);};
  const forward=(cursor:string)=>{setHistory(current=>current.includes(cursor)?current:[...current,cursor]);setSelectedId(null);};
  const notProjected=(key:string,label:string)=>({key,label,value:()=>missing,sortable:false});

  return <>
    <P6ExportPolicyProvider value={tablePolicy??{allowed:false,authorize:authorizeOrdinary}}>
    <P6DataTable label={title} rows={rows} pageSize={pageSize} initialDensity="compact"
      contextKey={'finance-document-register-'+kind+'-'+view} loading={query.isPending}
      error={error==='bounded'?text('La lecture de cette page dépasse la limite de vérification des droits.','Reading this page exceeds the access-check limit.')
        :error==='cursor'?text('Le point de reprise a changé. Revenez en première page.','The continuation point changed. Return to the first page.')
        :error?text('Les documents n’ont pas pu être lus.','The documents could not be loaded.'):undefined}
      onRetry={() => error==='cursor'?goToStart():void query.refetch()}
      emptyTitle={text('Aucun document visible sur cette page','No visible documents on this page')}
      emptyDescription={text('Vérifiez les filtres de projet et de période de prestation, ou changez de page.','Check the project and service-period filters, or change page.')}
      legend={supervision
        ?text('Synthèses des documents émis autorisés. Le filtre Projet porte sur le projet d’en-tête. Les restitutions autorisées portent sur la page chargée.',
          'Summaries of authorised issued documents. The project filter applies to the header project. Authorised exports cover the loaded page.')
        :text('Recherche, filtres, copie et export portent sur la page chargée. Les champs non publiés par la source sont indiqués par un tiret.',
          'Search, filters, copy and export apply to the loaded page. A dash indicates a field the source does not publish.')}
      canCopy={tablePolicy?.copy?.allowed===true} canExport={tablePolicy?.allowed===true}
      exportConfig={legacy?undefined:{fileName:'p6one-'+kind,columns:[
        {key:'reference',label:kind==='bl'?text('N° BL','Delivery note number'):text('N° BdF','Billing request number'),value:row=>row.reference??noReference},
        {key:'status',label:text('Statut','Status'),value:row=>statuses[row.lifecycleStatus??row.status]},
        {key:'amount',label:text('Montant HT','Amount excluding tax'),value:amount},
        {key:'currency',label:text('Devise','Currency'),value:row=>row.currency},
        {key:'issued',label:text('Date d’émission','Issue date'),value:row=>date(row.issuedAt)},
      ]}}
      columns={[
        {key:'reference',label:kind==='bl'?text('N° BL','Delivery note number'):text('N° BdF','Billing request number'),
          value:row=>row.reference??noReference},
        {key:'status',label:text('Statut','Status'),value:row=>statuses[row.lifecycleStatus??row.status],render:badge},
        ...(!supervision&&kind==='bdf'?[{key:'delivery',label:text('N° BL associé','Related delivery note'),value:linkedDelivery}]:[]),
        {key:'project',label:text('N° projet','Project number'),value:row=>projectField(row,'code')},
        {key:'projectTitle',label:text('Titre du projet','Project title'),value:row=>projectField(row,'name')},
        {key:'client',label:text('Client','Customer'),value:client},
        ...(!supervision?[{key:'order',label:text('N° commande','Order number'),value:linkedOrders}]:[]),
        {key:'total',label:kind==='bl'?text('Montant total HT','Total excluding tax'):text('Montant HT','Amount excluding tax'),
          value:amount,sortable:false},
        kind==='bl'||supervision
          ?{key:'issued',label:text('Date d’émission','Issue date'),value:row=>row.issuedAt,displayValue:row=>date(row.issuedAt),render:row=>date(row.issuedAt)}
          :{key:'created',label:text('Date de création','Creation date'),value:row=>row.createdAt,displayValue:row=>date(row.createdAt),render:row=>date(row.createdAt)},
        ...(!supervision&&kind==='bdf'?[notProjected('validated',text('Date de validation','Validation date'))]:[]),
        ...(!supervision?[
          notProjected('sent',text('Date d’envoi','Sent date')),
          kind==='bl'?notProjected('returned',text('Date de retour client','Customer reply date'))
            :notProjected('invoice',text('N° facture associée','Related invoice number')),
          {key:'comment',label:text('Commentaire','Comment'),value:(row:BillingRegisterRow)=>row.observations?.trim()||missing},
          notProjected('owner',text('Responsable','Owner')),
          notProjected('next',text('Prochaine action','Next action')),
        ]:[]),
        ...(!supervision&&kind==='bl'?[notProjected('reminder',text('Échéance de relance','Follow-up date'))]:[]),
      ]}
      actions={row=><P6Button onClick={()=>setSelectedId(row.id)}>{text('Voir','View')}</P6Button>}/>
    </P6ExportPolicyProvider>
    {(history.length>1||query.data?.nextCursor)&&<nav aria-label={text('Pages du registre','Register pages')} className="flex items-center justify-end gap-3">
      <P6Button disabled={history.length===1||query.isFetching} onClick={back}>{text('Précédente','Previous')}</P6Button>
      <span className="text-sm" role="status">{text('Page','Page')} {history.length}</span>
      <P6Button disabled={!query.data?.nextCursor||query.isFetching} onClick={()=>{if(query.data?.nextCursor) forward(query.data.nextCursor);}}>
        {text('Suivante','Next')}
      </P6Button>
    </nav>}
    {selected&&<P6Drawer title={selected.reference??noReference} subtitle={title} status={badge(selected)} onClose={()=>setSelectedId(null)} size="large">
      <div className="space-y-4 p-5">
        <P6PropertyGrid columns={2} items={[
          {label:text('Identifiant du document','Document ID'),value:selected.id},
          {label:text('Client','Customer'),value:client(selected)},
          {label:text('Projet','Project'),value:projectField(selected,'code')},
          ...(!supervision?[{label:text('N° commande','Order number'),value:linkedOrders(selected)}]:[]),
          ...(!supervision&&kind==='bdf'?[{label:text('N° BL associé','Related delivery note'),value:linkedDelivery(selected)}]:[]),
          supervision?{label:text('Date d’émission','Issue date'),value:date(selected.issuedAt)}
            :{label:text('Date de création','Creation date'),value:date(selected.createdAt)},
          {label:text('Début de prestation','Service start'),value:date(selected.periodStart)},
          {label:text('Fin de prestation','Service end'),value:date(selected.periodEnd)},
          {label:text('Montant total HT','Total excluding tax'),value:amount(selected)},
          ...(!supervision?[{label:text('Commentaire','Comment'),value:selected.observations||missing}]:[]),
        ]}/>
        {!supervision && selected.status==='issued' && selected.reference && <FinanceIssuedBillingPdf
          organizationId={organizationId} receipt={selected} reference={selected.reference}
          language={locale==='en'?'EN':'FR'} kind={kind} />}
        {!supervision && kind==='bdf' && selected.status==='issued' && selected.reference && <FinanceBillingInvoicePanel
          key={selected.reference} organizationId={organizationId} reference={selected.reference} actorId={actorId}
          language={locale==='en'?'EN':'FR'}/>}
        {selected.status==='issued' && selected.reference && <FinanceBillingLifecyclePanel
          key={selected.id} organizationId={organizationId} actorId={actorId} id={selected.id}
          reference={selected.reference} version={selected.version} kind={kind} language={locale==='en'?'EN':'FR'}/>}
        {selected.lines.length>0&&<details>
          <summary className="cursor-pointer text-sm font-semibold">{text('Ventilation par ligne','Breakdown by line')}</summary>
          <ul className="mt-2 space-y-2 text-sm">
            {selected.lines.map(line=><li key={line.lineNumber} className="flex flex-wrap gap-2">
              <strong>{text('Ligne','Line')} {line.lineNumber}</strong>
              <span>{projectMap.get(line.projectId??selected.projectId??'')?.code||missing}</span>
              {line.orderId&&<span>{text('Identifiant de commande','Order ID')} {line.orderId}</span>}
              {line.lotLabel&&<span>{text('Lot','Lot')} {line.lotLabel}</span>}
              <span>{formatCents(line.totalCents,selected.currency,locale)}</span>
            </li>)}
          </ul>
        </details>}
      </div>
    </P6Drawer>}
  </>;
}
