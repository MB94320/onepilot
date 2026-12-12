'use client';
import {riskScore} from '@/lib/business/taxonomies';
import {useState} from 'react';
import Link from 'next/link';
import {useQuery} from '@tanstack/react-query';
import {goldenInputClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {formatP6Date,formatP6Number,formatP6Percent} from '@/lib/p6-ui/formatters';
import {validateAvvPayload,type AvvOperation} from '@/lib/business/avv';
import type {AvvStaffingForecast} from '@/lib/business/avvStaffingForecast';
import {avvStaffingNeedHref,datedAvvStaffingNeed} from '@/lib/business/avvDatedStaffingNeed';
import {P6Accordion,P6Button,P6CoverageNotice,P6Drawer,P6EmptyState} from './P6Primitives';
import {P6DataTable} from './P6DataTable';
import {P6DateInput} from './P6DateInput';
import {P6BusinessForm} from './P6BusinessForm';
import {useP6Tenant} from './P6TenantContext';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {avvProjectHref,commerceOpportunityHref,commercePartyHref,commerceRecordId} from '@/lib/business/commerceContinuity';
import {avvDossierCopy,avvDossierSaveMessage} from '@/lib/business/avvDossierCopy';
import {CommerceExportPolicy} from '@/components/commerce/CommerceExportPolicy';
import {requestCommerceExportAuthority} from '@/lib/business/commerceExportAuthority';
import {avvCommercialDocumentHref,avvCommercialDocumentsSource} from '@/lib/business/avvCommercialDocuments';
import {commercialDocumentStatus} from './p6CommercialDocumentsCopy';
type Base={id:string;revision:number};
type Requirement=Base&{code:string;title:string;description:string;acceptance_criteria:string;source_reference:string};
type Risk=Base&{code:string;title:string;description:string;probability:number;impact:number;mitigation_plan:string;review_date:string|null};
type Need=Base&{skill_id:string;skill_name:string;required_level:number;minimum_people:number;planned_hours:number;justification:string;planned_start_date?:string|null;planned_end_date?:string|null};
type Detail={opportunity:{id:string;reference:string;title:string};commercialSource?:unknown;staffingForecast?:AvvStaffingForecast;canWrite:boolean;needPeriodV1?:boolean;linkedProjectId:string|null;linkedPartyId:string|null;requirements:Requirement[];risks:Risk[];needs:Need[];skills:{id:string;label:string}[]};
type Editor={operation:AvvOperation;id?:string;revision?:number;initial:Record<string,string>};
const input=goldenInputClassName;

export function P6AvvDossier({orgId,opportunityId,command,onClose,returnsToOpportunity}:{orgId:string;opportunityId:string;onClose:()=>void;returnsToOpportunity?:boolean;command:(operation:string,targetId:string|null,payload:Record<string,unknown>,reason:string)=>Promise<unknown>}){
 const {active,allowedModules,loading,switching,error}=useP6Tenant();
 const language=useP6SelectorLanguage(),copy=avvDossierCopy(language),locale=language==='EN'?'en':'fr';
 const tenantActive=Boolean(active&&(active.id===orgId||active.slug===orgId)&&!loading&&!switching&&!error&&allowedModules.includes('commerce'));
 const requestedId=commerceRecordId(opportunityId);
 const [editor,setEditor]=useState<Editor|null>(null),[fields,setFields]=useState<Record<string,string>>({}),[reason,setReason]=useState('');
 const query=useQuery<Detail>({queryKey:['p6-avv',orgId,requestedId],enabled:tenantActive&&requestedId!==null,retry:false,staleTime:0,gcTime:0,queryFn:async({signal})=>{
  const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?module=commerce&avvOpportunity=${encodeURIComponent(requestedId??'')}&avvDocuments=1`,{signal,cache:'no-store',credentials:'same-origin'});
  if(response.status===403||response.status===404)throw Error('AVV_OUT_OF_SCOPE');
  if(!response.ok)throw Error('AVV_SOURCE_UNAVAILABLE');
  const data=await response.json();
  if(commerceRecordId(data?.opportunity?.id)!==requestedId)throw Error('AVV_SOURCE_UNAVAILABLE');
  return data;
 }});
 const data=tenantActive&&query.isSuccess&&!query.isFetching&&!query.isPlaceholderData?query.data:null;
 const documents=data&&active&&requestedId&&query.isFetchedAfterMount?avvCommercialDocumentsSource(data.commercialSource,active.id,requestedId):null;
 const forecast=data?.staffingForecast;
 const forecastByNeed=forecast?.status==='ready'?new Map(forecast.rows.map(row=>[row.id,row.weightedHours])):null;
 const exportAuthority=useQuery({queryKey:['commerce-avv-export',orgId],enabled:Boolean(data),retry:false,queryFn:async()=>{
  await requestCommerceExportAuthority(orgId);
  return true;
 }});
 const canExport=Boolean(data)&&exportAuthority.isSuccess&&!exportAuthority.isFetching&&exportAuthority.data===true;
 function open(operation:AvvOperation,row?:Requirement|Risk|Need){
  const initial:Record<string,string>=operation==='SAVE_AVV_REQUIREMENT'?{title:'',description:'',acceptanceCriteria:'',sourceReference:''}:operation==='SAVE_AVV_RISK'?{title:'',description:'',probability:'2',impact:'2',mitigationPlan:'',reviewDate:''}:{skillId:'',requiredLevel:'2',minimumPeople:'1',plannedHours:'',justification:''};
  if(row&&'acceptance_criteria' in row)Object.assign(initial,{title:row.title,description:row.description,acceptanceCriteria:row.acceptance_criteria,sourceReference:row.source_reference});
  if(row&&'mitigation_plan' in row)Object.assign(initial,{title:row.title,description:row.description,probability:String(row.probability),impact:String(row.impact),mitigationPlan:row.mitigation_plan,reviewDate:row.review_date??''});
  if(row&&'skill_name' in row)Object.assign(initial,{skillId:row.skill_id,requiredLevel:String(row.required_level),minimumPeople:String(row.minimum_people),plannedHours:String(row.planned_hours),justification:row.justification??''});
  if(operation==='SAVE_AVV_SKILL_NEED'&&data?.needPeriodV1){
   const need=row&&'skill_name' in row?row:null;
   initial.plannedStartDate=need?.planned_start_date??'';
   initial.plannedEndDate=need?.planned_end_date??'';
  }
  setEditor({operation,id:row?.id,revision:row?.revision,initial});setFields(initial);setReason('');
 }
 function payload(){
  const value:Record<string,unknown>={...fields,...(editor?.id?{id:editor.id,revision:editor.revision}:{})};
  for(const key of ['probability','impact','requiredLevel','minimumPeople','plannedHours'])if(key in value)value[key]=Number(value[key]);
  if(!data?.needPeriodV1||(
   editor?.initial.plannedStartDate===fields.plannedStartDate&&editor?.initial.plannedEndDate===fields.plannedEndDate
  )){
   delete value.plannedStartDate;
   delete value.plannedEndDate;
  }
  return value;
 }
 const dirty=Boolean(editor)&&(JSON.stringify(fields)!==JSON.stringify(editor?.initial)||Boolean(reason.trim()));
 const opportunityHref=tenantActive&&!returnsToOpportunity?commerceOpportunityHref(orgId,data?.opportunity.id):null;
 const linkedProjectHref=avvProjectHref(orgId,data?.linkedProjectId,active,allowedModules);
 const linkedPartyHref=tenantActive?commercePartyHref(orgId,data?.linkedPartyId):null;
 let valid=false;if(editor&&reason.trim()&&data?.canWrite){try{validateAvvPayload(editor.operation,payload());valid=true;}catch{/* Keep invalid drafts editable; server remains authoritative. */}}
 function text(key:string,label:string,required=false){return <label className="block text-sm">{label}{required?' *':''}<textarea aria-label={label+(required?' *':'')} required={required} rows={key==='title'?1:3} maxLength={5000} className={`${input} mt-1`} value={fields[key]??''} onChange={event=>setFields(current=>({...current,[key]:event.target.value}))}/></label>;}
 return <P6Drawer title={editor?`${editor.id?copy.edit:copy.create} · ${copy.operation[editor.operation]}`:copy.title} subtitle={data?.opportunity.reference} onClose={onClose} actions={returnsToOpportunity&&!editor?<P6Button onClick={onClose}>{copy.backToOpportunity}</P6Button>:undefined} maxWidthClassName="max-w-4xl">
  {loading||switching?<p role="status">{copy.loading}</p>:!tenantActive||!requestedId?<P6EmptyState title={copy.unavailable} description={copy.accessError}/>:query.isError?<P6EmptyState title={copy.unavailable}
    description={query.error.message==='AVV_OUT_OF_SCOPE'?copy.accessError:copy.readError}
    action={query.error.message!=='AVV_OUT_OF_SCOPE'&&<P6Button onClick={()=>void query.refetch()}>{copy.retry}</P6Button>}/>
    :editor?<P6BusinessForm submitLabel={copy.save} dirty={dirty} valid={valid} onCancel={()=>setEditor(null)} onSave={async()=>{
   try{await command(editor.operation,opportunityId,payload(),reason);}catch(error){throw Error(avvDossierSaveMessage(copy,error));}
   await query.refetch();setEditor(null);setReason('');
  }}>
   {editor.operation!=='SAVE_AVV_SKILL_NEED'?<>{text('title',copy.titleField,true)}{text('description',copy.description)}{editor.operation==='SAVE_AVV_REQUIREMENT'?<>{text('acceptanceCriteria',copy.acceptance,true)}{text('sourceReference',copy.source,true)}</>:<>{(['probability','impact'] as const).map(key=><label key={key} className="block text-sm">{copy[key]} *<select className={`${input} mt-1`} value={fields[key]} onChange={event=>setFields(current=>({...current,[key]:event.target.value}))}>{[1,2,3,4].map(value=><option key={value} value={value}>{value} / 4</option>)}</select></label>)}{text('mitigationPlan',copy.mitigation,true)}<label className="block text-sm">{copy.reviewDate}<P6DateInput aria-label={copy.reviewDate} value={fields.reviewDate??''} onValueChange={value=>setFields(current=>({...current,reviewDate:value}))}/></label></>}</>:<>
    <label className="block text-sm">{copy.skill} *<select required className={`${input} mt-1`} value={fields.skillId} onChange={event=>setFields(current=>({...current,skillId:event.target.value}))}><option value="">{copy.chooseSkill}</option>{data?.skills.map(skill=><option key={skill.id} value={skill.id}>{skill.label}</option>)}</select></label>
    <label className="block text-sm">{copy.requiredLevel} *<select className={`${input} mt-1`} value={fields.requiredLevel} onChange={event=>setFields(current=>({...current,requiredLevel:event.target.value}))}>{[0,1,2,3,4].map(value=><option key={value} value={value}>{value} / 4</option>)}</select></label>
    <label className="block text-sm">{copy.people} *<input type="number" min={1} max={1000} step={1} className={`${input} mt-1`} value={fields.minimumPeople} onChange={event=>setFields(current=>({...current,minimumPeople:event.target.value}))}/></label>
    <label className="block text-sm">{copy.hours} *<input type="number" min={0.01} step="0.01" className={`${input} mt-1`} value={fields.plannedHours} onChange={event=>setFields(current=>({...current,plannedHours:event.target.value}))}/></label>
    {data?.needPeriodV1&&<fieldset className="space-y-2">
     <legend className="text-sm font-medium">{copy.needPeriod.title}</legend>
     <p className="text-xs text-slate-600 dark:text-slate-300">{copy.needPeriod.help}</p>
     <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm">{copy.needPeriod.start}<P6DateInput aria-label={copy.needPeriod.start}
       max={fields.plannedEndDate||undefined} value={fields.plannedStartDate??''}
       onValueChange={value=>setFields(current=>({...current,plannedStartDate:value}))}/></label>
      <label className="block text-sm">{copy.needPeriod.end}<P6DateInput aria-label={copy.needPeriod.end}
       min={fields.plannedStartDate||undefined} value={fields.plannedEndDate??''}
       onValueChange={value=>setFields(current=>({...current,plannedEndDate:value}))}/></label>
     </div>
    </fieldset>}
    {text('justification',copy.justification)}
   </>}
   <label className="block text-sm">{copy.reason} *<input required maxLength={2000} className={`${input} mt-1`} value={reason} onChange={event=>setReason(event.target.value)}/></label>
  </P6BusinessForm>:!data?<p role="status">{copy.loading}</p>:<CommerceExportPolicy orgId={orgId} allowed={canExport}>
   <p className="mb-3 text-sm">{data.opportunity.title}. {copy.continuity}</p>
   {!data.canWrite&&<p role="note" className="mb-3 text-sm">{copy.readOnly}</p>}
   {(opportunityHref||linkedPartyHref||linkedProjectHref)&&<nav aria-label={copy.related} className="flex flex-wrap gap-2">
    {opportunityHref&&<Link className={goldenSecondaryButtonClassName} href={opportunityHref} prefetch={false}>{copy.openOpportunity}</Link>}
    {linkedPartyHref&&<Link className={goldenSecondaryButtonClassName} href={linkedPartyHref} prefetch={false}>{copy.party}</Link>}
    {linkedProjectHref&&<Link className={goldenSecondaryButtonClassName} href={linkedProjectHref}>{copy.project}</Link>}
   </nav>}
   <P6Accordion title={copy.documents.title} defaultOpen>
    {documents===null?<P6CoverageNotice title={copy.documents.unavailable} tone="warning" action={<P6Button onClick={()=>void query.refetch()}>{copy.retry}</P6Button>}>
      {copy.documents.unavailableDetail}
    </P6CoverageNotice>:<P6DataTable label={copy.documents.title} rows={documents} canCopy={false} canExport={false}
      emptyTitle={copy.documents.empty} emptyDescription={copy.documents.emptyDetail} columns={[
        {key:'reference',label:copy.reference,value:row=>row.reference,render:row=>{
          const href=avvCommercialDocumentHref(orgId,row);
          const reference=row.reference||copy.documents.noReference;
          return href?<Link className={goldenSecondaryButtonClassName} prefetch={false} href={href} aria-label={`${copy.documents[row.type==='quote'?'openCosting':'openOrder']} · ${reference}`}>{reference}</Link>:reference;
        }},
        {key:'title',label:copy.titleField,value:row=>row.title},
        {key:'kind',label:copy.documents.type,value:row=>copy.documents[row.type]},
        {key:'status',label:copy.documents.status,value:row=>commercialDocumentStatus(row.status,language)},
      ]}/>}
   </P6Accordion>
   <P6Accordion title={copy.requirementList} defaultOpen>
    {data.canWrite&&<P6Button onClick={()=>open('SAVE_AVV_REQUIREMENT')}>{copy.add.SAVE_AVV_REQUIREMENT}</P6Button>}
    <P6DataTable label={copy.requirementList} rows={data.requirements} canCopy={canExport} canExport={canExport} emptyTitle={copy.noRequirement} columns={[{key:'code',label:copy.reference,value:row=>row.code},{key:'title',label:copy.operation.SAVE_AVV_REQUIREMENT,value:row=>row.title},{key:'acceptance',label:copy.acceptance,value:row=>row.acceptance_criteria},{key:'source',label:copy.source,value:row=>row.source_reference}]} actions={data.canWrite?row=><P6Button onClick={()=>open('SAVE_AVV_REQUIREMENT',row)}>{copy.edit}</P6Button>:undefined}/>
   </P6Accordion>
   <P6Accordion title={copy.riskList} defaultOpen>
    {data.canWrite&&<P6Button onClick={()=>open('SAVE_AVV_RISK')}>{copy.add.SAVE_AVV_RISK}</P6Button>}
    <P6DataTable label={copy.riskList} rows={data.risks} canCopy={canExport} canExport={canExport} emptyTitle={copy.noRisk} columns={[{key:'code',label:copy.reference,value:row=>row.code},{key:'title',label:copy.operation.SAVE_AVV_RISK,value:row=>row.title},{key:'score',label:copy.exposure,value:row=>{const score=riskScore(row.probability,row.impact);return score===null?null:`${score} / 16`;}},{key:'treatment',label:copy.mitigation,value:row=>row.mitigation_plan},{key:'review',label:copy.reviewDate,value:row=>formatP6Date(row.review_date,{locale})}]} actions={data.canWrite?row=><P6Button onClick={()=>open('SAVE_AVV_RISK',row)}>{copy.edit}</P6Button>:undefined}/>
   </P6Accordion>
   <P6Accordion title={copy.skillList} defaultOpen>
    {forecast&&data.needs.length>0&&<p className="mb-2 text-sm">{forecast.status==='ready'
     ?copy.staffingForecast.probability(formatP6Percent(forecast.probability,{locale}))
     :copy.staffingForecast[forecast.status]}</p>}
    {data.canWrite&&<P6Button onClick={()=>open('SAVE_AVV_SKILL_NEED')}>{copy.add.SAVE_AVV_SKILL_NEED}</P6Button>}
    <P6DataTable label={copy.skillList} rows={data.needs} canCopy={canExport} canExport={canExport} emptyTitle={copy.noSkill} columns={[{key:'skill',label:copy.skill,value:row=>row.skill_name},{key:'level',label:copy.requiredLevel,value:row=>`${row.required_level} / 4`},{key:'people',label:copy.people,value:row=>row.minimum_people},{key:'load',label:copy.hours,value:row=>row.planned_hours,render:row=>formatP6Number(row.planned_hours,{locale,precision:2})},
      ...(data.needPeriodV1?[{key:'plannedStart',label:copy.needPeriod.start,value:(row:Need)=>row.planned_start_date??null,render:(row:Need)=>formatP6Date(row.planned_start_date,{locale})},
       {key:'plannedEnd',label:copy.needPeriod.end,value:(row:Need)=>row.planned_end_date??null,render:(row:Need)=>formatP6Date(row.planned_end_date,{locale})}]:[]),
      ...(forecastByNeed?[{key:'weightedHours',label:copy.staffingForecast.hours,value:(row:Need)=>forecastByNeed.get(row.id)??null,
       render:(row:Need)=>{
        const value=forecastByNeed.get(row.id);
        const need=allowedModules.includes('resources')?datedAvvStaffingNeed(row,value):null;
        const href=need?avvStaffingNeedHref(orgId,data.opportunity.id,need):null;
        return <span className="flex flex-wrap items-baseline gap-2">{formatP6Number(value??null,{locale,precision:2})}
         {href&&<Link href={href} prefetch={false} className="text-sm underline underline-offset-2">{language==='EN'?'View in Staffing':'Voir dans Staffing'}</Link>}</span>;
       }}]:[])]} actions={data.canWrite?row=><P6Button onClick={()=>open('SAVE_AVV_SKILL_NEED',row)}>{copy.edit}</P6Button>:undefined}/>
   </P6Accordion>
  </CommerceExportPolicy>}
 </P6Drawer>;
}
