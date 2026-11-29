'use client';
import {useRef,useState} from 'react';
import Link from 'next/link';
import {useParams,useSearchParams} from 'next/navigation';
import {useIsFetching,useQuery} from '@tanstack/react-query';
import {ArrowLeft,ClipboardCheck,Send,CheckCheck} from 'lucide-react';
import {GateTemplates} from '@/lib/business/gates';
import {P6DataTable} from './P6DataTable';
import {P6ActionMenu,P6Button,P6Drawer,P6EmptyState,P6HeaderHelp} from './P6Primitives';
import {P6BusinessForm} from './P6BusinessForm';
import {P6OverflowList} from './P6OverflowList';
import {P6RecordStatusBadge,P6SemanticBadge} from './P6BusinessBadge';
import {P6DateInput} from './P6DateInput';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {deliveryEffectiveDate,deliveryInternalApproval,deliveryValidationLabel} from '@/lib/business/deliveryDate';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {ProjectDeliverableEvidence} from '@/components/projects/ProjectDeliverableEvidence';
import {deliverableReadDecision} from '@/lib/projects/deliverableReadDecision';
import {deliveryControlMaxOffset,deliveryControlPageSize,projectDeliveryReviewHref,qualityDeliveryControlReturnHref,readProjectDeliveryControlSelection,resolveProjectDeliveryControl} from '@/lib/projects/qualityDeliverableNavigation';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {semanticEntry} from '@/lib/business/taxonomies';
import {useP6Tenant} from './P6TenantContext';
import {useWorkspaceQuery} from './useWorkspaceQuery';
import {deliveryWorkflowActions,deliveryWorkflowError,runDeliveryWorkflow,type DeliveryWorkflowAction} from '@/lib/business/deliveryWorkflow';
export type DeliveryControl={id:string;title:string;reference:string;planned_date:string|null;replanned_date?:string|null;status:string;internalChecksComplete?:boolean;project_id:string;producer_id:string|null;required_levels:string[]|null;segregated:boolean|null;policyConfigured:boolean;workflowMode?:'standard'|'simple_internal';canConfigure:boolean;canSend:boolean;canRecordClientDecision:boolean;accepted_date:string|null;acceptance_decision:string|null;acceptance_comment:string|null;approver_name:string|null;rejection_reason:string|null};
type Command=(operation:string,target:string|null,payload:Record<string,unknown>,reason:string)=>Promise<unknown>;
const input='mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-600 dark:bg-slate-900';
const levelLabel=(key:string)=>GateTemplates.find(t=>t.kind===key)?.title??'Contrôle';
const deliveryLevelsEn:Record<string,string>={SELF_CHECK:'Self-check',CROSS_CHECK:'Independent review',MANAGER_APPROVAL:'Manager approval',QUALITY_APPROVAL:'Quality approval'};
const deliveryStatusesEn:Record<string,string>={DRAFT:'Draft',SENT_TO_CLIENT:'Delivered to the client',DELIVERED:'Delivered',ACCEPTED:'Accepted',CANCELLED:'Cancelled',IN_PROGRESS:'In progress',PLANNED:'Planned',REJECTED:'Rejected'};
const deliveryContext={deliveryId:'',deliveryProjectId:'',deliveryOrigin:'',deliveryOriginScope:''};
export function P6DeliveryControls({rows,offset,onOffset,producers,command,canExport,readFailed,refreshed,onRetry}:{rows:DeliveryControl[];offset:number;onOffset:(offset:number)=>void;producers:{id:string;label:string}[];command:Command;canExport:boolean;readFailed:boolean;refreshed:boolean;onRetry:()=>void}){
 const {orgId}=useParams<{orgId:string}>();
 const search=useSearchParams();
 const tenant=useP6Tenant();
 const [,updateSelection]=useWorkspaceQuery(deliveryContext);
 const selection=readProjectDeliveryControlSelection(search);
 const requested=search.has('deliveryId')||search.has('deliveryProjectId');
 const pending=useIsFetching({queryKey:['p6-business',orgId,'projects'],exact:false})>0;
 const canReadProject=!tenant.loading&&!tenant.switching&&!tenant.error&&
  (tenant.active?.id===orgId||tenant.active?.slug===orgId)&&tenant.allowedModules.includes('projects');
 const detail=canReadProject&&!pending&&selection?resolveProjectDeliveryControl(selection,rows):null;
 const ready=refreshed&&!pending&&!readFailed&&canReadProject;
 const english=useP6SelectorLanguage()==='EN';
 const text=(fr:string,en:string)=>english?en:fr;
 const locale=english?'en':'fr';
 const detailDecision=deliverableReadDecision(detail,locale);
 const decisionEvidenceRow=detail&&ready&&tenant.active?{...detail,organization_id:tenant.active.id}:null;
 const closeDetail=()=>updateSelection(deliveryContext);
 const openDetail=(row:DeliveryControl)=>updateSelection({...deliveryContext,deliveryId:row.id,deliveryProjectId:row.project_id});
 const canReturnToQuality=canReadProject&&tenant.allowedModules.includes('quality');
 const returnHref=detail&&canReturnToQuality?qualityDeliveryControlReturnHref(orgId,search):null;
 const reviewsHref=detail&&ready&&detail.policyConfigured?projectDeliveryReviewHref(orgId,detail,rows,search):null;
 const [transition,setTransition]=useState<{kind:DeliveryWorkflowAction;row:DeliveryControl}|null>(null);
 const inFlight=useRef(false);
 const [confirmed,setConfirmed]=useState(false);
 const configure=transition?.kind==='configure'?transition.row:null,send=transition?.kind==='send'?transition.row:null,client=transition?.kind==='client'?transition.row:null;
 const [simple,setSimple]=useState(false);
 const simpleCapability=useQuery({
  queryKey:['delivery-simple-capability',tenant.active?.id,configure?.id],
  enabled:Boolean(ready&&configure?.id),retry:false,staleTime:0,gcTime:0,
  queryFn:async({signal})=>{
   if(!configure)return null;
   const search=new URLSearchParams({module:'projects',simpleDelivery:configure.id});
   const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/business?'+search.toString(),{cache:'no-store',credentials:'same-origin',signal});
   if(!response.ok)return null;
   const result=await response.json();
   return typeof result.producerId==='string'?result.producerId:null;
  },
 });
 const simpleOwner=configure&&simpleCapability.isSuccess&&simpleCapability.isFetchedAfterMount&&!simpleCapability.isFetching&&!simpleCapability.isPlaceholderData
  ?simpleCapability.data:null;
 const [producer,setProducer]=useState(''),[manager,setManager]=useState(false),[quality,setQuality]=useState(false),[reason,setReason]=useState(''),[evidence,setEvidence]=useState('');
 const [decision,setDecision]=useState(''),[decidedOn,setDecidedOn]=useState(''),[approver,setApprover]=useState(''),[comment,setComment]=useState(''),[rejection,setRejection]=useState('');
 const title={configure:text('Configurer les contrôles','Configure checks'),send:text('Constater la transmission au client','Record delivery to the client'),client:text('Constater la décision client','Record the client decision')};
 const icons={configure:ClipboardCheck,send:Send,client:CheckCheck};
 const missing=text('Non renseigné','Not provided');
 const level=(key:string)=>english?deliveryLevelsEn[key]??'Check':levelLabel(key);
 const status=(row:DeliveryControl)=>{
  if(deliveryInternalApproval(row))return deliveryValidationLabel(row,locale);
  const key=row.status.trim().toUpperCase();
  if(key==='SENT_TO_CLIENT')return text('Transmission constatée','Delivery recorded');
  return english?deliveryStatusesEn[key]??'Unknown status':semanticEntry(key)?.label??'Statut non référencé';
 };
 const validationBadge=(row:DeliveryControl)=>deliveryInternalApproval(row)
  ? <P6SemanticBadge label={deliveryValidationLabel(row,locale)} semanticValue="APPROVED_INTERNAL" data-p6-deliverable-internal-approval={row.id}/>
  : <P6RecordStatusBadge status={row.status} label={status(row)}/>;
 const closeTransition=()=>{if(!inFlight.current)setTransition(null);};
 const openTransition=(kind:DeliveryWorkflowAction,row:DeliveryControl)=>{
  if(!ready||inFlight.current)return;
  setTransition({kind,row});
  setConfirmed(false);
  setSimple(false);setProducer('');setManager(false);setQuality(false);setReason('');setEvidence('');
  setDecision('');setDecidedOn('');setApprover('');setComment('');setRejection('');
 };
 const actionsFor=(row:DeliveryControl)=>ready?deliveryWorkflowActions(row):[];
 const submit=async(kind:DeliveryWorkflowAction,row:DeliveryControl,payload:Record<string,unknown>)=>{
  try{
   await runDeliveryWorkflow(kind,row,rows,ready,inFlight,command,payload,reason);
   setConfirmed(true);
   closeTransition();
  }catch(error){throw Error(deliveryWorkflowError(error,english));}
 };
 const canSubmit=ready&&Boolean(transition&&rows.some(row=>row.id===transition.row.id&&row.project_id===transition.row.project_id&&deliveryWorkflowActions(row).includes(transition.kind)));
 return <section className="space-y-3">
 <P6HeaderHelp title={text('Aide · Contrôles de livraison','Help · Delivery controls')}>
  <ol className="list-decimal space-y-2 pl-5">
   <li>{text('Recherchez le livrable par référence ou par titre dans le tableau. Ouvrez sa fiche pour vérifier son statut et les contrôles requis.','Find the deliverable by reference or title in the table. Open its details to check its status and required checks.')}</li>
   {canExport&&ready&&<li>{text('Utilisez l’export du tableau pour conserver les résultats du périmètre affiché.','Use the table export to save the results in the displayed scope.')}</li>}
   {detail&&ready&&<>
    {actionsFor(detail).includes('configure')&&<li>{text('Ouvrez Configurer les contrôles, choisissez le producteur et les visas supplémentaires applicables, saisissez le motif, puis enregistrez. La politique publiée est figée.','Open Configure checks, choose the producer and applicable extra approvals, enter the reason, then save. The published policy is locked.')}</li>}
    {!detail.policyConfigured&&!actionsFor(detail).includes('configure')&&<li>{text('La remise attend une politique de contrôle. Demandez sa configuration à un administrateur habilité sur ce projet.','Delivery awaits a check policy. Ask an administrator authorized on this project to configure it.')}</li>}
    {reviewsHref&&<li>{text('Dans la fiche, ouvrez les revues du livrable. La revue courante de chaque contrôle requis doit recevoir un GO.','Open the deliverable reviews from the details. The current review for each required check must have a GO decision.')}</li>}
    {actionsFor(detail).includes('send')&&<li>{text('Après avoir remis le fichier, ouvrez Constater la transmission au client. Saisissez la référence de la preuve et le motif, puis enregistrez. La commande consigne la remise.','After sending the file, open Record delivery to the client. Enter the evidence reference and reason, then save. The command records the delivery.')}</li>}
    {detail.workflowMode==='simple_internal'&&<li>{text('Le propriétaire valide la revue d’autocontrôle pour terminer le dossier interne.','The owner approves the self-check review to complete the internal deliverable.')}</li>}{detail.workflowMode!=='simple_internal'&&detail.internalChecksComplete===true&&!actionsFor(detail).includes('send')&&!detail.acceptance_decision&&detail.status.trim().toUpperCase()!=='SENT_TO_CLIENT'&&<li>{text('La commande de remise dépend du statut courant et du droit de diffusion sur ce projet.','The delivery command depends on the current status and sharing permission on this project.')}</li>}
    {actionsFor(detail).includes('client')&&<li>{text('Après réception de la décision, ouvrez Constater la décision client. Enregistrez la date, le décideur et la preuve. Un refus exige aussi un motif.','After receiving the decision, open Record the client decision. Save the date, decision maker and evidence. A rejection also requires a reason.')}</li>}
   </>}
  </ol>
 </P6HeaderHelp>
 {readFailed&&<P6EmptyState title={text('Lecture des contrôles indisponible','Delivery controls could not be refreshed')} description={confirmed?text('L’enregistrement est confirmé. Réessayez la lecture pour voir le nouvel état.','The update was confirmed. Retry the read to see the new state.'):text('Actualisez la source avant de consulter ou modifier ce livrable.','Refresh the source before viewing or changing this deliverable.')} action={<P6Button onClick={onRetry}>{text('Réessayer la lecture','Retry read')}</P6Button>}/>}
 {requested&&canReadProject&&!detail&&!pending&&!readFailed&&<P6EmptyState title={english?'Deliverable controls unavailable':'Contrôles du livrable indisponibles'} description={english?'The selected deliverable is not available in the current Project scope.':'Le livrable sélectionné est indisponible dans le périmètre Projet courant.'} action={<P6Button onClick={closeDetail}>{english?'Back to delivery controls':'Retour au registre des contrôles'}</P6Button>}/>}
 <P6DataTable label={text('Livrables · contrôles de diffusion','Deliverables · delivery controls')} rows={readFailed||!canReadProject?[]:rows} loading={pending||tenant.loading||tenant.switching} canExport={ready&&canExport===true} canCopy={ready&&canExport===true} exportConfig={{fileName:'p6one-delivery-controls'}} emptyTitle={text('Aucun livrable accessible','No accessible deliverable')} emptyDescription={text('Les livrables des projets autorisés apparaissent ici.','Deliverables from accessible projects appear here.')} columns={[
  {key:'reference',label:text('Référence','Reference'),value:r=>r.reference,filter:{kind:'text'}},
  {key:'title',label:text('Livrable','Deliverable'),value:r=>r.title,filter:{kind:'text'}},
  {key:'planned',label:text('Échéance','Due date'),value:deliveryEffectiveDate,displayValue:r=>formatP6Date(deliveryEffectiveDate(r),{locale,fallback:missing}),filter:{kind:'date'}},
  {key:'status',label:text('Validation','Approval'),value:status,render:validationBadge,filter:{kind:'status'}},
  {key:'client',label:text('Décision client','Client decision'),value:r=>deliverableReadDecision(r,locale).clientDecision.label,
   filter:{kind:'status'},render:r=><P6SemanticBadge {...deliverableReadDecision(r,locale).clientDecision}/>},
  {key:'controls',label:text('Contrôles requis','Required checks'),value:r=>r.required_levels?.map(level).join(', ')??text('À configurer','Configuration required'),render:r=>r.required_levels?<P6OverflowList title={text('Contrôles requis','Required checks')} items={r.required_levels.map(id=>({id,label:level(id)}))}/>:text('À configurer','Configuration required')},
 ]} actions={r=><P6ActionMenu label={r.title} onView={()=>openDetail(r)} extraItems={actionsFor(r).map(kind=>({label:title[kind],icon:icons[kind],onSelect:()=>openTransition(kind,r)}))}/>}/>
 <nav className="flex flex-wrap items-center gap-2" aria-label={text('Pages des contrôles de livrables','Delivery controls pages')}>
  <P6Button disabled={!ready||offset===0||Boolean(transition)} onClick={()=>onOffset(offset-deliveryControlPageSize)}>{text('Page précédente','Previous page')}</P6Button>
  <span className="text-sm" role="status">{text('Page','Page')} {offset/deliveryControlPageSize+1}</span>
  <P6Button disabled={!ready||rows.length!==deliveryControlPageSize||offset>=deliveryControlMaxOffset||Boolean(transition)}
   onClick={()=>onOffset(offset+deliveryControlPageSize)}>{text('Page suivante','Next page')}</P6Button>
 </nav>
 {detail&&!transition&&!readFailed&&<P6Drawer title={detail.title} onClose={closeDetail} actions={<div className="flex flex-wrap gap-2">{actionsFor(detail).map(kind=><P6Button key={kind} onClick={()=>openTransition(kind,detail)}>{title[kind]}</P6Button>)}</div>} footer={returnHref&&<Link href={returnHref} prefetch={false} className={goldenSecondaryButtonClassName}><ArrowLeft size={16} aria-hidden/>{text('Retour à la fiche livrable Qualité','Back to the Quality deliverable')}</Link>}>
  <dl className="space-y-3 text-sm">
   <div><dt className="text-xs">{text('Référence','Reference')}</dt><dd>{detail.reference}</dd></div>
   <div><dt className="text-xs">{text('Statut du livrable','Deliverable status')}</dt><dd>{validationBadge(detail)}</dd></div>
   <div><dt className="text-xs">{text('Contrôles internes','Internal checks')}</dt><dd>{detail.internalChecksComplete===true?text('Validés','Approved'):detail.policyConfigured&&detail.internalChecksComplete===false?text('À compléter','Pending'):text('Non vérifiés','Not verified')}</dd></div>
   <div><dt className="text-xs">{text('Contrôles requis','Required checks')}</dt><dd>{detail.required_levels?.map(level=>english?(deliveryLevelsEn[level]??'Check'):levelLabel(level)).join(' · ')||text('Non configurés','Not configured')}</dd></div>
   <div><dt className="text-xs">{text('Séparation des responsabilités','Separation of duties')}</dt><dd>{detail.workflowMode==='simple_internal'?text('Autocontrôle interne du propriétaire','Owner’s internal self-check'):detail.policyConfigured?detail.segregated?text('Contrôle croisé par une autre personne','Independent review by another person'):text('Selon politique configurée','According to the configured policy'):text('À configurer','Configuration required')}</dd></div>
   <div><dt className="text-xs">{text('Décision client','Client decision')}</dt><dd><P6SemanticBadge {...detailDecision.clientDecision}/></dd></div>
   {(detail.acceptance_decision==='accepted'||detail.acceptance_decision==='accepted_with_reserve')&&<div>
    <dt className="text-xs">{text('Date d’acceptation','Acceptance date')}</dt><dd>{formatP6Date(detail.accepted_date,{locale,fallback:missing})}</dd>
   </div>}
   {detail.approver_name&&<div><dt className="text-xs">{text('Décideur client','Client decision maker')}</dt><dd>{detail.approver_name}</dd></div>}
   {detailDecision.evidence.decisionReference&&<div>
    <dt className="text-xs">{text('Référence mentionnée dans le commentaire de décision','Reference cited in the decision comment')}</dt><dd className="break-words">{detailDecision.evidence.decisionReference}</dd>
   </div>}
   {detailDecision.evidence.decisionNote&&<div><dt className="text-xs">{text('Commentaire / réserves','Comments / reservations')}</dt><dd className="whitespace-pre-wrap break-words">{detailDecision.evidence.decisionNote}</dd></div>}
   {detail.rejection_reason&&<div><dt className="text-xs">{text('Motif de rejet','Rejection reason')}</dt><dd>{detail.rejection_reason}</dd></div>}
  </dl>
  {decisionEvidenceRow&&<ProjectDeliverableEvidence row={decisionEvidenceRow} surface="projects"/>}
  {reviewsHref&&<Link href={reviewsHref} prefetch={false} className={goldenSecondaryButtonClassName}>{text('Ouvrir les revues de ce livrable','Open reviews for this deliverable')}</Link>}
  {!detail.policyConfigured&&<p className="mt-3 text-sm">{text('Configurez les contrôles requis avant la remise.','Configure the required checks before recording delivery.')}</p>}
  {detail.policyConfigured&&detail.internalChecksComplete!==true&&<p className="mt-3 text-sm">{text('La remise exige les validations internes requises.','Delivery requires all required internal approvals.')}</p>}
  <p className="mt-4 text-sm">{text('Chaque contrôle requis doit disposer d’une décision GO dans sa revue courante. Une nouvelle revue rend la diffusion indisponible jusqu’à validation.','Each required check needs a GO decision in its current review. A new review makes delivery unavailable until approval.')}</p>
 </P6Drawer>}
 {configure&&<P6Drawer title={title.configure} onClose={closeTransition}><P6BusinessForm dirty={Boolean(simple||producer||manager||quality||reason)} valid={canSubmit&&Boolean((simple?simpleOwner:producers.some(p=>p.id===producer))&&reason.trim())} onCancel={closeTransition} onSave={()=>submit('configure',configure,simple?{producerId:simpleOwner,requiredLevels:['SELF_CHECK'],segregated:false}:{producerId:producer,requiredLevels:['SELF_CHECK','CROSS_CHECK',...(manager?['MANAGER_APPROVAL']:[]),...(quality?['QUALITY_APPROVAL']:[])],segregated:true})}>
 {simpleOwner&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={simple} onChange={e=>setSimple(e.target.checked)}/>{text('Mode simple · Autocontrôle interne du propriétaire','Simple mode · Owner’s internal self-check')}</label>}
 <p className="text-sm">{simple?text('Réservé à un dossier interne sans visa indépendant imposé. Motivez le choix avant d’enregistrer.','Use for an internal deliverable with no mandatory independent approval. Enter the reason before saving.'):text('L’autocontrôle et le contrôle croisé indépendant sont requis. La politique publiée est figée.','Self-check and independent review are required. The published policy is locked.')}</p>
 {!simple&&<>
 <label className="block text-sm">{text('Producteur du livrable','Deliverable producer')} *<select required value={producer} onChange={e=>setProducer(e.target.value)} className={input}><option value="">{text('Choisir un compte actif de cette organisation','Choose an active account in this organization')}</option>{producers.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={manager} onChange={e=>setManager(e.target.checked)}/>{text('Approbation responsable requise','Manager approval required')}</label>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={quality} onChange={e=>setQuality(e.target.checked)}/>{text('Approbation qualité requise','Quality approval required')}</label>
 </>}
 <label className="block text-sm">{text('Motif','Reason')} *<input required maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)} className={input}/><span className="text-xs">{text('Conservé dans l’audit.','Recorded in the audit log.')}</span></label>
 </P6BusinessForm></P6Drawer>}
 {send&&<P6Drawer title={title.send} onClose={closeTransition}><P6BusinessForm dirty={Boolean(reason||evidence)} valid={canSubmit&&Boolean(reason.trim()&&evidence.trim())} onCancel={closeTransition} onSave={()=>submit('send',send,{evidenceReference:evidence.trim()})}>
 <p className="text-sm">{text('Enregistrez une transmission déjà effectuée. Aucun envoi électronique n’est réalisé.','Record a delivery that already occurred. This action sends no email.')} {send.reference}</p>
 <label className="block text-sm">{text('Référence de la preuve','Evidence reference')} *<input required maxLength={2000} value={evidence} onChange={e=>setEvidence(e.target.value)} className={input}/></label>
 <label className="block text-sm">{text('Motif','Reason')} *<input required maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)} className={input}/></label>
 </P6BusinessForm></P6Drawer>}
 {client&&<P6Drawer title={title.client} onClose={closeTransition}><P6BusinessForm dirty={Boolean(decision||decidedOn||reason||evidence||approver||comment||rejection)} valid={canSubmit&&Boolean(reason.trim()&&evidence.trim()&&approver.trim()&&decidedOn&&decidedOn<=new Date().toISOString().slice(0,10)&&(decision==='accepted'||decision==='rejected'&&rejection.trim()))} onCancel={closeTransition} onSave={()=>submit('client',client,{decision,decidedOn,approverName:approver.trim(),evidenceReference:evidence.trim(),comment:comment.trim(),rejectionReason:decision==='rejected'?rejection.trim():''})}>
 <p className="text-sm">{text('Enregistrez la décision effectivement reçue. La décision et sa preuve seront figées et auditées.','Record the decision received from the client. The decision and its evidence are locked and audited.')} {client.reference}</p>
 <label className="block text-sm">{text('Décision','Decision')} *<select required className={input} value={decision} onChange={e=>setDecision(e.target.value)}><option value="">{text('Choisir la décision reçue','Choose the decision received')}</option><option value="accepted">{text('Accepté par le client','Accepted by the client')}</option><option value="rejected">{text('Refusé par le client','Rejected by the client')}</option></select></label>
 <label className="block text-sm">{text('Date de décision','Decision date')} *<P6DateInput aria-label={text('Date de décision client','Client decision date')} required className={input} value={decidedOn} max={new Date().toISOString().slice(0,10)} onValueChange={setDecidedOn}/></label>
 <label className="block text-sm">{text('Décideur client','Client decision maker')} *<input required maxLength={160} className={input} value={approver} onChange={e=>setApprover(e.target.value)}/></label>
 <label className="block text-sm">{text('Référence de la preuve','Evidence reference')} *<input required maxLength={2000} className={input} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label>
 {decision==='rejected'&&<label className="block text-sm">{text('Motif de rejet','Rejection reason')} *<textarea required maxLength={2000} className={input} value={rejection} onChange={e=>setRejection(e.target.value)}/></label>}
 <label className="block text-sm">{text('Commentaire','Comment')}<textarea maxLength={2000} className={input} value={comment} onChange={e=>setComment(e.target.value)}/></label>
 <label className="block text-sm">{text('Motif','Reason')} *<input required maxLength={2000} className={input} value={reason} onChange={e=>setReason(e.target.value)}/><span className="text-xs">{text('Conservé dans l’audit.','Recorded in the audit log.')}</span></label>
 </P6BusinessForm></P6Drawer>}
 </section>;
}
