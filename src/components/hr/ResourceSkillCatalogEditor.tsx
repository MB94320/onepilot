'use client';
import {useRef,useState} from 'react';
import {GoldenFormSection,goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6SemanticBadge} from '@/components/p6/P6Primitives';
import {createClient} from '@/lib/supabase/client';
import {resourceSkillCatalogDraft,resourceSkillCatalogValues,resourceSkillClassification,type ResourceSkillCatalogRecord} from '@/lib/hr/resourceSkillCatalog';
import {ResourceFormShell} from './ResourceFormShell';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {useResourceCapabilities} from './ResourceCapabilities';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {getHrSkillsCopy,hrSkillCatalogError} from './HrSkillsCopy';

export function ResourceSkillCatalogEditor({organizationId,row,catalog,onClose,onSaved}:{organizationId:string;row?:ResourceSkillCatalogRecord;catalog:ResourceSkillCatalogRecord[];onClose:()=>void;onSaved:()=>Promise<void>}){
 const language=useP6SelectorLanguage(),copy=getHrSkillsCopy(language),cap=useResourceCapabilities(),pending=useRef(false);
 const [initial]=useState(()=>resourceSkillCatalogDraft(row)),[id]=useState(()=>row?.id??crypto.randomUUID());
 const [draft,setDraft]=useState(initial),[busy,setBusy]=useState(false),[committed,setCommitted]=useState(false),[error,setError]=useState('');
 const dirty=JSON.stringify(draft)!==JSON.stringify(initial);
 const classifications=[...new Map(catalog.filter(skill=>skill.chapter_code&&skill.subchapter_code).map(skill=>[resourceSkillClassification(skill),skill])).entries()].sort((a,b)=>[a[1].family,a[1].category].join(' ').localeCompare([b[1].family,b[1].category].join(' '),'fr'));
 async function save(){
  if(!cap.canWrite||pending.current||committed)return;
  pending.current=true;setBusy(true);setError('');let confirmed=false;
  try{
   const values=resourceSkillCatalogValues(draft,catalog),db=createClient();
   if(row){
    const {code,...editable}=values;
    if(!row.updated_at||code!==row.code?.trim())throw Error('STALE');
    const result=await db.rpc('p6one_hr_edit_skill_catalog' as never,{p_organization_id:organizationId,p_id:row.id,p_expected_updated_at:row.updated_at,p_values:editable} as never);
    if(result.error)throw Error(result.error.message==='RH_SKILL_CATALOG_STALE'?'STALE':result.error.code==='23505'?'DUPLICATE':'DENIED');
    if(result.data!==row.id)throw Error('STALE');
   }else{
    const result=await db.from('hr_skill_catalog').insert({...values,id,organization_id:organizationId}).select('id').single();
    if(result.error){
     // Recover an uncertain acknowledgement by its own canonical UUID only.
     // Never infer a resource/skill identity from a name or a similar code.
     if(result.error.code==='23505'){
      const existing=await db.from('hr_skill_catalog').select('id').eq('organization_id',organizationId).eq('id',id).maybeSingle();
      if(existing.data){confirmed=true;throw Error('EXISTS');}
     }
     throw Error(result.error.code==='23505'?'DUPLICATE':'DENIED');
    }
   }
   confirmed=true;setCommitted(true);await onSaved();onClose();
  }catch(cause){
   const code=cause instanceof Error?cause.message:'';
   if(confirmed){setCommitted(true);setError(copy.errors.committed);}
   else setError(hrSkillCatalogError(code,language));
  }finally{pending.current=false;setBusy(false);}
 }
 return <ResourceFormShell title={row?copy.editor.editTitle:copy.editor.createTitle} description={copy.editor.description} onClose={onClose} onSubmit={event=>{event.preventDefault();return save();}} dirty={dirty&&!committed} busy={busy} valid={cap.canWrite&&!committed&&!!draft.code.trim()&&!!draft.name.trim()} submitLabel={copy.editor.submit}>
  {error&&<p role="alert" className="rounded-lg border border-rose-200 p-3 text-sm text-rose-700 dark:border-rose-800 dark:text-rose-300">{error}</p>}
  <GoldenFormSection title={copy.editor.identification}>
   <label className="text-xs">{copy.editor.canonicalCode}<input required maxLength={100} className={goldenInputClassName+' mt-1'} value={draft.code} disabled={!!row?.code} onChange={e=>setDraft({...draft,code:e.target.value})}/></label>
   <label className="text-xs">{copy.editor.skill}<input required maxLength={300} className={goldenInputClassName+' mt-1'} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
   <label className="text-xs">{copy.editor.classification}<select className={goldenInputClassName+' mt-1'} value={draft.classification} onChange={e=>setDraft({...draft,classification:e.target.value})}><option value="">{copy.editor.unclassified}</option>{classifications.map(([key,skill])=><option key={key} value={key}>{skill.family} · {skill.category}</option>)}</select></label>
   <label className="text-xs">{copy.editor.criticality}<select className={goldenInputClassName+' mt-1'} value={draft.criticality} onChange={e=>setDraft({...draft,criticality:e.target.value})}><option value="standard">{copy.catalog.standard}</option><option value="important">{copy.catalog.important}</option><option value="critical">{copy.catalog.critical}</option></select></label>
   <label className="text-xs">{copy.editor.status}<select className={goldenInputClassName+' mt-1'} value={String(draft.is_active)} onChange={e=>setDraft({...draft,is_active:e.target.value==='true'})}><option value="true">{copy.catalog.active}</option><option value="false">{copy.catalog.inactive}</option></select></label>
   <label className="text-xs md:col-span-2">{copy.editor.descriptionLabel}<textarea className={goldenInputClassName+' mt-1 min-h-20'} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></label>
  </GoldenFormSection>
  <GoldenFormSection title={copy.editor.definitions} description={copy.editor.definitionsDescription}>
   {[0,1,2,3,4].map(level=><div key={level} className="min-w-0 space-y-2 md:col-span-2"><P6SemanticBadge label={'N'+level} tone="neutral"/><div className="grid gap-3 md:grid-cols-2"><label className="text-xs">{copy.editor.expectation} N{level}<textarea maxLength={4000} className={goldenInputClassName+' mt-1 min-h-20'} value={draft.expectations[String(level)]} onChange={e=>setDraft({...draft,expectations:{...draft.expectations,[String(level)]:e.target.value}})}/></label><label className="text-xs">{copy.editor.evidence} N{level}<textarea maxLength={4000} className={goldenInputClassName+' mt-1 min-h-20'} value={draft.evidence[String(level)]} onChange={e=>setDraft({...draft,evidence:{...draft.evidence,[String(level)]:e.target.value}})}/></label></div></div>)}
  </GoldenFormSection>
  {row&&<details className="text-sm"><summary className="cursor-pointer">{copy.editor.history}</summary><ResourceAuditPanel organizationId={organizationId} entityId={row.id}/></details>}
 </ResourceFormShell>;
}
