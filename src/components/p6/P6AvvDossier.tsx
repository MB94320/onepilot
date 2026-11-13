'use client';
import {useState} from 'react';
import Link from 'next/link';
import {useQuery} from '@tanstack/react-query';
import {goldenInputClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {formatP6Date,formatP6Number} from '@/lib/p6-ui/formatters';
import {validateAvvPayload,type AvvOperation} from '@/lib/business/avv';
import {P6Accordion,P6Button,P6Drawer,P6EmptyState} from './P6Primitives';
import {P6DataTable} from './P6DataTable';
import {P6DateInput} from './P6DateInput';
import {P6BusinessForm} from './P6BusinessForm';
import {useP6Tenant} from './P6TenantContext';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {avvProjectHref} from '@/lib/business/commerceContinuity';
type Base={id:string;revision:number};
type Requirement=Base&{code:string;title:string;description:string;acceptance_criteria:string;source_reference:string};
type Risk=Base&{code:string;title:string;description:string;probability:number;impact:number;mitigation_plan:string;review_date:string|null};
type Need=Base&{skill_id:string;skill_name:string;required_level:number;minimum_people:number;planned_hours:number;justification:string};
type Detail={opportunity:{id:string;reference:string;title:string};canWrite:boolean;linkedProjectId:string|null;requirements:Requirement[];risks:Risk[];needs:Need[];skills:{id:string;label:string}[]};
type Editor={operation:AvvOperation;id?:string;revision?:number;initial:Record<string,string>};
const input=goldenInputClassName;
const labels={SAVE_AVV_REQUIREMENT:'Exigence',SAVE_AVV_RISK:'Risque',SAVE_AVV_SKILL_NEED:'Besoin de compétence'};

export function P6AvvDossier({orgId,opportunityId,command,onClose}:{orgId:string;opportunityId:string;onClose:()=>void;command:(operation:string,targetId:string|null,payload:Record<string,unknown>,reason:string)=>Promise<unknown>}){
 const {active,allowedModules}=useP6Tenant();
 const english=useP6SelectorLanguage()==='EN';
 const [editor,setEditor]=useState<Editor|null>(null),[fields,setFields]=useState<Record<string,string>>({}),[reason,setReason]=useState('');
 const query=useQuery<Detail>({queryKey:['p6-avv',orgId,opportunityId],retry:false,queryFn:async({signal})=>{
  const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?module=commerce&avvOpportunity=${encodeURIComponent(opportunityId)}`,{signal,cache:'no-store'});
  const data=await response.json();if(!response.ok)throw Error(data.message);return data;
 }});
 function open(operation:AvvOperation,row?:Requirement|Risk|Need){
  const initial:Record<string,string>=operation==='SAVE_AVV_REQUIREMENT'?{title:'',description:'',acceptanceCriteria:'',sourceReference:''}:operation==='SAVE_AVV_RISK'?{title:'',description:'',probability:'2',impact:'2',mitigationPlan:'',reviewDate:''}:{skillId:'',requiredLevel:'2',minimumPeople:'1',plannedHours:'',justification:''};
  if(row&&'acceptance_criteria' in row)Object.assign(initial,{title:row.title,description:row.description,acceptanceCriteria:row.acceptance_criteria,sourceReference:row.source_reference});
  if(row&&'mitigation_plan' in row)Object.assign(initial,{title:row.title,description:row.description,probability:String(row.probability),impact:String(row.impact),mitigationPlan:row.mitigation_plan,reviewDate:row.review_date??''});
  if(row&&'skill_name' in row)Object.assign(initial,{skillId:row.skill_id,requiredLevel:String(row.required_level),minimumPeople:String(row.minimum_people),plannedHours:String(row.planned_hours),justification:row.justification??''});
  setEditor({operation,id:row?.id,revision:row?.revision,initial});setFields(initial);setReason('');
 }
 function payload(){
  const value:Record<string,unknown>={...fields,...(editor?.id?{id:editor.id,revision:editor.revision}:{})};
  for(const key of ['probability','impact','requiredLevel','minimumPeople','plannedHours'])if(key in value)value[key]=Number(value[key]);
  return value;
 }
 const data=query.data,dirty=Boolean(editor)&&(JSON.stringify(fields)!==JSON.stringify(editor?.initial)||Boolean(reason.trim()));
 const linkedProjectHref=avvProjectHref(orgId,data?.linkedProjectId,active,allowedModules);
 let valid=false;if(editor&&reason.trim()&&data?.canWrite){try{validateAvvPayload(editor.operation,payload());valid=true;}catch{/* Keep invalid drafts editable; server remains authoritative. */}}
 function text(key:string,label:string,required=false){return <label className="block text-sm">{label}{required?' *':''}<textarea aria-label={label+(required?' *':'')} required={required} rows={key==='title'?1:3} maxLength={5000} className={`${input} mt-1`} value={fields[key]??''} onChange={event=>setFields(current=>({...current,[key]:event.target.value}))}/></label>;}
 return <P6Drawer title={editor?`${editor.id?'Modifier':'Créer'} · ${labels[editor.operation]}`:'Dossier AVV · Exigences, risques & compétences'} subtitle={data?.opportunity.reference} onClose={onClose} maxWidthClassName="max-w-4xl">
  {query.isPending?<p role="status">Chargement du dossier AVV…</p>:query.error?<P6EmptyState title="Dossier AVV indisponible" description={query.error.message}/>:editor?<P6BusinessForm dirty={dirty} valid={valid} onCancel={()=>setEditor(null)} onSave={async()=>{await command(editor.operation,opportunityId,payload(),reason);await query.refetch();setEditor(null);setReason('');}}>
   {editor.operation!=='SAVE_AVV_SKILL_NEED'?<>{text('title','Titre',true)}{text('description','Description')}{editor.operation==='SAVE_AVV_REQUIREMENT'?<>{text('acceptanceCriteria','Critère d’acceptation',true)}{text('sourceReference','Source / preuve',true)}</>:<>{(['probability','impact'] as const).map(key=><label key={key} className="block text-sm">{key==='probability'?'Probabilité':'Impact'} *<select className={`${input} mt-1`} value={fields[key]} onChange={event=>setFields(current=>({...current,[key]:event.target.value}))}>{[1,2,3,4].map(value=><option key={value} value={value}>{value} / 4</option>)}</select></label>)}{text('mitigationPlan','Traitement prévu',true)}<label className="block text-sm">Date de revue<P6DateInput aria-label="Date de revue" value={fields.reviewDate??''} onValueChange={value=>setFields(current=>({...current,reviewDate:value}))}/></label></>}</>:<>
    <label className="block text-sm">Compétence canonique *<select className={`${input} mt-1`} value={fields.skillId} onChange={event=>setFields(current=>({...current,skillId:event.target.value}))}><option value="">Choisir une compétence autorisée</option>{data?.skills.map(skill=><option key={skill.id} value={skill.id}>{skill.label}</option>)}</select></label>
    <label className="block text-sm">Niveau requis *<select className={`${input} mt-1`} value={fields.requiredLevel} onChange={event=>setFields(current=>({...current,requiredLevel:event.target.value}))}>{[0,1,2,3,4].map(value=><option key={value} value={value}>{value} / 4</option>)}</select></label>
    <label className="block text-sm">Personnes requises *<input type="number" min={1} max={1000} step={1} className={`${input} mt-1`} value={fields.minimumPeople} onChange={event=>setFields(current=>({...current,minimumPeople:event.target.value}))}/></label>
    <label className="block text-sm">Charge requise (h) *<input type="number" min={0.01} step="0.01" className={`${input} mt-1`} value={fields.plannedHours} onChange={event=>setFields(current=>({...current,plannedHours:event.target.value}))}/></label>
    {text('justification','Justification')}
   </>}
   <label className="block text-sm">Motif *<input required maxLength={2000} className={`${input} mt-1`} value={reason} onChange={event=>setReason(event.target.value)}/></label>
  </P6BusinessForm>:data&&<>
   <p className="mb-3 text-sm">{data.opportunity.title}. Les risques et besoins utilisent les objets canoniques, pas une copie du texte PTF. Le handover conserve leurs identifiants dans le projet.</p>
   {!data.canWrite&&<p role="note" className="mb-3 text-sm">Consultation : droits insuffisants ou dossier AVV déjà décidé. Les objets transmis sont repris dans le projet sans réécriture du dossier approuvé.</p>}
   {linkedProjectHref&&<Link className={goldenSecondaryButtonClassName} href={linkedProjectHref}>{english?'Open linked project':'Ouvrir le projet lié'}</Link>}
   <P6Accordion title="Exigences" defaultOpen>
    {data.canWrite&&<P6Button onClick={()=>open('SAVE_AVV_REQUIREMENT')}>Ajouter une exigence</P6Button>}
    <P6DataTable label="Exigences du dossier" rows={data.requirements} columns={[{key:'code',label:'Référence',value:row=>row.code},{key:'title',label:'Exigence',value:row=>row.title},{key:'acceptance',label:'Acceptation',value:row=>row.acceptance_criteria},{key:'source',label:'Source',value:row=>row.source_reference}]} actions={data.canWrite?row=><P6Button onClick={()=>open('SAVE_AVV_REQUIREMENT',row)}>Modifier</P6Button>:undefined}/>
   </P6Accordion>
   <P6Accordion title="Risques" defaultOpen>
    {data.canWrite&&<P6Button onClick={()=>open('SAVE_AVV_RISK')}>Ajouter un risque</P6Button>}
    <P6DataTable label="Risques du dossier" rows={data.risks} columns={[{key:'code',label:'Référence',value:row=>row.code},{key:'title',label:'Risque',value:row=>row.title},{key:'score',label:'Exposition',value:row=>`${row.probability*row.impact} / 16`},{key:'treatment',label:'Traitement',value:row=>row.mitigation_plan},{key:'review',label:'Revue',value:row=>formatP6Date(row.review_date)}]} actions={data.canWrite?row=><P6Button onClick={()=>open('SAVE_AVV_RISK',row)}>Modifier</P6Button>:undefined}/>
   </P6Accordion>
   <P6Accordion title="Besoins de compétences" defaultOpen>
    {data.canWrite&&<P6Button onClick={()=>open('SAVE_AVV_SKILL_NEED')}>Ajouter un besoin de compétence</P6Button>}
    <P6DataTable label="Besoins du dossier" rows={data.needs} columns={[{key:'skill',label:'Compétence',value:row=>row.skill_name},{key:'level',label:'Niveau',value:row=>`${row.required_level} / 4`},{key:'people',label:'Personnes',value:row=>row.minimum_people},{key:'load',label:'Charge requise',value:row=>`${formatP6Number(row.planned_hours)} h`}]} actions={data.canWrite?row=><P6Button onClick={()=>open('SAVE_AVV_SKILL_NEED',row)}>Modifier</P6Button>:undefined}/>
   </P6Accordion>
  </>}
 </P6Drawer>;
}
