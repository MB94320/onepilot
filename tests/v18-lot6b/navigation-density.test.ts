import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {BusinessLocalNavigation,localNavigationForPath} from '../../src/lib/business/navigation.ts';
import {canonicalOrganizationWorkspace} from '../../src/lib/business/organizations.ts';
import {commerceMetrics} from '../../src/lib/business/commerceMetrics.ts';
import {renderTable} from '../golden-ui-convergence/render-data-table.ts';
import {getThirdPartyWorkspaceCopy} from '../../src/components/commerce/thirdPartyWorkspaceCopy.ts';
import {p6WorkflowLabel} from '../../src/lib/p6-ui/cellPresentation.ts';
import {LANGUAGE_CHANGE_EVENT,LANGUAGE_STORAGE_KEY,type LanguageCode} from '../../src/config/translations.ts';
const read=(path:string)=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const fallback=createRequire(import.meta.url);
function loadSelectorModule(file:string,dependencies:Record<string,unknown>){
 const javascript=ts.transpileModule(read(`src/components/p6/${file}`),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
 }).outputText;
 const exported:Record<string,unknown>={};
 new Function('require','exports',javascript)((id:string)=>dependencies[id]??fallback(id),exported);
 return exported;
}
function renderWorkflow(language:LanguageCode,label:string,items:{key:string;label:string}[],selected:string){
 const locale=loadSelectorModule('p6SelectorLanguage.ts',{
  react:{useSyncExternalStore:(_subscribe:unknown,snapshot:()=>LanguageCode)=>snapshot()},
  '@/config/translations':{getStoredLanguage:()=>language,LANGUAGE_CHANGE_EVENT,LANGUAGE_STORAGE_KEY},
 });
 const {P6WorkflowSelector}=loadSelectorModule('P6LocalSectionSelect.tsx',{
  './p6SelectorLanguage':locale,
  './P6FormDraftContext':{P6FormDraftContext:React.createContext(null)},
  './P6Primitives':{P6Button:'button'},
  '@/components/golden/GoldenPage':{goldenDatasetSelectClassName:'golden-select',goldenPanelClassName:'golden-panel'},
  '@/lib/p6-ui/cellPresentation':{p6WorkflowLabel},
 });
 const html=renderToStaticMarkup(React.createElement(P6WorkflowSelector as React.ComponentType<Record<string,unknown>>,{
  label,items,value:selected,onChange:()=>{},
 }));
 assert.match(html,/<select[^>]+aria-label=/);
 assert.match(html,new RegExp(`<option value="${selected}" selected="">`));
 return {html,options:[...html.matchAll(/<option value="([^"]+)"(?: selected="")?>([^<]+)<\/option>/g)].map(([,key,name])=>[key,name])};
}
test('P6 row menus remain actionable above Golden drawers without changing legacy layering',()=>{const menu=read('src/components/ui/ActionMenu.tsx');assert.match(menu,/menuLayer = 400/);assert.match(menu,/zIndex: menuLayer/);assert.match(read('src/components/p6/P6Primitives.tsx'),/menuLayer=\{600\}/);});
test('commercial status filters localize presentation without translating stored values',()=>{
 const register=read('src/components/p6/P6CommercialDocuments.tsx');
 assert.match(register,/\(\{value,label:statusLabel\(value\)\}\)/);
 const sheet=read('src/components/p6/P6OrderSheet.tsx');
 assert.match(sheet,/\(\{value,label:copy\.statuses\[value\]\}\)/);
});
test('Commerce has six business destinations, not representations or analysis tabs',()=>{assert.deepEqual(BusinessLocalNavigation.commerce.map(row=>row.label),['Cockpit','Organisations & contacts','Opportunités & AVV','Offres & devis','Commandes & contrats','Prévisions']);});
test('redirected canonical documents retain their local navigation and breadcrumb identity',()=>{
 assert.equal(localNavigationForPath('/commerce/workflow','commerce','quote')?.label,'Offres & devis');
 assert.equal(localNavigationForPath('/commerce/workflow','commerce','order')?.label,'Commandes & contrats');
 assert.equal(localNavigationForPath('/commerce/workflow','commerce')?.label,'Opportunités & AVV');
 assert.match(read('src/app/[orgId]/(protected)/commerce/workflow/page.tsx'),/key=\{`\$\{search.section/);
});
test('organization surface has exactly two related-object options and shared table views in FR and EN',()=>{
 const route=read('src/app/[orgId]/(protected)/commerce/tiers/page.tsx');
 const page=read('src/components/commerce/ThirdPartiesPage.tsx');
 const workspace=read('src/components/commerce/ThirdPartiesWorkspace.tsx');
 assert.match(route,/<ThirdPartiesPage\b/);
 assert.match(page,/<ThirdPartiesWorkspace\b/);
 assert.doesNotMatch(workspace,/PageModeTabs|mainTab|FoundationTable|FilterBlock/);
 assert.match(workspace,/<P6WorkflowSelector label=\{copy\.workflow\}[^>]+value=\{entityTab\} onChange=\{setEntityTab\} items=\{\[\{key:'organizations',label:copy\.organizations\},\{key:'contacts',label:copy\.contacts\}\]\}/);
 for(const key of ['organizations','contacts'])assert.match(workspace,new RegExp(`<P6DataTable contextKey="${key}"[^>]+renderCard=`));
 assert.match(workspace,/P6OverflowList/);
 assert.match(workspace,/P6Drawer/);
 for(const [language,label,organization] of [['FR','Section du workflow','Organisations'],['EN','Workflow section','Organizations']] as const){
  const copy=getThirdPartyWorkspaceCopy(language==='EN');
  const items=[{key:'organizations',label:copy.organizations},{key:'contacts',label:copy.contacts}];
  for(const selected of ['organizations','contacts']){
   const rendered=renderWorkflow(language,copy.workflow,items,selected);
   assert.ok(rendered.html.includes(`aria-label="${label}"`));
   assert.deepEqual(rendered.options,[['organizations',organization],['contacts','Contacts']]);
  }
 }
});
test('canonical identities link by UUID, never by equal names',()=>{const organizations=[{id:'a',legal_name:'Identical name',trade_name:null,roles:[],address:null,status:'active'},{id:'b',legal_name:'Identical name',trade_name:null,roles:[],address:null,status:'active'}];const result=canonicalOrganizationWorkspace(organizations,[{id:'c',external_organization_id:'a',display_name:'Synthetic contact',job_title:null,email:null,phone:null,status:'active'}]);assert.equal(result.contacts.length,1);assert.equal(result.contacts[0].externalOrganizationId,'a');assert.deepEqual(result.parties.map(p=>p.contactCount),[1,0]);assert.doesNotMatch(read('src/components/commerce/ThirdPartiesWorkspace.tsx'),/organizationName === party.name/);});
test('canonical readers use actual roles/address/contact FK model, without a second registry',()=>{const s=read('src/components/commerce/ThirdPartiesPage.tsx');assert.match(s,/legal_name,trade_name,roles,address,status/);assert.match(s,/external_organization_id,display_name,job_title/);assert.doesNotMatch(s,/from.*external_organization_roles|from.*contact_external_organization_links/);});
test('module navigation collapses to a native select on smaller screens; destinations stay guarded',()=>{const s=read('src/components/layout/BusinessLocalNav.tsx');assert.match(s,/xl:hidden/);assert.match(s,/hidden flex-wrap gap-1 xl:flex/);assert.match(s,/ctx.allowedModules.includes/);assert.match(s,/links.some/);});
test('Project keeps all planning views in the workflow and filters collapsed',()=>{
 const route=read('src/app/[orgId]/(protected)/(project-planning-access)/projects/gantt/page.tsx');
 const page=read('src/components/projects/ProjectManagementPage.tsx');
 assert.match(route,/<ProjectManagementPage [^>]+mode="gantt"/);
 const heading=page.match(/mode === "gantt" && <P6WorkflowSelector label=\{english\?"([^"]+)":"([^"]+)"\} items=\{tabs\} value=\{tab\} onChange=\{setTab\}/);
 assert.ok(heading);
 const definitions=page.match(/const tabs:[\s\S]+?mode === "gantt"\s*\? \[([\s\S]+?)\]\s*:\s*mode === "actions"/)?.[1];
 assert.ok(definitions);
 const options=[...definitions.matchAll(/key: "([^"]+)",\s+label: (?:english\?"([^"]+)":)?"([^"]+)"/g)];
 assert.deepEqual(options.map(([,key])=>key),['wbs','gantt','critical','alerts']);
 for(const [language,index,label,critical,alerts] of [['FR',2,'Vue Projet','Chemin critique','Alertes'],['EN',1,'Planning view','Critical path','Alerts']] as const){
  const items=options.map(([,key,english,french])=>({key,label:language==='EN'&&english?english:french}));
  const rendered=renderWorkflow(language,heading[index],items,'gantt');
  assert.ok(rendered.html.includes(`aria-label="${label}"`));
  assert.deepEqual(rendered.options,[['wbs','WBS'],['gantt','Gantt'],['critical',critical],['alerts',alerts]]);
 }
 assert.match(page,/scope: qualityActionsWithoutVisibleRows \? undefined : <Filters/);
 assert.match(page,/function Filters\([\s\S]*?<GoldenFilterBlock/);
 const golden=read('src/components/golden/GoldenPage.tsx');
 assert.match(golden,/function GoldenFilterPanel\(\{[^\n]*defaultOpen = false/);
 assert.match(golden,/function GoldenFilterBlock\([\s\S]*?<GoldenFilterPanel/);
 assert.match(read('src/app/[orgId]/(protected)/projects/[id]/page.tsx'),/<ProjectDetailPage\b/);
 const detail=read('src/components/projects/ProjectDetailPage.tsx');
 assert.match(detail,/P6WorkflowSelector label="Section du workflow"/);
 assert.match(detail,/"Exécution"/);
 assert.match(detail,/"Performance"/);
 assert.match(detail,/<P6Accordion title="Ouvrir un objet lié">/);
});
test('rich help is nonintrusive and rendered in the Commerce header action zone',()=>{assert.match(read('src/components/ui/PageTutorial.tsx'),/<PageHelp title=\{title\} content=\{content\}/);const commerce=read('src/components/commerce/CommerceEntityPage.tsx'),forecast=read('src/components/commerce/CommercialForecastPage.tsx');assert.match(commerce,/<PageTutorial compact/);assert.match(commerce,/P6PageHeader[^\n]+helpAction/);assert.match(forecast,/P6PageHeader[^\n]+helpAction=\{<PageHelp/);assert.match(read('src/components/p6/P6Primitives.tsx'),/P6Help[\s\S]*P6Drawer/);});
test('commercial metrics use open sources and exact win denominator, no target-date sales-cycle fiction',()=>{const rows=[{id:'1',title:'Open',stage:'proposal',status:'active',third_party_id:'a',estimated_revenue:100,probability_percent:50,target_date:'2026-10-31',created_at:'2026-10-01'},{id:'2',title:'Won',stage:'won',status:'active',third_party_id:'a',estimated_revenue:200,probability_percent:100,target_date:null,created_at:'2026-10-01'},{id:'3',title:'Lost',stage:'lost',status:'active',third_party_id:'a',estimated_revenue:1000,probability_percent:0,target_date:null,created_at:'2026-10-01'}];const m=commerceMetrics(rows,[{id:'a',legal_name:'Canonical organization',roles:['client'],address:null,status:'active'}]);assert.equal(m.pipeline,100);assert.equal(m.weighted,50);assert.equal(m.winRate,50);assert.equal(m.forecast[0].weighted,50);assert.equal(m.pareto[0].cumulativePercent,100);assert.match(read('src/lib/p6-ui/commerceCockpitCopy.ts'),/date cible n’est pas utilisée comme date de vente/);assert.match(read('src/components/p6/P6CommerceCockpit.tsx'),/description=\{copy.noCycleHelp\}/);});
test('empty/missing data is explicit, not manufactured percent or qualified probability',()=>{const m=commerceMetrics([],[]);assert.equal(m.winRate,null);assert.deepEqual(m.forecast,[]);const unknown=commerceMetrics([{id:'x',title:'Incomplete',stage:'discovery',status:'active',third_party_id:null,estimated_revenue:null,probability_percent:null,target_date:null,created_at:'2026-10-01'}],[]);assert.equal(unknown.alerts.missingClient,1);assert.equal(unknown.alerts.missingRevenue,1);assert.equal(unknown.alerts.missingProbability,1);assert.equal(unknown.alerts.missingDate,1);assert.equal(unknown.weighted,0);});
test('canonical French stages and uppercase statuses retain their meaning',()=>{const base={id:'x',title:'Canonical',status:'ACTIVE',third_party_id:'a',estimated_revenue:100,probability_percent:70,target_date:null,created_at:'2026-10-01'};const m=commerceMetrics([{...base,stage:'proposition'},{...base,id:'won',stage:'GAGNÉ'},{...base,id:'archived',stage:'négociation',status:'ARCHIVED'}],[]);assert.equal(m.openCount,1);assert.equal(m.stages[0].stage,'Proposition');assert.equal(m.won,1);assert.equal(m.winRate,100);const org=canonicalOrganizationWorkspace([{id:'a',legal_name:'Canonical',trade_name:null,roles:[],address:null,status:'ACTIVE'}],[]);assert.equal(org.parties[0].status,'active');});
test('forecast is a guarded canonical projection, never legacy probability inference',()=>{const route=read('src/app/[orgId]/(protected)/commerce/previsions/page.tsx'),ui=read('src/components/commerce/CommercialForecastPage.tsx'),model=read('src/lib/business/commercialForecast.ts');assert.match(route,/getUiContext/);assert.match(route,/allowedModules.includes\('commerce'\)/);assert.match(route,/from\('commercial_opportunities'\)[^\n]+\.eq\('organization_id',tenant.data!.id\)/);assert.match(ui,/P6DataTable/);assert.match(model,/probability === null \? null : amount \* probability \/ 100/);assert.doesNotMatch(ui+model,/return 15|return 35|return 60|from\("offres"\)|padStart\(4/);});
test('Golden KPI intrinsic sizing cannot widen a mobile grid',()=>{
 const source=read('src/components/golden/GoldenPage.tsx');
 assert.match(source,/data-golden-kpi[^>]*className=\{[^}]*\bmin-w-0\b/);
 assert.match(source,/<div className="min-w-0 flex-1"><p className=\{p6Typography\.kpiValue\}/);
 assert.match(source,/title=\{label\} className=\{[^}]*\bbreak-words\b/);
});
test('paged and local Golden tables share the singular and plural result labels',()=>{
 const rows=[{id:'1',name:'Alpha'},{id:'2',name:'Bravo'}];
 const onPageChange=()=>{};
 const zero=renderTable({rows:[]});
 const one=renderTable({rows:rows.slice(0,1)});
 const multiple=renderTable({rows});
 assert.match(zero,/<header>0 résultats<\/header>/);
 assert.match(one,/<header>1 résultat<\/header>/);
 assert.match(multiple,/<header>2 résultats<\/header>/);

 const serverOne=renderTable({rows:rows.slice(0,1),serverPagination:{page:0,pageSize:1,total:1,onPageChange}});
 assert.match(serverOne,/<header>1 résultat dans le périmètre paginé<\/header>/);
 const serverMany=renderTable({rows:rows.slice(0,1),serverPagination:{page:1,pageSize:1,total:2,onPageChange}});
 assert.match(serverMany,/<header>2 résultats dans le périmètre paginé · 1 ligne affichée sur cette page<\/header>/);
 assert.doesNotMatch(serverMany,/<header>1 résultat sur 2/);

 const filtered=renderTable({rows,searchControl:{value:'Alpha',onChange:()=>{}}});
 assert.match(filtered,/<header>1 résultat sur 2<\/header>/);
});
