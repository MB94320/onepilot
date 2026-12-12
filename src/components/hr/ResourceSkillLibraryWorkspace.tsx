'use client';
import {useState} from 'react';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {P6ActionMenu,P6Button,P6Drawer,P6EmptyState,P6PropertyGrid,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {goldenDatasetSelectClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {resourceSkillCatalogStatus,type ResourceSkillCatalogRecord} from '@/lib/hr/resourceSkillCatalog';
import {staffingNeedSkillReturnHref,staffingSkillNeedsHref,staffingSkillProjectContext} from '@/lib/hr/staffingSkillNavigation';
import {resource360SkillsDefaults,resource360SkillsReturnHref} from '@/lib/hr/resource360SkillsNavigation';
import {staffingRecordId} from '@/lib/hr/staffingRecordNavigation';
import type {ResourceSkillMatrixAssessment,ResourceSkillNeed,ResourceSkillNeedLink} from '@/lib/hr/resourceSkillMatrixPresentation';
import {ResourceDataTable} from './ResourceDataTable';
import {ResourceSkillMatrix} from './ResourceSkillMatrix';
import {ResourceSkillAssessmentWorkspace} from './ResourceSkillAssessmentWorkspace';
import {ResourceSkillCatalogEditor} from './ResourceSkillCatalogEditor';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {useResourceCapabilities} from './ResourceCapabilities';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {getHrSkillsCopy,hrSkillCatalogStatusLabel,hrSkillCriticalityLabel} from './HrSkillsCopy';

type Person=Parameters<typeof ResourceSkillMatrix>[0]['people'][number];
export function ResourceSkillLibraryWorkspace({organizationId,catalog,allCatalog,rows,people,needs,links,view,requirementsAvailable,onSaved,onEditingChange,onReturnToRadar,onOpenResource}:{organizationId:string;view:'resource'|'matrix'|'versatility'|'catalog';requirementsAvailable:boolean;catalog:ResourceSkillCatalogRecord[];allCatalog:ResourceSkillCatalogRecord[];rows:ResourceSkillMatrixAssessment[];people:Person[];needs:ResourceSkillNeed[];links:ResourceSkillNeedLink[];onSaved:()=>Promise<void>;onEditingChange?:(editing:boolean)=>void;onReturnToRadar?:()=>void;onOpenResource:(employeeId:string)=>void}){
 const language=useP6SelectorLanguage(),copy=getHrSkillsCopy(language),cap=useResourceCapabilities(),[workspace,setWorkspace]=useWorkspaceQuery({library_status:'active',library_skill:''});
 const {active,allowedModules,loading:tenantLoading,error:tenantError}=useP6Tenant();
 const search=useSearchParams();
 const resourceOriginRequested=view==='resource'&&Object.keys(resource360SkillsDefaults).some(key=>search.has(key));
 const resourceReturnHref=resourceOriginRequested&&cap.canRead&&!tenantLoading&&!tenantError&&active?.id===organizationId&&allowedModules.includes('resources')
  ?resource360SkillsReturnHref(active.slug||active.id,search,people):null;
 const status=['active','inactive','all'].includes(workspace.library_status)?workspace.library_status:'active';
 const skillValues=search.getAll('library_skill');
 const selectedId=skillValues.length===1?staffingRecordId(skillValues[0]):null;
 const selected=selectedId?allCatalog.find(skill=>skill.id===selectedId)??null:null;
 const selectedProject=(view==='matrix'||view==='versatility')?search.get('matrix_project'):view==='resource'?search.get('skill_project'):null;
 const scopedStaffing=selectedProject&&selectedProject!=='all'?selectedProject:null;
 const assessedPerson=view==='resource'?people.find(person=>person.id===search.get('skill_resource')):null;
 const staffingContext=selected&&scopedStaffing&&requirementsAvailable?staffingSkillProjectContext(view,scopedStaffing,selected.id,needs,links,assessedPerson?.id):null;
 const staffingHref=selected&&resourceSkillCatalogStatus(selected)==='active'&&cap.canRead&&!tenantLoading&&!tenantError&&requirementsAvailable&&active?.id===organizationId&&allowedModules.includes('resources')&&(!scopedStaffing||staffingContext)&&
   (view!=='resource'||!search.has('skill_resource')||Boolean(assessedPerson))
  ?staffingSkillNeedsHref(active.slug||active.id,selected.id,staffingContext??undefined,{view:view==='versatility'?'matrix':view,search:new URLSearchParams(search.toString())}):null;
 const needProjectValues=search.getAll('skillNeedProject'),needReturnValues=search.getAll('skillNeedReturn');
 const needReturnHref=selected&&cap.canRead&&requirementsAvailable&&active?.id===organizationId&&allowedModules.includes('resources')&&
   !tenantLoading&&!tenantError&&needProjectValues.length===1&&needReturnValues.length===1
  ?staffingNeedSkillReturnHref(active.slug||active.id,selected.id,needProjectValues[0],needReturnValues[0],needs,links):null;
 const setSelected=(skill:ResourceSkillCatalogRecord|null)=>setWorkspace({library_skill:skill?.id??''});
 const [editor,setEditor]=useState<ResourceSkillCatalogRecord|'new'|null>(null);
 const visible=catalog.filter(skill=>status==='all'||resourceSkillCatalogStatus(skill)===status);
 const statusLabel=(skill:ResourceSkillCatalogRecord)=>hrSkillCatalogStatusLabel(resourceSkillCatalogStatus(skill),language);
 const radarReturn=onReturnToRadar&&<P6Button onClick={onReturnToRadar}>{copy.radarBack}</P6Button>;
 const statusControl=<label className="text-xs text-slate-600 dark:text-slate-300">{copy.filter.label}<select className={goldenDatasetSelectClassName+' ml-2'} aria-label={copy.filter.label} value={status} onChange={e=>setWorkspace({library_status:e.target.value})}><option value="active">{copy.filter.active}</option><option value="inactive">{copy.filter.inactive}</option><option value="all">{copy.filter.all}</option></select></label>;
 return <div className="space-y-3">
  {!selected&&!editor&&radarReturn}
  {skillValues.length>0&&!selected&&<P6EmptyState title={copy.unavailableSkill.title} description={copy.unavailableSkill.description} action={<P6Button onClick={()=>setSelected(null)}>{copy.unavailableSkill.close}</P6Button>}/>}
  {!requirementsAvailable&&view!=='catalog'&&<p role="status" className="text-sm text-slate-600 dark:text-slate-300">{copy.unavailableComparison}</p>}
  {view==='resource'?<ResourceSkillAssessmentWorkspace organizationId={organizationId} resourceOriginRequested={resourceOriginRequested} resourceReturnHref={resourceReturnHref} catalog={catalog.filter(s=>resourceSkillCatalogStatus(s)==='active')} people={people} needs={needs} links={links} onSkill={id=>setSelected(allCatalog.find(skill=>skill.id===id)??null)} onSaved={onSaved} onEditingChange={onEditingChange} requirementsAvailable={requirementsAvailable}/>:(view==='matrix'||view==='versatility')?<div className="space-y-3">{statusControl}<ResourceSkillMatrix key={view} initialVersatility={view==='versatility'} organizationId={organizationId} catalog={visible} assessments={rows} people={people} needs={needs} links={links} requirementsAvailable={requirementsAvailable} onSkill={id=>setSelected(allCatalog.find(skill=>skill.id===id)??null)} onResource={onOpenResource}/></div>:<ResourceDataTable<ResourceSkillCatalogRecord>
   label={copy.catalog.title} rows={visible} contextKey="rh-skill-catalog" onSelect={setSelected} canCopy={cap.canExport} canExport={cap.canExport}
   toolbarActions={cap.canWrite?<P6Button onClick={()=>setEditor('new')}>{copy.catalog.create}</P6Button>:undefined}
   filters={statusControl} filtersActive={status!=='active'} onResetFilters={()=>setWorkspace({library_status:'active'})} legend={copy.catalog.legend}
   columns={[
    {key:'code',label:copy.catalog.code,value:s=>s.code??null,filter:{kind:'text'}},
    {key:'name',label:copy.catalog.skill,value:s=>s.name,filter:{kind:'text'}},
    {key:'family',label:copy.catalog.chapter,value:s=>s.family??null,filter:{kind:'text'}},
    {key:'category',label:copy.catalog.subchapter,value:s=>s.category??null,filter:{kind:'text'}},
    {key:'status',label:copy.catalog.status,value:statusLabel,render:s=><P6SemanticBadge label={statusLabel(s)} tone={resourceSkillCatalogStatus(s)==='active'?'success':'neutral'}/>},
    {key:'criticality',label:copy.catalog.criticality,value:s=>hrSkillCriticalityLabel(s.criticality,language)},
    {key:'description',label:copy.catalog.description,value:s=>s.description??null,secondary:true},
    ...[0,1,2,3,4].map(level=>({key:'expectation-'+level,label:`${copy.catalog.expectation} N${level}`,value:(s:ResourceSkillCatalogRecord)=>s.level_expectations?.[String(level)]??null,secondary:true})),
    ...[0,1,2,3,4].map(level=>({key:'evidence-'+level,label:`${copy.catalog.evidence} N${level}`,value:(s:ResourceSkillCatalogRecord)=>s.level_evidence?.[String(level)]??null,secondary:true})),
   ]}
   actions={skill=><P6ActionMenu label={skill.name} onView={()=>setSelected(skill)} onEdit={cap.canWrite?()=>setEditor(skill):undefined}/>}
  />}
  {selected&&<P6Drawer title={selected.name} subtitle={[selected.family,selected.category].filter(Boolean).join(' · ')||copy.drawer.classificationMissing} onClose={()=>setSelected(null)} size="large" expandable footer={radarReturn||needReturnHref||staffingHref||cap.canWrite?<div className="flex flex-wrap justify-end gap-2">{radarReturn}{needReturnHref&&<Link className={goldenSecondaryButtonClassName} href={needReturnHref} prefetch={false}>{copy.drawer.returnToNeed}</Link>}{staffingHref&&<Link className={goldenSecondaryButtonClassName} href={staffingHref} prefetch={false}>{staffingContext?copy.drawer.projectStaffingNeeds:copy.drawer.staffingNeeds}</Link>}{cap.canWrite&&<P6Button onClick={()=>{setEditor(selected);setSelected(null);}}>{copy.drawer.edit}</P6Button>}</div>:undefined}>
   <div className="space-y-4"><P6PropertyGrid items={[{label:copy.catalog.code,value:selected.code},{label:copy.catalog.status,value:statusLabel(selected)},{label:copy.drawer.serverVersion,value:selected.updated_at},{label:copy.drawer.canonicalId,value:selected.id}]}/><p className="text-sm">{selected.description??copy.drawer.descriptionMissing}</p>
    <ResourceDataTable label={copy.drawer.levels} minWidthClassName="min-w-[480px]" rows={[0,1,2,3,4].map(level=>({id:String(level),level:'N'+level,expectation:selected.level_expectations?.[String(level)]??null,evidence:selected.level_evidence?.[String(level)]??null}))} contextKey="rh-skill-definition-levels" columns={[{key:'level',label:copy.drawer.level,value:r=>r.level},{key:'expectation',label:copy.drawer.expectation,value:r=>r.expectation,render:r=><span className="block max-w-80 whitespace-normal break-words">{r.expectation??copy.drawer.notProvided}</span>},{key:'evidence',label:copy.drawer.evidence,value:r=>r.evidence,render:r=><span className="block max-w-80 whitespace-normal break-words">{r.evidence??copy.drawer.notProvidedFeminine}</span>}]}/>
    <ResourceAuditPanel organizationId={organizationId} entityId={selected.id}/>
   </div>
  </P6Drawer>}
  {editor&&<ResourceSkillCatalogEditor key={editor==='new'?'new':editor.id} organizationId={organizationId} row={editor==='new'?undefined:editor} catalog={allCatalog} onClose={()=>setEditor(null)} onSaved={onSaved}/>}
 </div>;
}
