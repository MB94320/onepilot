'use client';
import {useState} from 'react';
import Link from 'next/link';
import {useParams,useSearchParams} from 'next/navigation';
import {useIsFetching} from '@tanstack/react-query';
import {ArrowLeft,ClipboardCheck,Send,CheckCheck} from 'lucide-react';
import {GateTemplates} from '@/lib/business/gates';
import {P6DataTable} from './P6DataTable';
import {P6ActionMenu,P6Button,P6Drawer,P6EmptyState} from './P6Primitives';
import {P6BusinessForm} from './P6BusinessForm';
import {P6OverflowList} from './P6OverflowList';
import {P6RecordStatusBadge,P6SemanticBadge} from './P6BusinessBadge';
import {P6DateInput} from './P6DateInput';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {deliveryEffectiveDate,deliveryValidationLabel} from '@/lib/business/deliveryDate';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {qualityDeliveryControlReturnHref,readProjectDeliveryControlSelection,resolveProjectDeliveryControl} from '@/lib/projects/qualityDeliverableNavigation';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {useP6Tenant} from './P6TenantContext';
import {useWorkspaceQuery} from './useWorkspaceQuery';
export type DeliveryControl={id:string;title:string;reference:string;planned_date:string|null;replanned_date?:string|null;status:string;internalChecksComplete?:boolean;project_id:string;producer_id:string|null;required_levels:string[]|null;segregated:boolean|null;policyConfigured:boolean;canConfigure:boolean;canSend:boolean;canRecordClientDecision:boolean;accepted_date:string|null;acceptance_decision:string|null;acceptance_comment:string|null;approver_name:string|null;rejection_reason:string|null};
type Command=(operation:string,target:string|null,payload:Record<string,unknown>,reason:string)=>Promise<unknown>;
const input='mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-600 dark:bg-slate-900';
const levelLabel=(key:string)=>GateTemplates.find(t=>t.kind===key)?.title??'Contrôle';
const deliveryLevelsEn:Record<string,string>={SELF_CHECK:'Self-check',CROSS_CHECK:'Independent review',MANAGER_APPROVAL:'Manager approval',QUALITY_APPROVAL:'Quality approval'};
const deliveryStatusesEn:Record<string,string>={DRAFT:'Draft',DELIVERED:'Delivered',ACCEPTED:'Accepted',CANCELLED:'Cancelled',IN_PROGRESS:'In progress',PLANNED:'Planned',REJECTED:'Rejected'};
const deliveryContext={deliveryId:'',deliveryProjectId:'',deliveryOrigin:'',deliveryOriginScope:''};
export function P6DeliveryControls({rows,producers,command}:{rows:DeliveryControl[];producers:{id:string;label:string}[];command:Command}){
 const {orgId}=useParams<{orgId:string}>();
 const search=useSearchParams();
 const tenant=useP6Tenant();
 const [,updateSelection]=useWorkspaceQuery(deliveryContext);
 const selection=readProjectDeliveryControlSelection(search);
 const requested=search.has('deliveryId')||search.has('deliveryProjectId');
 const pending=useIsFetching({queryKey:['p6-business',orgId,'projects'],exact:false})>0;
 const detail=!pending&&selection?resolveProjectDeliveryControl(selection,rows):null;
 const english=useP6SelectorLanguage()==='EN';
 const text=(fr:string,en:string)=>english?en:fr;
 const decisionLabel=(value:string|null)=>value==='accepted'?text('Accepté par le client','Accepted by the client'):value==='rejected'?text('Refusé par le client','Rejected by the client'):text('Non reçue','Not received');
 const closeDetail=()=>updateSelection(deliveryContext);
 const openDetail=(row:DeliveryControl)=>updateSelection({...deliveryContext,deliveryId:row.id,deliveryProjectId:row.project_id});
 const canReturnToQuality=!tenant.loading&&!tenant.error&&!tenant.switching&&(tenant.active?.id===orgId||tenant.active?.slug===orgId)&&tenant.allowedModules.includes('quality');
 const returnHref=detail&&canReturnToQuality?qualityDeliveryControlReturnHref(orgId,search):null;
 const [configure,setConfigure]=useState<DeliveryControl|null>(null),[send,setSend]=useState<DeliveryControl|null>(null);
 const [producer,setProducer]=useState(''),[manager,setManager]=useState(false),[quality,setQuality]=useState(false),[reason,setReason]=useState(''),[evidence,setEvidence]=useState('');
 const [client,setClient]=useState<DeliveryControl|null>(null),[decision,setDecision]=useState('accepted'),[decidedOn,setDecidedOn]=useState(''),[approver,setApprover]=useState(''),[comment,setComment]=useState(''),[rejection,setRejection]=useState('');
 return <section className="space-y-3">
 <p className="text-xs text-slate-600 dark:text-slate-300">{text('Contrôles internes versionnés et séparation des responsabilités. Constater une transmission ne signe aucun document et n’envoie aucun courriel.','Internal checks are versioned and responsibilities are separated. Recording delivery signs no documents and sends no emails.')}</p>
 {requested&&!detail&&!pending&&<P6EmptyState title={english?'Deliverable controls unavailable':'Contrôles du livrable indisponibles'} description={english?'The selected deliverable is not available in the current Project scope.':'Le livrable sélectionné est indisponible dans le périmètre Projet courant.'} action={<P6Button onClick={closeDetail}>{english?'Back to delivery controls':'Retour au registre des contrôles'}</P6Button>}/>}
 <P6DataTable label="Livrables · contrôles de diffusion" rows={rows} loading={pending} exportConfig={{fileName:'p6one-delivery-controls'}} emptyTitle="Aucun livrable accessible" emptyDescription="Les livrables des projets autorisés apparaissent ici. Créez-les depuis l’exécution du projet selon vos droits." columns={[
{key:'reference',label:'Référence',value:r=>r.reference,filter:{kind:'text'}},{key:'title',label:'Livrable',value:r=>r.title,filter:{kind:'text'}},{key:'planned',label:'Échéance',value:deliveryEffectiveDate,render:r=>formatP6Date(deliveryEffectiveDate(r),{fallback:'Non renseignée'}),filter:{kind:'date'}},{key:'status',label:'Validation',value:deliveryValidationLabel,render:r=><P6SemanticBadge label={deliveryValidationLabel(r)}/>,filter:{kind:'status'}},{key:'client',label:'Décision client',value:r=>r.acceptance_decision==='accepted'?'Accepté par le client':r.acceptance_decision==='rejected'?'Refusé par le client':'Non reçue',filter:{kind:'status'},render:r=><P6SemanticBadge label={r.acceptance_decision==='accepted'?'CLIENT_ACCEPTED':r.acceptance_decision==='rejected'?'CLIENT_REJECTED':'Non reçue'}/>},{key:'controls',label:'Contrôles requis',value:r=>r.required_levels?.map(levelLabel).join(', ')??'À configurer',render:r=>r.required_levels?<P6OverflowList title="Contrôles requis" items={r.required_levels.map(id=>({id,label:levelLabel(id)}))}/>:'À configurer'},
 ]} actions={r=><P6ActionMenu label={r.title} onView={()=>openDetail(r)} extraItems={[
 ...(r.canConfigure?[{label:'Configurer les contrôles',icon:ClipboardCheck,onSelect:()=>{setConfigure(r);setProducer('');setManager(false);setQuality(false);setReason('');}}]:[]),
 ...(r.canSend?[{label:'Constater la transmission au client',icon:Send,onSelect:()=>{setSend(r);setReason('');setEvidence('');}}]:[]),
 ...(r.canRecordClientDecision?[{label:'Constater la décision client',icon:CheckCheck,onSelect:()=>{setClient(r);setDecision('accepted');setDecidedOn(new Date().toISOString().slice(0,10));setApprover('');setComment('');setRejection('');setReason('');setEvidence('');}}]:[]),
 ]}/>}/>
 {detail&&<P6Drawer title={detail.title} onClose={closeDetail} footer={returnHref&&<Link href={returnHref} prefetch={false} className={goldenSecondaryButtonClassName}><ArrowLeft size={16} aria-hidden/>{text('Retour à la fiche livrable Qualité','Back to the Quality deliverable')}</Link>}>
  <dl className="space-y-3 text-sm">
   <div><dt className="text-xs">{text('Référence','Reference')}</dt><dd>{detail.reference}</dd></div>
   <div><dt className="text-xs">{text('Statut du livrable','Deliverable status')}</dt><dd><P6RecordStatusBadge status={detail.status} label={english?(deliveryStatusesEn[detail.status.toUpperCase()]??'Unknown status'):undefined}/></dd></div>
   <div><dt className="text-xs">{text('Contrôles internes','Internal checks')}</dt><dd>{detail.internalChecksComplete===true?text('Validés','Approved'):detail.policyConfigured&&detail.internalChecksComplete===false?text('À compléter','Pending'):text('Non vérifiés','Not verified')}</dd></div>
   <div><dt className="text-xs">{text('Contrôles requis','Required checks')}</dt><dd>{detail.required_levels?.map(level=>english?(deliveryLevelsEn[level]??'Check'):levelLabel(level)).join(' · ')||text('Non configurés','Not configured')}</dd></div>
   <div><dt className="text-xs">{text('Séparation des responsabilités','Separation of duties')}</dt><dd>{detail.policyConfigured?detail.segregated?text('Contrôle croisé par une autre personne','Independent review by another person'):text('Selon politique configurée','According to the configured policy'):text('À configurer','Configuration required')}</dd></div>
   <div><dt className="text-xs">{text('Décision client','Client decision')}</dt><dd>{decisionLabel(detail.acceptance_decision)}{detail.accepted_date&&` · ${formatP6Date(detail.accepted_date,{locale:english?'en':'fr'})}`}</dd></div>
   {detail.approver_name&&<div><dt className="text-xs">{text('Décideur client','Client decision maker')}</dt><dd>{detail.approver_name}</dd></div>}
   {detail.acceptance_comment&&<div><dt className="text-xs">{text('Commentaire / réserves','Comments / reservations')}</dt><dd className="whitespace-pre-wrap break-words">{detail.acceptance_comment}</dd></div>}
   {detail.rejection_reason&&<div><dt className="text-xs">{text('Motif de rejet','Rejection reason')}</dt><dd>{detail.rejection_reason}</dd></div>}
  </dl>
  <p className="mt-4 text-sm">{text('Chaque contrôle requis doit disposer d’une décision GO dans sa revue courante. Une nouvelle revue rend la diffusion indisponible jusqu’à validation.','Each required check needs a GO decision in its current review. A new review makes delivery unavailable until approval.')}</p>
 </P6Drawer>}
 {configure&&<P6Drawer title="Configurer les contrôles du livrable" onClose={()=>setConfigure(null)}><P6BusinessForm dirty={Boolean(producer||manager||quality||reason)} valid={Boolean(producers.some(p=>p.id===producer)&&reason.trim())} onCancel={()=>setConfigure(null)} onSave={async()=>{await command('DELIVERY_POLICY',configure.id,{producerId:producer,requiredLevels:['SELF_CHECK','CROSS_CHECK',...(manager?['MANAGER_APPROVAL']:[]),...(quality?['QUALITY_APPROVAL']:[])],segregated:true},reason);setConfigure(null);}}>
 <p className="text-sm">L’auto-contrôle et le contrôle croisé indépendant sont requis. La politique publiée est figée pour conserver la traçabilité.</p>
 <label className="block text-sm">Producteur du livrable <span className="text-rose-600 dark:text-rose-400">*</span><select required value={producer} onChange={e=>setProducer(e.target.value)} className={input}><option value="">Choisir un compte actif de cette organisation</option>{producers.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={manager} onChange={e=>setManager(e.target.checked)}/>Approbation responsable requise</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={quality} onChange={e=>setQuality(e.target.checked)}/>Approbation qualité requise</label>
 <label className="block text-sm">Motif <span className="text-rose-600 dark:text-rose-400">*</span><input required value={reason} onChange={e=>setReason(e.target.value)} className={input}/><span className="text-xs">Conservé dans l’audit.</span></label>
 </P6BusinessForm></P6Drawer>}
 {send&&<P6Drawer title="Constater la transmission au client" onClose={()=>setSend(null)}><P6BusinessForm dirty={Boolean(reason||evidence)} valid={Boolean(reason.trim()&&evidence.trim())} onCancel={()=>setSend(null)} onSave={async()=>{await command('SEND_DELIVERABLE',send.id,{evidenceReference:evidence.trim()},reason);setSend(null);}}><p className="text-sm">Enregistrez uniquement une transmission réellement effectuée de {send.reference}. Aucun envoi électronique n’est réalisé par cette action. Le serveur recontrôle toutes les validations internes.</p><label className="block text-sm">Référence de la preuve <span className="text-rose-600 dark:text-rose-400">*</span><input required value={evidence} onChange={e=>setEvidence(e.target.value)} className={input}/></label><label className="block text-sm">Motif <span className="text-rose-600 dark:text-rose-400">*</span><input required value={reason} onChange={e=>setReason(e.target.value)} className={input}/></label></P6BusinessForm></P6Drawer>}
 {client&&<P6Drawer title="Constater la décision client" onClose={()=>setClient(null)}><P6BusinessForm dirty={Boolean(reason||evidence||approver||comment||rejection)} valid={Boolean(reason.trim()&&evidence.trim()&&approver.trim()&&decidedOn&&decidedOn<=new Date().toISOString().slice(0,10)&&(decision==='accepted'||rejection.trim()))} onCancel={()=>setClient(null)} onSave={async()=>{await command('RECORD_DELIVERABLE_DECISION',client.id,{decision,decidedOn,approverName:approver.trim(),evidenceReference:evidence.trim(),comment:comment.trim(),rejectionReason:decision==='rejected'?rejection.trim():''},reason);setClient(null);}}>
 <p className="text-sm">Enregistrez une décision effectivement reçue pour {client.reference}. Aucun accord client n’est généré ou signé par cette action. La décision et sa preuve seront figées et auditées ; un rejet n’autorise pas la clôture.</p>
 <label className="block text-sm">Décision <span className="text-rose-600 dark:text-rose-400">*</span><select className={input} value={decision} onChange={e=>setDecision(e.target.value)}><option value="accepted">Accepté par le client</option><option value="rejected">Refusé par le client</option></select></label>
 <label className="block text-sm">Date de décision <span className="text-rose-600 dark:text-rose-400">*</span><P6DateInput aria-label="Date de décision client" required className={input} value={decidedOn} max={new Date().toISOString().slice(0,10)} onValueChange={setDecidedOn}/></label>
 <label className="block text-sm">Décideur client <span className="text-rose-600 dark:text-rose-400">*</span><input required maxLength={160} className={input} value={approver} onChange={e=>setApprover(e.target.value)}/></label>
 <label className="block text-sm">Référence de la preuve <span className="text-rose-600 dark:text-rose-400">*</span><input required maxLength={2000} className={input} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label>
 {decision==='rejected'&&<label className="block text-sm">Motif de rejet <span className="text-rose-600 dark:text-rose-400">*</span><textarea required maxLength={2000} className={input} value={rejection} onChange={e=>setRejection(e.target.value)}/></label>}
 <label className="block text-sm">Commentaire<textarea maxLength={2000} className={input} value={comment} onChange={e=>setComment(e.target.value)}/></label>
 <label className="block text-sm">Motif <span className="text-rose-600 dark:text-rose-400">*</span><input required maxLength={2000} className={input} value={reason} onChange={e=>setReason(e.target.value)}/><span className="text-xs">Conservé dans l’audit.</span></label>
 </P6BusinessForm></P6Drawer>}
 </section>;
}
