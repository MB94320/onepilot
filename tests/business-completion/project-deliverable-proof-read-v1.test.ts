import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {projectDeliverableQualityHref,projectDetailQuery,projectDetailViewUpdate,readProjectDeliverableSelection,resolveProjectDeliverable} from '../../src/lib/projects/projectDetailNavigation.ts';
import {resolveQualityDeliverable} from '../../src/lib/projects/qualityDeliverableNavigation.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';

const org='asteria-industries',tenant='11111111-1111-4111-8111-111111111111',project='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
const row={id,project_id:project,organization_id:tenant,name:'Dossier final',code:'LIV-42',status:'delivered',planned_date:'2026-11-01',
 replanned_date:'2026-11-10',actual_delivery_date:'2026-11-11',first_time_right:false,acceptance_decision:'accepted_with_reserve',evidence_url:'https://external.invalid/recorded-evidence'};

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
 };
 new Function('require','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)((name:string)=>deps[name]??require(name),exports);
 const render=(qualityHref:string|null)=>renderToStaticMarkup(React.createElement(exports.ProjectDeliverableReadDrawer as React.ComponentType<Record<string,unknown>>,{row,onClose:()=>{},qualityHref}));
 const en=render(projectDeliverableQualityHref(org,row));
 assert.match(en,/First-pass quality \/ No/);
 assert.match(en,/Accepted with reservations/);
 assert.match(en,/Recorded evidence reference/);
 assert.match(en,/Open the Quality record/);
 assert.doesNotMatch(en,/href="https:\/\/external\.invalid/);
 language='FR';
 const fr=render(null);
 assert.match(fr,/Conforme au premier passage \/ Non/);
 assert.match(fr,/Accepté avec réserves/);
 assert.doesNotMatch(fr,/Ouvrir la fiche Qualité|Modifier le livrable/);
});
