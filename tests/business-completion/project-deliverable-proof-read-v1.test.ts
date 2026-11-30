import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {projectDeliverableQualityHref,projectDeliverableReturnHref,projectDetailQuery,projectDetailViewUpdate,readProjectDeliverableSelection,resolveProjectDeliverable} from '../../src/lib/projects/projectDetailNavigation.ts';
import {resolveQualityDeliverable} from '../../src/lib/projects/qualityDeliverableNavigation.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import * as detailNavigation from '../../src/lib/projects/projectDetailNavigation.ts';
import * as qualityNavigation from '../../src/lib/projects/qualityDeliverableNavigation.ts';
import * as readQuality from '../../src/lib/projects/qualityDeliverableRead.ts';
import * as readDecision from '../../src/lib/projects/deliverableReadDecision.ts';

const org='asteria-industries',tenant='11111111-1111-4111-8111-111111111111',project='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
const row={id,project_id:project,organization_id:tenant,name:'Dossier final',code:'LIV-42',status:'delivered',planned_date:'2026-11-01',
 replanned_date:'2026-11-10',actual_delivery_date:'2026-11-11',first_time_right:false,first_time_right_date:'2026-11-11',acceptance_decision:'accepted_with_reserve',
 acceptance_comment:'Preuve : PV-042\nRéserve sur l’annexe',evidence_url:'https://external.invalid/recorded-evidence'};

test('a scoped Project deliverable opens after reload, then returns without losing the project filters',()=>{
 const scope=new URLSearchParams('view=quality&q=dossier&scopeStatus=delivered');
 const opened=new URLSearchParams(projectDetailQuery(scope,{projectDeliverable:id}));
 const selection=readProjectDeliverableSelection(opened);
 assert.deepEqual(selection,{requested:true,id});
 assert.equal(resolveProjectDeliverable(tenant,project,selection.id,[row]),row);
 assert.equal(resolveProjectDeliverable(tenant,project,selection.id,[]),null);
 for(const unrelated of [{...row,organization_id:'another'},{...row,project_id:tenant},{...row,archived_at:'2026-11-12'}]){
  assert.equal(resolveProjectDeliverable(tenant,project,id,[unrelated]),null);
 }
 assert.equal(resolveProjectDeliverable(tenant,project,id,[row,row]),null);
 assert.equal(projectDetailQuery(opened,{projectDeliverable:''}),scope.toString());
 assert.equal(new URLSearchParams(projectDetailQuery(opened,projectDetailViewUpdate('finance'))).has('projectDeliverable'),false);
 opened.append('projectDeliverable',id);
 assert.deepEqual(readProjectDeliverableSelection(opened),{requested:true,id:null});
});

test('the Qualité handoff selects the same current deliverable and preserves the project boundary',()=>{
 const href=projectDeliverableQualityHref(org,row);
 assert.ok(href);
 const url=new URL(href,'http://localhost:3000');
 assert.equal(url.pathname,'/asteria-industries/qualite/livrables');
 assert.equal(url.searchParams.get('view'),'pilotage');
 const selection={recordId:url.searchParams.get('recordId')!,project:url.searchParams.get('projectId')!,recordProjectId:''};
 assert.equal(resolveQualityDeliverable(selection,[row]),row);
 assert.equal(resolveQualityDeliverable(selection,[{...row,project_id:tenant}]),null);
 assert.equal(projectDeliverableQualityHref(org,{...row,archived_at:'2026-11-11'}),null);
 const page=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(page,/qualityDeliverableHref=projectDeliverable&&canReadPlanningDeliverables\?projectDeliverableQualityHref/);
 assert.match(page,/title="Livrables et critères d’acceptation"\s+onView=\{openProjectDeliverable\}/);
});

test('a verified Quality record returns to its exact Project deliverable and its original filters after F5',()=>{
 const href=projectDeliverableQualityHref(org,row,new URLSearchParams('view=quality&q=dossier&scopeStatus=delivered&scopeFrom=2026-11-01&scopeTo=2026-11-30&returnTo=https%3A%2F%2Fexample.invalid'));
 assert.ok(href);
 const quality=new URL(href,'http://localhost:3000');
 const back=projectDeliverableReturnHref(org,tenant,row,{id:project},quality.searchParams);
 assert.ok(back);
 const destination=new URL(back,'http://localhost:3000');
 assert.equal(destination.pathname,'/asteria-industries/projects/'+project);
 assert.deepEqual(Object.fromEntries(destination.searchParams),{view:'quality',projectDeliverable:id,q:'dossier',scopeStatus:'delivered',scopeFrom:'2026-11-01',scopeTo:'2026-11-30'});
 assert.equal(resolveProjectDeliverable(tenant,project,readProjectDeliverableSelection(destination.searchParams).id,[row]),row);
 assert.equal(projectDeliverableReturnHref(org,tenant,row,undefined,quality.searchParams),null);
 assert.equal(projectDeliverableReturnHref(org,tenant,row,{id:tenant},quality.searchParams),null);
 assert.equal(projectDeliverableReturnHref(org,'wrong-tenant',row,{id:project},quality.searchParams),null);
 assert.equal(projectDeliverableReturnHref(org,tenant,{...row,archived_at:'2026-11-11'},{id:project},quality.searchParams),null);
 const historic=new URL(projectDeliverableQualityHref(org,row)!,'http://localhost:3000');
 assert.equal(projectDeliverableReturnHref(org,tenant,row,{id:project},historic.searchParams),null);
 for(const key of ['recordId','projectId','sourceProjectDeliverable']){
  const duplicate=new URLSearchParams(quality.searchParams);
  duplicate.append(key,duplicate.get(key)!);
  assert.equal(projectDeliverableReturnHref(org,tenant,row,{id:project},duplicate),null);
 }
 const changedProject=new URLSearchParams(quality.searchParams);
 changedProject.set('recordProjectId',tenant);
 assert.equal(projectDeliverableReturnHref(org,tenant,row,{id:project},changedProject),null);
 const duplicateScope=new URLSearchParams(quality.searchParams);
 duplicateScope.append('sourceProjectDeliverableScope','q=foreign');
 const bare=projectDeliverableReturnHref(org,tenant,row,{id:project},duplicateScope);
 assert.ok(bare);
 assert.equal(new URL(bare,'http://localhost:3000').searchParams.has('q'),false);
 const consumer=readFileSync('src/components/quality/QualityDeliverableContext.tsx','utf8');
 assert.match(consumer,/tenant\.active\?\.id===organizationId/);
 assert.match(consumer,/tenant\.allowedModules\.includes\('projects'\)&&tenant\.allowedModules\.includes\('quality'\)/);
 assert.match(consumer,/record&&canReturnToProject&&!query\.isFetching\?projectDeliverableReturnHref\(orgId,organizationId,record,staffing\?\.project\?\?verifiedProject,searchParams\)/);
 assert.match(consumer,/Back to the Project deliverable/);
});

test('the read drawer separates evidence, first-pass result and client decision in both locales',()=>{
 const source=readFileSync('src/components/projects/ProjectDeliverableReadDrawer.tsx','utf8');
 const require=createRequire(import.meta.url);
 const block=({children,title,footer,actions}:React.PropsWithChildren<{title?:string;footer?:React.ReactNode;actions?:React.ReactNode}>)=>React.createElement('section',null,title,children,footer,actions);
 const exports:Record<string,unknown>={};
 let language='EN';
 const deps:Record<string,unknown>={
  'next/link':{default:({children,href}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
  '@/components/golden/GoldenPage':{goldenSecondaryButtonClassName:''},
  '@/components/p6/P6Primitives':{P6Drawer:block,P6SectionCard:block,P6Button:block,P6PropertyGrid:({items}:{items:{label:string;value:React.ReactNode}[]})=>items.map(item=>React.createElement('div',{key:item.label},item.label,' / ',item.value))},
  '@/components/p6/P6BusinessBadge':{P6RecordStatusBadge:()=>null,P6SemanticBadge:({label}:{label:string})=>React.createElement('span',null,label)},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
  '@/lib/p6-ui/formatters':formatters,
  '@/lib/projects/deliverableReadDecision':readDecision,
  './ProjectDeliverableEvidence':{ProjectDeliverableEvidence:()=>null},
  './ProjectDeliveryInvoiceReview':{ProjectDeliveryInvoiceReview:()=>null},
 };
 new Function('require','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)((name:string)=>deps[name]??require(name),exports);
 const render=(qualityHref:string|null)=>renderToStaticMarkup(React.createElement(exports.ProjectDeliverableReadDrawer as React.ComponentType<Record<string,unknown>>,{row,onClose:()=>{},qualityHref}));
 const en=render(projectDeliverableQualityHref(org,row));
 assert.match(en,/First-pass quality \/ No/);
 assert.match(en,/Accepted with reservations/);
 assert.match(en,/Recorded evidence reference/);
 assert.match(en,/Reference cited in the decision comment \/ <span[^>]+>PV-042/);
 assert.match(en,/Preuve : PV-042\s+Réserve sur l’annexe/);
 assert.match(en,/First-pass assessment date/);
 assert.match(en,/The transmission evidence cannot be verified from this record/);
 assert.match(en,/Open the Quality record/);
 assert.doesNotMatch(en,/href="https:\/\/external\.invalid/);
 language='FR';
 const fr=render(null);
 assert.match(fr,/Conforme au premier passage \/ Non/);
 assert.match(fr,/Accepté avec réserves/);
 assert.doesNotMatch(fr,/Ouvrir la fiche Qualité|Modifier le livrable/);
});

test('Quality shows the same recorded decision and independent first-pass result as Project',()=>{
 const source=readFileSync('src/components/quality/QualityDeliverableContext.tsx','utf8');
 const require=createRequire(import.meta.url);
 const origin=projectDeliverableQualityHref(org,row,new URLSearchParams('view=quality&q=dossier'));
 assert.ok(origin);
 const search=new URL(origin,'https://onepilot.invalid').searchParams;
 let language='FR',record:Record<string,unknown>=row,allowProject=true;
 let controlRead:unknown=undefined;
 const block=({children,title,footer,actions}:React.PropsWithChildren<{title?:string;footer?:React.ReactNode;actions?:React.ReactNode}>)=>React.createElement('section',null,title,children,footer,actions);
 const exports:Record<string,unknown>={};
 const deps:Record<string,unknown>={
  'next/link':{default:({children,href}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
  'next/navigation':{useSearchParams:()=>search},
  '@tanstack/react-query':{useQuery:({queryKey}:{queryKey:string[]})=>({isFetchedAfterMount:true,isFetching:false,error:null,data:queryKey[0]==='quality-deliverable-context'?{record,verifiedProject:{id:project},staffing:null,milestones:null}:queryKey[0]==='quality-deliverable-controls'?controlRead:undefined})},
  '@/components/golden/GoldenPage':{goldenSecondaryButtonClassName:''},
  '@/components/p6/P6Primitives':{P6Drawer:block,P6SectionCard:block,P6CoverageNotice:block,P6Button:block,P6PropertyGrid:({items}:{items:{label:string;value:React.ReactNode}[]})=>items.map(item=>React.createElement('div',{key:item.label},item.label,' / ',item.value))},
  '@/components/p6/P6BusinessBadge':{P6RecordStatusBadge:()=>null,P6SemanticBadge:({label}:{label:string})=>React.createElement('span',null,label)},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
  '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:tenant,slug:org},allowedModules:allowProject?['projects','quality']:['quality']})},
  '@/lib/p6-ui/formatters':formatters,
  '@/lib/projects/projectDetailNavigation':detailNavigation,
  '@/lib/projects/qualityDeliverableNavigation':qualityNavigation,
  '@/lib/projects/deliverableReadDecision':readDecision,
  '@/components/projects/ProjectDeliverableEvidence':{ProjectDeliverableEvidence:()=>null},
  '@/lib/projects/qualityDeliverableRead':readQuality,
  '@/lib/projects/projectRequirementNavigation':{requirementDeliveryOrigin:()=>null,requirementDeliveryReturnHref:()=>null},
  '@/lib/projects/projectFieldReferences':{projectFieldOptions:()=>[]},
 };
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','exports',js)((name:string)=>deps[name]??(name.startsWith('@/')?{}:require(name)),exports);
 const render=()=>renderToStaticMarkup(React.createElement(exports.QualityDeliverableContext as React.ComponentType<Record<string,unknown>>,{
  orgId:org,organizationId:tenant,row:record,initialMode:'view',canWrite:false,projects:[{id:project,name:'Atlas',code:'ATL'}],onClose:()=>{},onSaved:()=>{},
 }));
 const fr=render();
 assert.match(fr,/Accepté avec réserves/);
 assert.match(fr,/Conforme au premier passage \/ Non/);
 assert.match(fr,/Contrôles de diffusion indisponibles/);
 assert.match(fr,/Revenir au livrable Projet/);
 assert.match(fr,/Référence de preuve enregistrée/);
 assert.match(fr,/Référence mentionnée dans le commentaire de décision \/ <span[^>]+>PV-042/);
 assert.match(fr,/Preuve : PV-042\s+Réserve sur l’annexe/);
 assert.match(fr,/La preuve de transmission ne peut pas être vérifiée/);
 assert.doesNotMatch(fr,/href="https:\/\/external\.invalid/);
 language='EN';
 record={...row,acceptance_decision:'rejected',first_time_right:null};
 assert.match(render(),/Client decision \/ <span>Rejected/);
 assert.match(render(),/First-pass quality \/ Not assessed/);
 record={...row,acceptance_decision:null,first_time_right:'true'};
 assert.match(render(),/No decision recorded/);
 assert.match(render(),/First-pass quality \/ Not assessed/);
 record={...row,acceptance_decision:'legacy-review',first_time_right:true};
 controlRead={control:{id,project_id:project,policyConfigured:true,internalChecksComplete:true},offset:50};
 const controlled=render();
 assert.match(controlled,/Internal controls approved/);
 assert.match(controlled,/section=deliveries[^"]+deliveryOrigin=quality/);
 assert.match(controlled,/section=reviews[^"]+deliveryReview=yes[^"]+deliveryOrigin=quality/);
 assert.match(controlled,/Open reviews for this deliverable/);
 allowProject=false;
 assert.doesNotMatch(render(),/Open reviews for this deliverable|Open controls for this deliverable/);
 assert.match(render(),/Legacy decision to review/);
 assert.match(render(),/First-pass quality \/ Yes/);
 assert.doesNotMatch(render(),/Back to the Project deliverable/);
});

test('decision evidence qualification does not promote ambiguous notes or generic references',()=>{
 const ambiguous={acceptance_comment:'Observations\nPreuve : PV-042\nAutre note',actual_delivery_date:'2026-02-30',evidence_url:'file reference'};
 assert.deepEqual(readDecision.deliverableReadDecision({...ambiguous,acceptance_decision:'accepted'},'en').evidence,{
  decisionReference:null,decisionNote:ambiguous.acceptance_comment,recordedReference:'file reference',comment:ambiguous.acceptance_comment,recordedDelivery:false,
 });
 for(const acceptance_decision of [null,'legacy-review']){
  const read=readDecision.deliverableReadDecision({...row,acceptance_decision},'fr');
  assert.equal(read.evidence.decisionReference,null);
  assert.equal(read.evidence.comment,row.acceptance_comment);
  assert.equal(read.evidence.decisionNote,row.acceptance_comment);
 }
 const malformed={...row,acceptance_decision:'accepted',acceptance_comment:'Preuve : un seul paragraphe non structuré'};
 assert.equal(readDecision.deliverableReadDecision(malformed,'fr').evidence.decisionReference,null);
 const explicit={...row,acceptance_decision:'rejected',acceptance_comment:'Preuve : PV-042\r\nRéserve conservée'};
 assert.equal(readDecision.deliverableReadDecision(explicit,'en').evidence.decisionReference,'PV-042');
 assert.equal(readDecision.deliverableReadDecision(explicit,'en').evidence.comment,explicit.acceptance_comment);
 assert.equal(readDecision.deliverableReadDecision(explicit,'en').evidence.decisionNote,'Réserve conservée');
 const withoutNote={...explicit,acceptance_comment:'Preuve : PV-042\n'};
 assert.equal(readDecision.deliverableReadDecision(withoutNote,'en').evidence.decisionNote,null);
 assert.equal(readDecision.deliverableReadDecision(withoutNote,'en').evidence.decisionReference,'PV-042');
 const blankReference={...explicit,acceptance_comment:'Preuve :  \nRéserve conservée'};
 assert.equal(readDecision.deliverableReadDecision(blankReference,'en').evidence.decisionNote,blankReference.acceptance_comment);
});

test('a cockpit delivery opens the canonical drawer and returns in the cockpit with the same filters',()=>{
 const start=new URLSearchParams('view=cockpit&q=dossier&scopeStatus=delivered');
 const opened=new URLSearchParams(projectDetailQuery(start,{projectDeliverable:id}));
 const loaded=new URLSearchParams(opened.toString());
 assert.equal(resolveProjectDeliverable(tenant,project,readProjectDeliverableSelection(loaded).id,[row]),row);
 const href=projectDeliverableQualityHref(org,row,loaded,'cockpit');
 assert.ok(href);
 const quality=new URL(href,'http://localhost:3000');
 const restored=projectDeliverableReturnHref(org,tenant,row,{id:project},new URLSearchParams(quality.search));
 assert.ok(restored);
 const params=new URL(restored,'http://localhost:3000').searchParams;
 assert.deepEqual(Object.fromEntries(params),{view:'cockpit',projectDeliverable:id,q:'dossier',scopeStatus:'delivered'});
 assert.equal(projectDetailQuery(params,{projectDeliverable:''}),start.toString());
 for(const raw of ['view=finance','view=cockpit&view=finance','view=https://other.invalid']){
  quality.searchParams.set('sourceProjectDeliverableScope',raw);
  const untrusted=projectDeliverableReturnHref(org,tenant,row,{id:project},quality.searchParams);
  assert.ok(untrusted);
  assert.equal(new URL(untrusted,'http://localhost:3000').searchParams.get('view'),'quality');
 }
 const page=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(page,/projectDeliverableRequested=\(tab==='quality'\|\|tab==='cockpit'\|\|tab==='planning'\|\|tab==='architecture'\)&&deliverableSelection.requested/);
 assert.match(page,/title="Prochains jalons et livrables"\s+onView=\{row=>row.sourceTable==='project_milestones'\?openPlanningMilestone\(row\):openProjectDeliverable\(row,'cockpit'\)\}/);
 assert.match(page,/projectDeliverableQualityHref\(orgId,projectDeliverable,searchParams,tab==='cockpit'\|\|tab==='planning'\|\|tab==='architecture'\?tab:'quality'\)/);
});
