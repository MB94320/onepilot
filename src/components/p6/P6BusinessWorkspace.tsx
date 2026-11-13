'use client';
import {useRef,useState,type ComponentProps} from 'react';
import Link from 'next/link';
import {usePathname,useSearchParams} from 'next/navigation';
import {ClipboardCheck,FolderPlus,Plus,Settings2} from 'lucide-react';
import {useQuery} from '@tanstack/react-query';
import {GateTemplates,gateDecisionLabel,type GateCriterion,type GateAnswer,type GatePolicy} from '@/lib/business/gates';
import {P6DataTable} from './P6DataTable';
import {P6Kanban} from './P6Kanban';
import {opportunityColumns} from '@/lib/business/opportunityBoard';
import {commercialStageLabel} from '@/lib/business/commerceMetrics';
import {opportunityEditableStage,opportunityStageOptions,opportunityStatusOptions,opportunityWorkflowPatch,type OpportunityHistoryEvent} from '@/lib/business/opportunityEdit';
import {P6OpportunityHistory} from './P6OpportunityHistory';
import {P6OpportunityOutcomeForm} from './P6OpportunityOutcomeForm';
import {P6OpportunityPostMortem} from './P6OpportunityPostMortem';
import type {OpportunityPostMortem,PostMortemAction} from '@/lib/business/opportunityPostMortem';
import {P6AvvDossier} from './P6AvvDossier';
import {CommerceOpportunityDrawer} from '@/components/commerce/CommerceOpportunityDrawer';
import {commerceRecordId} from '@/lib/business/commerceContinuity';
import {P6Accordion,P6ActionMenu,P6Button,P6Drawer,P6EmptyState,P6PageHeader,P6PageShell,P6EntityCard,P6PropertyGrid} from './P6Primitives';
import {P6BusinessForm} from './P6BusinessForm';
import {P6DateInput} from './P6DateInput';
import {P6CurrencySelect} from './P6CurrencySelect';
import {P6GateReview} from './P6GateReview';
import {P6GateDecision} from './P6GateDecision';
import {P6OpportunityStageBadge,P6SemanticBadge,P6RecordStatusBadge} from './P6BusinessBadge';
import {P6CommercialDocuments,type CommercialDocumentRow} from './P6CommercialDocuments';
import {P6BusinessConfiguration,type BusinessConfiguration,type BusinessTemplate} from './P6BusinessConfiguration';
import {P6DeliveryControls,type DeliveryControl} from './P6DeliveryControls';
import {P6WorkflowSelector} from './P6LocalSectionSelect';
import {P6ProcessFlow} from './P6ProcessFlow';
import {ProcessCatalog} from '@/lib/business/processes';
import {useP6Tenant} from './P6TenantContext';
import {projectOpportunityId} from '@/lib/projects/projectSemantics';
import type {OrderVariance} from '@/lib/business/orders';
import {P6ImportPreview} from './P6ImportPreview';
import {P6ImportHistory,type ImportBatch} from './P6ImportHistory';
import {formatP6Currency,formatP6Date,formatP6DateTime,formatP6Percent} from '@/lib/p6-ui/formatters';
import {semanticEntry} from '@/lib/business/taxonomies';
import {useWorkspaceQuery} from './useWorkspaceQuery';
import {opportunityAmountErrors,parseOpportunityAmount} from '@/lib/business/opportunityAmount';
type Row={id:string;title:string;third_party_id?:string;number?:string;reference?:string;status:string;stage?:string;outcome?:string|null;outcomeRecordedAt?:string|null;amount?:number;probability?:number;description?:string;estimated_cost?:number;close_date?:string;currency?:string;canWrite:boolean;canConvert?:boolean;canRecordOutcome?:boolean;postMortem?:OpportunityPostMortem|null;postMortemActions?:PostMortemAction[]|null;canPostMortem?:boolean;canWritePostMortemActions?:boolean};
type Template=BusinessTemplate;
type EconomicSnapshot={costing_version:number;quote_id:string;quote_version_id:string;totals:{currency:string;costMinor:number;saleMinor:number;grossMarginPercent:number|null};order_version?:number;order_variance?:OrderVariance;captured_at:string};
type ProjectGateSnapshot={project_id:string;project_gate_kind:string;fingerprint:string};
type Review={id:string;kind:string;target_id:string;target_type:string;criteria:GateCriterion[];answers:GateAnswer[];score:number|null;recommendation:string;decision:string|null;go_threshold:number;conditional_threshold:number;allow_waiver:boolean;canWrite:boolean;canApprove:boolean;snapshotFresh:boolean;economic_snapshot:EconomicSnapshot|ProjectGateSnapshot|null};
type CostingSummary={id:string;quote_id:string;opportunity_id:string|null;version:number;status:string;canReview:boolean};
type GateTarget={id:string;type:string;title:string;kinds:string[]};
type Model={avvV1?:boolean;ptfV1?:boolean;opportunityUpdateV2?:boolean;opportunityHistory?:OpportunityHistoryEvent[];postMortemOwners?:{id:string;label:string}[];rows:Row[];documents:CommercialDocumentRow[];documentsTotal:number;costings:CostingSummary[];deliveries:DeliveryControl[];producers:{id:string;label:string}[];reviews:Review[];templates:Template[];gateTargets:GateTarget[];thirdParties:{id:string;label:string}[];configuration:BusinessConfiguration|null;imports:ImportBatch[];total:number;offset:number;canWrite:boolean;canApprove:boolean};
type Fields={stage:string;status:string;title:string;clientId:string;description:string;probability:string;amount:string;estimatedCost:string;closeDate:string;currency:string;origin:string;startDate:string;endDate:string};
const empty:Fields={stage:'qualification',status:'ACTIVE',title:'',clientId:'',description:'',probability:'0',amount:'',estimatedCost:'',closeDate:'',currency:'EUR',origin:'INTERNAL',startDate:'',endDate:''};
const input=goldenInputClassName+' mt-1';
export function P6BusinessWorkspace(props:ComponentProps<typeof BusinessWorkspaceContent>) {
 const pathname=usePathname(),params=useSearchParams();
 return <BusinessWorkspaceContent key={JSON.stringify([pathname,props.orgId,props.module,props.document?.type,props.document?.id,params.get('type'),params.get('documentId'),params.get('reviewId'),params.get('avvOpportunityId'),params.get('opportunityId')])} {...props}/>;
}
function BusinessWorkspaceContent({orgId,module,document}:{orgId:string;module:'commerce'|'projects';document?:{id?:string;type:'quote'|'order'}}) {
 const tenantContext=useP6Tenant(),searchParams=useSearchParams();
 const [workspace,updateWorkspace]=useWorkspaceQuery({section:document?'documents':'entities',avvOpportunityId:'',opportunityId:''});
 type WorkspaceView='entities'|'documents'|'reviews'|'deliveries'|'imports';
 const section=workspace.section;
 const view:WorkspaceView=section==='reviews'?'reviews':section==='documents'&&module==='commerce'?'documents':section==='imports'&&module==='commerce'?'imports':section==='deliveries'&&module==='projects'?'deliveries':'entities';
 const setView=(value:WorkspaceView)=>updateWorkspace({section:value});
 const [offset,setOffset]=useState(0);const [edit,setEdit]=useState<Row|null|undefined>(undefined);const [selectedOverride,setSelectedOverride]=useState<Review|null>(null);const [requestedReviewDismissed,setRequestedReviewDismissed]=useState(false);
 const [fields,setFields]=useState<Fields>(empty);const [initial,setInitial]=useState<Fields>(empty);const [reason,setReason]=useState('');const [actionError,setActionError]=useState('');const [busy,setBusy]=useState(false);const [conversion,setConversion]=useState<Row|null>(null);
 const [converted,setConverted]=useState<{id:string;number:string;alreadyCreated:boolean}|null>(null);
 const [reviewTarget,setReviewTarget]=useState('');const [reviewKind,setReviewKind]=useState('');const [reviewCosting,setReviewCosting]=useState('');const [reviewOrder,setReviewOrder]=useState('');
 const [configure,setConfigure]=useState(false);
 const [entityDetail,setEntityDetail]=useState<Row|null>(null);
 const [outcomeRow,setOutcomeRow]=useState<Row|null>(null);
 const [postMortemRow,setPostMortemRow]=useState<Row|null>(null);
 const [postMortemDismissed,setPostMortemDismissed]=useState(false);
 // Keep an intent ID across retries after a lost response; the server rejects conflicting payloads.
 const intents=useRef(new Map<string,string>());
 const url=`/api/organizations/${encodeURIComponent(orgId)}/business`;
 const query=useQuery<Model>({queryKey:['p6-business',orgId,module,offset],queryFn:async({signal})=>{const r=await fetch(`${url}?module=${module}&offset=${offset}`,{signal,cache:'no-store'});const j=await r.json();if(!r.ok)throw new Error(j.message);return j;}});
 async function command(operation:string,targetId:string|null,payload:Record<string,unknown>,why=reason){
  const key=JSON.stringify([operation,targetId,payload,why]);let requestId=intents.current.get(key);if(!requestId){requestId=crypto.randomUUID();intents.current.set(key,requestId);}
  const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation,targetId,payload,reason:why,requestId})});const j=await r.json();if(!r.ok)throw new Error(j.message);
  const refreshed=await query.refetch();
  // Continue the same review with server-saved answers, never optimistic approval data.
  if(operation==='SAVE_GATE')setSelected(current=>current?.id===targetId?refreshed.data?.reviews.find(review=>review.id===targetId)??null:current);
  return j.result;
 }
 const requestedType=document?.type??searchParams.get('type');const documentType=requestedType==='quote'||requestedType==='order'||requestedType==='contract'?requestedType:undefined;
const m=query.data;const label=module==='commerce'&&view==='documents'?(documentType==='quote'?'Offres & devis':documentType==='order'?'Commandes & contrats':'Documents commerciaux'):module==='commerce'?(view==='imports'?'Commerce · Imports':view==='reviews'?'Commerce · Revues & checklists':'Opportunités & AVV'):'Projets · Création & revues';
 const requestedAvvOpportunityId=module==='commerce'&&view==='entities'?projectOpportunityId({opportunity_id:workspace.avvOpportunityId}):null;
 const activeAvvOpportunityId=m?.avvV1?requestedAvvOpportunityId:null;
 const requestedOpportunityId=module==='commerce'&&view==='entities'&&!requestedAvvOpportunityId?commerceRecordId(workspace.opportunityId):null;
 function closeAvvDossier(){
  if(requestedAvvOpportunityId)updateWorkspace({avvOpportunityId:''});
 }
 const postMortem=postMortemRow??(!postMortemDismissed?m?.rows.find(row=>row.id===searchParams.get('postMortemId')&&['lost','abandoned'].includes(row.outcome??''))??null:null);
 function closePostMortem(){setPostMortemRow(null);setPostMortemDismissed(true);}
 const selected=selectedOverride??(!requestedReviewDismissed?m?.reviews.find(review=>review.id===searchParams.get('reviewId'))??null:null);
 function setSelected(value:Review|null|((current:Review|null)=>Review|null)){setSelectedOverride(typeof value==='function'?value(selected):value);setRequestedReviewDismissed(true);}
 const reviewDossier=(r:Review)=>m?.gateTargets.find(t=>t.id===r.target_id&&t.type===r.target_type)?.title??'Dossier hors du lot chargé';
 const rowAmount=(row:Row)=>row.amount==null?'Non renseigné':formatP6Currency(Number(row.amount),{currency:row.currency??'EUR'});
 const entityActions=(r:Row)=><P6ActionMenu label={r.title} onView={()=>setEntityDetail(r)} onEdit={r.canWrite&&module==='commerce'?()=>open(r):undefined} extraItems={[
  ...(module==='commerce'&&r.canRecordOutcome?[{label:'Enregistrer l’issue commerciale',icon:ClipboardCheck,onSelect:()=>{setOutcomeRow(r);setReason('');setActionError('');}}]:[]),
  ...(module==='commerce'&&['lost','abandoned'].includes(r.outcome??'')&&r.postMortemActions!==undefined?[{label:'Post-mortem & clôture commerciale',icon:ClipboardCheck,onSelect:()=>setPostMortemRow(r)}]:[]),
  ...(module==='commerce'&&m?.avvV1?[{label:'Dossier AVV · exigences, risques & compétences',icon:ClipboardCheck,onSelect:()=>updateWorkspace({avvOpportunityId:r.id})}]:[]),
  ...(r.canWrite?[{label:'Préparer une revue',icon:ClipboardCheck,onSelect:()=>{if(!busy)void start(r);}}]:[]),
  ...(r.canConvert?[{label:'Créer le projet issu de l’AVV',icon:FolderPlus,onSelect:()=>{setConversion(r);setReason('');setActionError('');}}]:[]),
 ]}/>;
 const entityCard=(r:Row)=><P6EntityCard title={r.title} reference={r.number??r.reference??'Référence historique'} onView={()=>setEntityDetail(r)} actions={entityActions(r)} badges={<><P6SemanticBadge label={r.status}/>{module==='commerce'&&<P6OpportunityStageBadge stage={r.stage}/>}</>}>{module==='commerce'&&<P6PropertyGrid columns={2} items={[{label:'Organisation',value:m?.thirdParties.find(p=>p.id===r.third_party_id)?.label??'Non renseignée'},{label:'Montant',value:rowAmount(r)},{label:'Probabilité',value:r.probability==null?'Non renseignée':formatP6Percent(r.probability)},{label:'Échéance',value:formatP6Date(r.close_date)}]}/>}</P6EntityCard>;
 function open(row:Row|null){const values={...empty,stage:opportunityEditableStage(row?.stage??'qualification'),status:row?.status??'ACTIVE',title:row?.title??'',clientId:row?.third_party_id??'',description:row?.description??'',probability:String(row?.probability??0),amount:row?.amount==null?'':String(row.amount),estimatedCost:row?.estimated_cost==null?'':String(row.estimated_cost),closeDate:row?.close_date??'',currency:row?.currency??'EUR'};setEdit(row);setFields(values);setInitial(values);setReason('');intents.current.clear();}
 function start(row:Row){setView('reviews');setReviewTarget(`${module==='commerce'?'opportunity':'project'}:${row.id}`);setReviewKind(module==='commerce'?'QUALIFICATION':'LAUNCH');setReviewCosting('');setReviewOrder('');setActionError('');}
 const economicReview=['AVV','QUOTE','HANDOVER'].includes(reviewKind);
 const currentTarget=m?.gateTargets.find(t=>`${t.type}:${t.id}`===reviewTarget);
 const eligibleCostings=(m?.costings??[]).filter(v=>v.canReview&&(currentTarget?.type==='quote'?v.quote_id===currentTarget.id:v.opportunity_id===currentTarget?.id));
 const eligibleOrders=(m?.documents??[]).filter(v=>v.document_type==='order'&&v.opportunity_id===currentTarget?.id);
 const dirty=JSON.stringify(fields)!==JSON.stringify(initial)||Boolean(reason);
 const fieldErrors:Record<string,string>={};
 if(!fields.title.trim())fieldErrors.title='Renseignez le titre.';
 if(module==='commerce'){
  if(!edit&&!m?.thirdParties.some(p=>p.id===fields.clientId))fieldErrors.clientId='Sélectionnez une organisation autorisée.';
  if(!/^\d+$/.test(fields.probability)||Number(fields.probability)>100)fieldErrors.probability='La probabilité doit être comprise entre 0 et 100.';
  if(!fields.amount.trim())fieldErrors.amount=opportunityAmountErrors.OPPORTUNITY_AMOUNT_REQUIRED;
  for(const key of ['amount','estimatedCost'] as const)if(fields[key]&&(!Number.isFinite(Number(fields[key]))||Number(fields[key])<0))fieldErrors[key]='Renseignez un montant positif ou nul.';
 }
 if(fields.startDate&&fields.endDate&&fields.startDate>fields.endDate)fieldErrors.endDate='La fin doit suivre le début.';
 function field(key:keyof Fields,label:string,type='text',required=false){return <label className="block text-sm">{label}{required&&<span className="text-rose-600 dark:text-rose-400"> *</span>}{type==='date'?<P6DateInput required={required} aria-label={label} value={fields[key]} onValueChange={value=>setFields({...fields,[key]:value})}/>:<input type={type} step={type==='number'&&(key==='amount'||key==='estimatedCost')?'any':undefined} required={required} value={fields[key]} onChange={e=>setFields({...fields,[key]:e.target.value})} aria-invalid={Boolean(fieldErrors[key])} aria-describedby={fieldErrors[key]?`business-${key}-error`:undefined} className={input}/>} {fieldErrors[key]&&<span id={`business-${key}-error`} className="text-xs text-rose-700 dark:text-rose-300">{fieldErrors[key]}</span>}</label>;}
 const contextualForm = (postMortem || activeAvvOpportunityId || requestedOpportunityId || entityDetail || edit !== undefined || outcomeRow || conversion || converted || (configure && m?.configuration) || selected) && <>
 {postMortem&&<P6OpportunityPostMortem title={postMortem.title} record={postMortem.postMortem??null} actions={postMortem.postMortemActions??null} owners={m?.postMortemOwners??[]} canWrite={Boolean(postMortem.canPostMortem)} canWriteActions={Boolean(postMortem.canWritePostMortemActions)} onClose={closePostMortem} onSave={async(payload,why)=>{await command('UPDATE_OPPORTUNITY',postMortem.id,payload,why);closePostMortem();}}/>}
 {activeAvvOpportunityId&&<P6AvvDossier key={activeAvvOpportunityId} orgId={orgId} opportunityId={activeAvvOpportunityId} command={command} onClose={closeAvvDossier}/>}
 {requestedOpportunityId&&<CommerceOpportunityDrawer orgId={orgId} opportunityId={requestedOpportunityId} canOpenAvv={m?.avvV1===true&&!query.error} onClose={()=>updateWorkspace({opportunityId:''})}/>}
 {entityDetail&&<P6Drawer title={entityDetail.title} subtitle={entityDetail.number??entityDetail.reference} onClose={()=>setEntityDetail(null)} actions={entityDetail.canWrite&&module==='commerce'?<P6Button onClick={()=>{open(entityDetail);setEntityDetail(null);}}>Modifier</P6Button>:undefined}><dl className="space-y-3 text-sm">{[['Statut',entityDetail.status],...(module==='commerce'?[['Étape',commercialStageLabel(entityDetail.stage??'')],['Organisation',m?.thirdParties.find(p=>p.id===entityDetail.third_party_id)?.label??'Non renseignée'],['Montant',rowAmount(entityDetail)],['Probabilité',entityDetail.probability==null?'Non renseignée':formatP6Percent(entityDetail.probability)],['Coût estimé',entityDetail.estimated_cost==null?'Non renseigné':rowAmount({...entityDetail,amount:entityDetail.estimated_cost})],['Échéance',formatP6Date(entityDetail.close_date)]]:[]),['Description',entityDetail.description??'Non renseignée']].map(([label,value])=><div key={label}><dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt><dd className="whitespace-pre-wrap break-words">{label==='Statut'?<P6SemanticBadge label={value}/>:label==='Étape'?<P6OpportunityStageBadge stage={entityDetail.stage}/>:value}</dd></div>)}</dl>{module==='commerce'&&m?.opportunityHistory&&<P6OpportunityHistory events={m.opportunityHistory.filter(event=>event.opportunity_id===entityDetail.id)}/>}<p className="mt-4 text-xs text-slate-500 dark:text-slate-400">Les représentations Tableau, Cartes et Kanban utilisent le même lot autorisé. Les revues et les données économiques restent contrôlées côté serveur.</p></P6Drawer>}
 {edit!==undefined&&<P6Drawer title={edit?'Modifier l’opportunité':module==='commerce'?'Créer une opportunité':'Créer un projet'} onClose={()=>setEdit(undefined)}>
 <P6BusinessForm dirty={dirty} valid={Object.keys(fieldErrors).length===0&&Boolean(reason.trim())} onCancel={()=>setEdit(undefined)} onSave={async()=>{
  const payload:Record<string,unknown>={title:fields.title,description:fields.description,currency:fields.currency};
  if(module==='commerce')Object.assign(payload,{...(edit?opportunityWorkflowPatch(fields.stage,fields.status,Boolean(m?.opportunityUpdateV2)):{}),...(!edit?{clientId:fields.clientId}:{}),probability:Number(fields.probability),amount:parseOpportunityAmount(fields.amount),estimatedCost:fields.estimatedCost?Number(fields.estimatedCost):null,closeDate:fields.closeDate||null});
  else Object.assign(payload,{origin:fields.origin,startDate:fields.startDate||null,endDate:fields.endDate||null});
  await command(module==='commerce'?(edit?'UPDATE_OPPORTUNITY':'CREATE_OPPORTUNITY'):'CREATE_PROJECT',edit?.id??null,payload);setEdit(undefined);
 }}>
 {field('title','Titre','text',true)}{module==='commerce'&&<label className="block text-sm">Organisation <span className="text-rose-600 dark:text-rose-400">*</span><select className={input} required disabled={Boolean(edit)} value={fields.clientId} onChange={e=>setFields({...fields,clientId:e.target.value})} aria-invalid={Boolean(fieldErrors.clientId)} aria-describedby={fieldErrors.clientId?'business-clientId-error':undefined}><option value="">Choisir une organisation autorisée</option>{m?.thirdParties.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select>{fieldErrors.clientId&&<span id="business-clientId-error" className="text-xs text-rose-700 dark:text-rose-300">{fieldErrors.clientId}</span>}</label>}<label className="block text-sm">Description<textarea value={fields.description} onChange={e=>setFields({...fields,description:e.target.value})} className={input}/></label>
 {module==='commerce'?<div className="grid gap-4 sm:grid-cols-2">{field('probability','Probabilité %','number',true)}{field('amount',`Montant estimé (${fields.currency||'devise non renseignée'})`,'number',true)}{field('estimatedCost',`Coût estimé (${fields.currency||'devise non renseignée'})`,'number')}{field('closeDate','Échéance commerciale','date')}</div>:<><label className="block text-sm">Origine<select className={input} value={fields.origin} onChange={e=>setFields({...fields,origin:e.target.value})}>{[['INTERNAL','Interne'],['R_AND_D','Recherche & développement'],['QUALITY','Qualité'],['STRATEGIC','Stratégique'],['OTHER','Autre']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><div className="grid gap-4 sm:grid-cols-2">{field('startDate','Début','date')}{field('endDate','Fin','date')}</div></>}
 {module==='commerce'?<P6CurrencySelect disabled={Boolean(edit&&!m?.opportunityUpdateV2)} value={fields.currency} onChange={currency=>setFields({...fields,currency})}/>:field('currency','Devise','text',true)}<label className="block text-sm">Motif <span className="text-rose-600 dark:text-rose-400">*</span><input required value={reason} onChange={e=>setReason(e.target.value)} className={input}/><span className="text-xs text-slate-500">Champ obligatoire, conservé dans l’audit.</span></label>
 {module==='commerce'&&edit&&<>{m?.opportunityUpdateV2?<div className="grid gap-4 sm:grid-cols-2"><label className="text-sm">Étape<select className={input} disabled={!opportunityStageOptions.some(option=>option.value===fields.stage)} value={fields.stage} onChange={e=>setFields({...fields,stage:e.target.value})}>{!opportunityStageOptions.some(option=>option.value===fields.stage)&&<option value={fields.stage}>Valeur actuelle · à qualifier</option>}{opportunityStageOptions.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select><span className="text-xs">Changer l’étape ne valide aucun gate. Une opportunité gagnée nécessite un accord client constaté.</span></label><label className="text-sm">Statut de la fiche<select className={input} disabled={!opportunityStatusOptions.some(option=>option.value===fields.status)} value={fields.status} onChange={e=>setFields({...fields,status:e.target.value})}>{!opportunityStatusOptions.some(option=>option.value===fields.status)&&<option value={fields.status}>Valeur actuelle · verrouillée</option>}{opportunityStatusOptions.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select><span className="text-xs">Distinct de l’issue commerciale et des décisions de qualification.</span></label></div>:<p className="text-xs">La modification de l’étape, du statut et de la devise nécessite le contrat backend d’édition V2. Aucun changement de ces valeurs ne sera simulé.</p>}</>}
 </P6BusinessForm></P6Drawer>}
 {outcomeRow&&<P6Drawer title="Enregistrer l’issue commerciale" subtitle={outcomeRow.title} onClose={()=>setOutcomeRow(null)}><P6OpportunityOutcomeForm onCancel={()=>setOutcomeRow(null)} onSave={async(payload,why)=>{await command('UPDATE_OPPORTUNITY',outcomeRow.id,payload,why);setOutcomeRow(null);}}/></P6Drawer>}

 {conversion&&<P6Drawer title="Créer le projet issu de l’avant-vente" onClose={()=>setConversion(null)}>
  <p className="mb-4 text-sm">Le projet reprend le dossier de {conversion.title}, le prix de la commande revue GO et le coût du chiffrage approuvé. Le devis accepté et les revues AVV et de transfert valides sont requis. Une conversion déjà effectuée retourne le projet existant.</p>
  <P6BusinessForm dirty={Boolean(reason)} valid={Boolean(reason.trim())} onCancel={()=>setConversion(null)} onSave={async()=>{
   const result=await command('CONVERT_OPPORTUNITY',conversion.id,{});
   if(typeof result?.id!=='string'||typeof result.number!=='string')throw new Error('Réponse de transfert incomplète. Vérifiez le portefeuille avant de recommencer.');
   setConversion(null);
   setConverted({id:result.id,number:result.number,alreadyCreated:result.alreadyCreated===true});
  }}>
   <label>Motif <span className="text-rose-600">*</span><input required value={reason} onChange={e=>setReason(e.target.value)} className={input}/></label>
  </P6BusinessForm>
 </P6Drawer>}
 {converted&&<P6Drawer title="Transfert vers Projet" subtitle={converted.number} onClose={()=>setConverted(null)}>
  <p role="status" className="text-sm">{converted.alreadyCreated?'Ce dossier est déjà rattaché au projet':'Le transfert a créé le projet'} <strong>{converted.number}</strong>.</p>
  {tenantContext.allowedModules.includes('projects')&&<Link className="text-sm font-semibold underline underline-offset-4"
   href={'/'+encodeURIComponent(orgId)+'/projects/'+encodeURIComponent(converted.id)}>Ouvrir le projet</Link>}
 </P6Drawer>}
 {configure&&m?.configuration&&<P6BusinessConfiguration configuration={m.configuration} templates={m.templates} command={command} onClose={()=>setConfigure(false)}/>}
 {selected&&<P6Drawer title="Revue métier" subtitle={reviewDossier(selected)} onClose={()=>setSelected(null)}>
 {selected.decision&&<section aria-label="Décision enregistrée" className="mb-4 space-y-2"><p>Décision enregistrée : <P6SemanticBadge label={gateDecisionLabel(selected.kind,selected.decision)} tone={selected.decision==='NO_GO'?'danger':selected.decision==='CONDITIONAL_GO'?'warning':'success'}/></p><p className="text-xs text-slate-600 dark:text-slate-300">Revue {selected.id}. La décision et sa checklist sont historisées en lecture seule. Pour réévaluer le dossier, démarrez une nouvelle revue sur les données courantes ; cette version ne sera pas écrasée.</p></section>}
 {selected.economic_snapshot&&'totals' in selected.economic_snapshot&&<section className="mb-4 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700"><h3 className="font-semibold">Dossier économique figé · chiffrage V{selected.economic_snapshot.costing_version}</h3><p>Coût {formatP6Currency(selected.economic_snapshot.totals.costMinor/100,{currency:selected.economic_snapshot.totals.currency})} · Prix {formatP6Currency(selected.economic_snapshot.totals.saleMinor/100,{currency:selected.economic_snapshot.totals.currency})} · Marge {selected.economic_snapshot.totals.grossMarginPercent===null?'Non disponible':formatP6Percent(selected.economic_snapshot.totals.grossMarginPercent)}</p><p className="text-xs">Capturé le {formatP6DateTime(selected.economic_snapshot.captured_at)} · version du devis référencée dans l’audit.</p>{selected.economic_snapshot.order_variance&&<p className="mt-2">Commande V{selected.economic_snapshot.order_version} · <P6SemanticBadge label={selected.economic_snapshot.order_variance.status}/> · {selected.economic_snapshot.order_variance.items.length} écarts détaillés dans le dossier de commande.</p>}{!selected.snapshotFresh&&<p role="alert" className="mt-2 text-amber-700 dark:text-amber-300">Dossier périmé : cette décision n’autorise plus la suite. Démarrez une nouvelle revue sur la dernière version publiée.</p>}</section>}
 {selected.economic_snapshot&&"project_id" in selected.economic_snapshot&&<section className="mb-4 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700"><h3 className="font-semibold">Dossier projet référencé dans l’audit</h3><p className="mt-1 text-xs">Les données de cadrage, activités, livrables et contrôles sont vérifiées côté serveur. Toute modification des entrées impose une nouvelle revue. Une liste vide de livrables ne vaut pas une autorisation de livraison ou de clôture.</p>{!selected.snapshotFresh&&<p role="alert" className="mt-2 text-amber-700 dark:text-amber-300">Dossier périmé : démarrez une nouvelle revue sur les données courantes.</p>}</section>}
 <P6GateReview key={selected.id} gateKind={selected.kind} title={GateTemplates.find(t=>t.kind===selected.kind)?.title??selected.kind} criteria={selected.criteria} answers={selected.answers} policy={{go:selected.go_threshold,conditional:selected.conditional_threshold,allowWaiver:selected.allow_waiver} satisfies GatePolicy} readOnly={Boolean(selected.decision)||!selected.canWrite} onSave={selected.canWrite?async answers=>{await command('SAVE_GATE',selected.id,{answers},'Mise à jour checklist');}:undefined}/>
 {!selected.decision&&selected.canApprove&&<P6GateDecision key={`decision-${selected.id}`} gateKind={selected.kind} criteria={selected.criteria} answers={selected.answers} policy={{go:selected.go_threshold,conditional:selected.conditional_threshold,allowWaiver:selected.allow_waiver}} onDecide={async(decision,why,override)=>{await command('DECIDE_GATE',selected.id,{decision,override},why);setSelected(null);}}/>}
 {actionError&&<p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300">{actionError}</p>}
 </P6Drawer>}
 </>;
 return <P6PageShell composition={{
  header: <P6PageHeader title={label} description={module==='commerce'?(view==='documents'?(documentType==='order'?'Suivez les engagements reçus et leur rapprochement avec le devis.':'Préparez vos propositions, devis et dossiers techniques versionnés.'):view==='imports'?'Associez les colonnes et vérifiez les données avant toute confirmation.':'Qualifiez les opportunités et préparez les revues AVV avant les engagements commerciaux.'):"Objets canoniques, chronos serveur et checklists versionnées. Les données sont relues après chaque mutation."} help={{page:'business',why:'Relier la qualification commerciale et le lancement projet sans doubles saisies.',contains:'Opportunités, documents commerciaux ou projets réels et leurs revues versionnées.',audience:'Utilisateurs autorisés par organisation, plan, rôle et périmètre.',actions:'Rechercher et filtrer ; créer ou modifier selon droits ; renseigner critères et preuves ; constater un accord client réel après revue GO, sans envoi simulé.',relations:'Le GO AVV et la validation client précèdent la conversion. La revue de commande et de lancement contrôlent le départ opérationnel.'}} actions={m?.configuration&&<P6Button variant="secondary" onClick={()=>setConfigure(true)}><Settings2 size={14} aria-hidden/>Configuration métier</P6Button>} primaryAction={m?.canWrite&&view==='entities'&&<P6Button variant="primary" onClick={()=>open(null)}><Plus size={14} aria-hidden/>Créer {module==='commerce'?'une opportunité':'un projet'}</P6Button>}/>,
  form: contextualForm,
  selector: !query.error && <P6WorkflowSelector label="Section du workflow" description={module==='commerce'?'Commerce':'Projets'} value={view} onChange={value=>{setView(value);setOffset(0);}} items={[{key:'entities',label:module==='commerce'?'Opportunités':'Projets'},...(module==='commerce'?[{key:'documents' as const,label:documentType==='order'?'Commandes & contrats':'Offres & devis'},...(m?.canWrite?[{key:'imports' as const,label:'Imports confirmés'}]:[])]:[{key:'deliveries' as const,label:'Livrables · contrôles'}]),{key:'reviews',label:'Revues & checklists'}]}/>,
 }}>
 <P6Accordion title="Comprendre le processus métier"><P6ProcessFlow orgId={orgId} allowedModules={tenantContext.allowedModules} process={ProcessCatalog.find(p=>p.processId===(module==='commerce'?'COMMERCE':'PROJECT'))!}/></P6Accordion>
 {query.error?<P6EmptyState title="Service métier non activé" description={query.error.message} action={<P6Button onClick={()=>void query.refetch()}>Réessayer</P6Button>}/>:<>
 {actionError&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{actionError}</p>}
 {requestedAvvOpportunityId&&m&&!m.avvV1&&<P6EmptyState title="Dossier AVV indisponible" description="Le référentiel accessible ne fournit pas les dossiers AVV liés." action={<P6Button onClick={closeAvvDossier}>Fermer ce message</P6Button>}/>}
 {view==='entities'?<>
 <P6DataTable contextKey="business-entities" label={module==='commerce'?'Opportunités':'Projets'} rows={m?.rows??[]} serverPagination={{page:offset/50,pageSize:50,total:m?.total??0,onPageChange:page=>setOffset(page*50)}} loading={query.isPending} exportConfig={{fileName:`p6one-${module}`,columns:module==='commerce'?[
  {key:'reference',label:'Référence',value:(r:Row)=>r.number??r.reference},
  {key:'title',label:'Titre',value:(r:Row)=>r.title},
  {key:'status',label:'Statut',value:(r:Row)=>semanticEntry(r.status)?.label??'Statut non référencé'},
  {key:'stage',label:'Étape',value:(r:Row)=>commercialStageLabel(r.stage??'')},
  {key:'client',label:'Organisation',value:(r:Row)=>m?.thirdParties.find(p=>p.id===r.third_party_id)?.label??'Non renseignée'},
  {key:'amount',label:'Montant',value:(r:Row)=>r.amount},
  {key:'currency',label:'Devise du montant',value:(r:Row)=>r.currency??'Non renseignée'},
  {key:'probability',label:'Probabilité (%)',value:(r:Row)=>r.probability},
  {key:'cost',label:'Coût estimé · même devise',value:(r:Row)=>r.estimated_cost},
  {key:'close',label:'Échéance',value:(r:Row)=>formatP6Date(r.close_date)},
  {key:'description',label:'Description',value:(r:Row)=>r.description},
 ]:undefined}} columns={[
  {key:'number',label:'Référence',value:r=>r.number??r.reference??'Historique',filter:{kind:'text'}},
  {key:'title',label:'Titre',value:r=>r.title,filter:{kind:'text'}},
  {key:'status',label:'Statut',value:r=>semanticEntry(r.status)?.label??'Statut non référencé',filter:{kind:'text'},render:r=><P6RecordStatusBadge status={r.status}/>},
  ...(module==='commerce'?[{key:'stage',label:'Étape',value:(r:Row)=>commercialStageLabel(r.stage??''),render:(r:Row)=><P6OpportunityStageBadge stage={r.stage}/>,filter:{kind:'text' as const}}]:[]),
  {key:'amount',label:'Montant',value:r=>r.amount??'Non renseigné',render:rowAmount,filter:{kind:'number'}},
  ...(module==='commerce'?[{key:'outcome',label:'Issue commerciale',value:(r:Row)=>r.outcome==='won'?'Gagnée':r.outcome==='lost'?'Perdue':r.outcome==='abandoned'?'Abandonnée':'Non enregistrée',render:(r:Row)=><P6RecordStatusBadge status={r.outcome} label={r.outcome==='won'?'Gagnée':r.outcome==='lost'?'Perdue':r.outcome==='abandoned'?'Abandonnée':'Non enregistrée'}/>,filter:{kind:'text' as const}}]:[]),
 ]} actions={entityActions} renderCard={entityCard} renderBoard={module==='commerce'?rows=><P6Kanban label="Pipeline des opportunités" columns={opportunityColumns(rows)} renderCard={entityCard}/>:undefined}/>
</>:view==='documents'?<P6CommercialDocuments orgId={orgId} ptfEnabled={Boolean(m?.ptfV1)} document={document??{type:documentType??'quote'}} sourceReady={Boolean(m)} rows={m?.documents??[]} total={m?.documentsTotal??0} offset={offset} onOffset={setOffset} parties={m?.thirdParties??[]} opportunities={m?.rows??[]} canWrite={Boolean(m?.canWrite)} command={command}/>:view==='deliveries'?<P6DeliveryControls rows={m?.deliveries??[]} producers={m?.producers??[]} command={command}/>:view==='imports'&&module==='commerce'&&m?.canWrite?<div className="space-y-4"><P6ImportPreview orgId={orgId} canConfirm onConfirmed={()=>query.refetch()}/><P6ImportHistory rows={m.imports??[]}/><p className="text-xs">Les 50 derniers lots du périmètre chargé sont affichés. Les imports d’organisations, contacts et opportunités sont confirmables ; les autres modèles restent en aperçu explicite.</p></div>:<P6DataTable contextKey="business-reviews" label="Revues versionnées" rows={m?.reviews??[]} exportConfig={{fileName:'p6one-gate-reviews'}} columns={[
  {key:'dossier',label:'Dossier',value:reviewDossier,filter:{kind:'text'}},
  {key:'kind',label:'Revue',value:r=>GateTemplates.find(t=>t.kind===r.kind)?.title??r.kind,filter:{kind:'text'}},
  {key:'score',label:'Score %',value:r=>r.score??'Non évalué',filter:{kind:'number'}},
  {key:'decision',label:'Décision',value:r=>r.decision?gateDecisionLabel(r.kind,r.decision):'En revue',filter:{kind:'text'},render:r=><P6SemanticBadge label={r.decision?gateDecisionLabel(r.kind,r.decision):'En revue'} tone={r.decision==='GO'?'success':r.decision==='CONDITIONAL_GO'?'warning':r.decision==='NO_GO'?'danger':'neutral'}/>},
 ]} actions={r=><P6Button onClick={()=>{setSelected(r);setReason('');setActionError('');}}>Voir la checklist</P6Button>}/>}
 {view==='reviews'&&Boolean(m?.gateTargets.length)&&<section className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"><h2 className="mb-3 text-sm font-semibold">Démarrer une revue sur un objet métier</h2><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Objet <span className="text-rose-600">*</span><select className={input} value={reviewTarget} onChange={e=>{setReviewTarget(e.target.value);setReviewKind('');setReviewCosting('');setReviewOrder('');}}><option value="">Choisir un objet autorisé</option>{m?.gateTargets.map(t=><option key={`${t.type}:${t.id}`} value={`${t.type}:${t.id}`}>{t.title}</option>)}</select></label><label className="text-sm">Contrôle <span className="text-rose-600">*</span><select className={input} value={reviewKind} onChange={e=>{setReviewKind(e.target.value);setReviewCosting('');setReviewOrder('');}}><option value="">Choisir le contrôle</option>{currentTarget?.kinds.map(kind=><option key={kind} value={kind}>{GateTemplates.find(t=>t.kind===kind)?.title??kind}</option>)}</select></label></div>{economicReview&&<label className="mt-3 block text-sm">Chiffrage publié <span className="text-rose-600">*</span><select className={input} value={reviewCosting} onChange={e=>setReviewCosting(e.target.value)}><option value="">Choisir la version économique courante</option>{eligibleCostings.map(v=><option key={v.id} value={v.id}>Chiffrage V{v.version} · {m?.documents.find(d=>d.id===v.quote_id)?.reference??'Offre du dossier'}</option>)}</select><span className="text-xs">Une nouvelle version invalide l’ancien GO. Si aucune version n’est disponible, ouvrez le chiffrage de l’offre et publiez-le.</span></label>}{reviewKind==='HANDOVER'&&<label className="mt-3 block text-sm">Commande liée <span className="text-rose-600">*</span><select className={input} value={reviewOrder} onChange={e=>setReviewOrder(e.target.value)}><option value="">Choisir la commande revue</option>{eligibleOrders.map(v=><option key={v.id} value={v.id}>{v.reference} · {v.title}</option>)}</select><span className="text-xs">Le serveur exige une commande revue GO, cohérente avec l’offre acceptée.</span></label>}<P6Button className="mt-3" loading={busy} disabled={!reviewKind||!reviewTarget||(economicReview&&!eligibleCostings.some(v=>v.id===reviewCosting))||(reviewKind==='HANDOVER'&&!eligibleOrders.some(v=>v.id===reviewOrder))} onClick={async()=>{const template=m?.templates.find(t=>t.kind===reviewKind);if(!currentTarget||!template)return;setBusy(true);setActionError('');try{await command('START_GATE',currentTarget.id,{targetType:currentTarget.type,templateId:template.id,...(economicReview?{costingVersionId:reviewCosting}:{}),...(reviewKind==='HANDOVER'?{orderId:reviewOrder}:{})},'Démarrage revue métier');setReviewTarget('');setReviewKind('');setReviewCosting('');setReviewOrder('');}catch(e){setActionError(e instanceof Error?e.message:'Revue impossible.');}finally{setBusy(false);}}}>Démarrer la revue</P6Button></section>}
 </>}
 </P6PageShell>;
}
import {goldenInputClassName} from '@/components/golden/GoldenPage';
