'use client';
import {useState} from 'react';
import {P6Accordion,P6Button,P6Drawer} from './P6Primitives';
import {P6BusinessForm} from './P6BusinessForm';
import {P6DateInput} from './P6DateInput';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {postMortemFields,type OpportunityPostMortem,type PostMortemAction} from '@/lib/business/opportunityPostMortem';
import {qualitySelectOptions} from '@/lib/business/taxonomies';
type ActionDraft={id?:string;title:string;ownerId:string;dueDate:string;priority:string;status:string;progress:number;proof:string;updatedAt?:string};
const draftAction=(action:PostMortemAction):ActionDraft=>({id:action.id,title:action.title,ownerId:action.owner_employee_id??'',dueDate:action.due_date??'',priority:action.priority,status:action.status,progress:action.progress_percent,proof:action.proof_reference??'',updatedAt:action.updated_at});
export function P6OpportunityPostMortem({title,record,actions,owners,canWrite,canWriteActions,onSave,onClose}:{title:string;record:OpportunityPostMortem|null;actions:PostMortemAction[]|null;owners:{id:string;label:string}[];canWrite:boolean;canWriteActions:boolean;onSave:(payload:Record<string,unknown>,reason:string)=>Promise<void>;onClose:()=>void}){
 const [content,setContent]=useState<Record<string,string>>(record?.content??{}),[reason,setReason]=useState(''),[close,setClose]=useState(false);
 const initialActions=(actions??[]).map(draftAction),[drafts,setDrafts]=useState<ActionDraft[]>(initialActions);
 const closed=record?.state==='CLOSED';
 const changedActions=drafts.filter(item=>!item.id||JSON.stringify(item)!==JSON.stringify(initialActions.find(prior=>prior.id===item.id)));
 const dirty=JSON.stringify(content)!==JSON.stringify(record?.content??{})||Boolean(reason)||close||changedActions.length>0;
 const valid=Boolean(reason.trim())&&(!close||['analysis','lessons','capitalization'].every(key=>content[key]?.trim()))&&changedActions.every(item=>item.title.trim()&&owners.some(owner=>owner.id===item.ownerId)&&item.dueDate&&Number.isFinite(item.progress)&&item.progress>=0&&item.progress<=100);
 function updateAction(index:number,key:keyof ActionDraft,value:string|number){setDrafts(items=>items.map((item,i)=>i===index?{...item,[key]:value}:item));}
 return <P6Drawer title="Post-mortem AVV & clôture commerciale" subtitle={title} onClose={onClose}>
  <p className="mb-4 text-sm">Issue et dossier économique conservés. L’analyse est révisée et auditée sur la même opportunité ; les actions utilisent le registre canonique. Aucune commande ni aucun projet n’est créé.</p>
  <p className="mb-4 text-sm">{closed?'Clôture commerciale enregistrée · analyse figée':record?'Analyse en cours':'Analyse à réaliser'}{record?` · Révision ${record.revision}`:''}</p>
  <P6BusinessForm dirty={dirty} valid={valid} disabledReason={!canWrite?'Votre accès permet la consultation uniquement.':undefined} onCancel={onClose} onSave={()=>onSave({postMortem:content,postMortemRevision:record?.revision??0,closePostMortem:closed||close,postMortemActions:changedActions},reason)}>
   {postMortemFields.map(([key,label])=><label key={key} className="block text-sm">{label}{['analysis','lessons','capitalization'].includes(key)?' · requis pour clôturer':''}<textarea rows={key==='analysis'?3:2} className={goldenInputClassName} readOnly={closed||!canWrite} value={content[key]??''} onChange={e=>setContent(prior=>({...prior,[key]:e.target.value}))}/></label>)}
   <P6Accordion title={`Actions canoniques · ${actions===null?'accès non disponible':drafts.length}`}>
    {actions===null?<p className="text-sm">Le droit de lecture Qualité est requis. Une liste non accessible ne signifie pas qu’aucune action existe.</p>:<div className="space-y-4">
     {drafts.map((item,index)=><fieldset key={item.id??`new-${index}`} className="rounded-lg border p-3 [border-color:var(--p6-table-border)]"><legend className="px-1 text-xs">{(actions??[]).find(action=>action.id===item.id)?.code??'Nouvelle action AVV'}</legend><div className="grid min-w-0 gap-3 sm:grid-cols-2">
      <label className="text-sm">Titre *<input className={goldenInputClassName} disabled={!canWriteActions} value={item.title} onChange={e=>updateAction(index,'title',e.target.value)}/></label>
      <label className="text-sm">Responsable *<select className={goldenInputClassName} disabled={!canWriteActions} value={item.ownerId} onChange={e=>updateAction(index,'ownerId',e.target.value)}><option value="">Choisir une ressource autorisée</option>{owners.map(owner=><option key={owner.id} value={owner.id}>{owner.label}</option>)}</select></label>
      <label className="text-sm">Échéance *<P6DateInput disabled={!canWriteActions} value={item.dueDate} onValueChange={value=>updateAction(index,'dueDate',value)}/></label>
      <label className="text-sm">Priorité<select className={goldenInputClassName} disabled={!canWriteActions} value={item.priority} onChange={e=>updateAction(index,'priority',e.target.value)}>{qualitySelectOptions('action_priority',item.priority).map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      <label className="text-sm">Statut<select className={goldenInputClassName} disabled={!canWriteActions} value={item.status} onChange={e=>updateAction(index,'status',e.target.value)}>{qualitySelectOptions('action_status',item.status).map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      <label className="text-sm">Avancement (%)<input type="number" min={0} max={100} className={goldenInputClassName} disabled={!canWriteActions} value={item.progress} onChange={e=>updateAction(index,'progress',Number(e.target.value))}/></label>
      <label className="text-sm sm:col-span-2">Preuve<input className={goldenInputClassName} disabled={!canWriteActions} value={item.proof} onChange={e=>updateAction(index,'proof',e.target.value)}/></label>
     </div>{!item.id&&<P6Button onClick={()=>setDrafts(items=>items.filter((_,i)=>i!==index))}>Retirer la saisie non enregistrée</P6Button>}</fieldset>)}
     {canWriteActions&&!closed&&drafts.length<20&&<P6Button disabled={!owners.length} onClick={()=>setDrafts(items=>[...items,{title:'',ownerId:'',dueDate:'',priority:'normal',status:'open',progress:0,proof:''}])}>Ajouter une action canonique</P6Button>}
     {canWriteActions&&!owners.length&&<p className="text-xs">Aucune ressource autorisée n’est disponible pour affecter une nouvelle action. Le droit Ressources READ est nécessaire pour consulter ce référentiel.</p>}
     {!canWriteActions&&<p className="text-xs">La modification d’une action nécessite le droit Qualité WRITE ; sa clôture validée nécessite APPROVE. Aucun droit n’est ajouté depuis ce formulaire.</p>}
    </div>}
   </P6Accordion>
   {!closed&&canWrite&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={close} onChange={e=>setClose(e.target.checked)}/>Clôturer commercialement après capitalisation. Une action critique non clôturée et prouvée bloque cette décision.</label>}
   {canWrite&&<label className="block text-sm">Motif de l’enregistrement *<input required className={goldenInputClassName} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
  </P6BusinessForm>
 </P6Drawer>;
}
