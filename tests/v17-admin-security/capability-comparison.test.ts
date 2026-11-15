import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as comparisonModel from '../../src/lib/subscription/capabilityComparison.ts';
import {comparePublicCapabilities,publicCapabilityCell,type CapabilityOffer,type PublicCapability} from '../../src/lib/subscription/capabilityComparison.ts';
import {featureCell} from '../../src/lib/subscription/commercial.ts';
import {getSubscriptionCapabilityCopy, subscriptionCapabilityCellLabel, subscriptionCapabilityRowLabel} from '../../src/components/profile/subscriptionCapabilityCopy.ts';
import * as comparisonCopy from '../../src/components/profile/subscriptionCapabilityCopy.ts';
import {accountCatalogAnnualOffer, accountCatalogState, getAccountCatalogCopy} from '../../src/components/profile/accountCatalogCopy.ts';
import {subscriptionCapabilityScope, subscriptionCapabilityWorkspaceDefaults} from '../../src/components/profile/subscriptionCapabilityWorkspace.ts';
import * as comparisonWorkspace from '../../src/components/profile/subscriptionCapabilityWorkspace.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
const feature:PublicCapability={feature_key:'reporting.advanced',category:'Reporting',fr_label:'Rapports avancés',description:'Rapports',entitlement_key:'feature.advanced_reporting',availability:'AVAILABLE',display_order:10,scope_note:'Selon droits',allocation_recorded:true,enabled:true,commercial_included:false,allocation_availability:null,execution_enabled:null};
test('canonical enabled allocation supplies advanced reports without reading benefit text',()=>assert.deepEqual(publicCapabilityCell(feature),{label:'Inclus',state:'included',executable:true}));
test('planned AI is allocated commercially, never presented as operational',()=>{
 const ai={...feature,availability:'PLANNED' as const,enabled:false,commercial_included:true};
 assert.deepEqual(publicCapabilityCell(ai),{label:'Prévu · non disponible',state:'planned',executable:false});
});
test('allocation-specific planned status blocks an otherwise available feature',()=>{
 const f={...feature,allocation_availability:'PLANNED'};
 assert.equal(publicCapabilityCell(f).state,'planned');
 assert.equal(featureCell({entitlements:[{key:f.entitlement_key,enabled:true,quota:{availability:'PLANNED'}}]},f).executable,false);
});
test('contractual service differs from operational inclusion and unallocated absence',()=>{
 assert.equal(publicCapabilityCell({...feature,availability:'CONTRACT'}).state,'contract');
 assert.equal(publicCapabilityCell({...feature,enabled:false}).state,'excluded');
});
test('canonical absence denies allocation and disabled execution never becomes an included check mark',()=>{
 assert.equal(publicCapabilityCell({...feature,allocation_recorded:false}).state,'excluded');
 assert.equal(publicCapabilityCell({...feature,execution_enabled:false}).state,'unknown');
});
test('missing source does not generate a matrix of false exclusions',()=>assert.deepEqual(comparePublicCapabilities([{plan_id:'p',plan_version_id:'v5',code:'pro',name:'Pro'}]),{rows:[],issues:['CAPABILITY_SOURCE_UNAVAILABLE']}));
test('Enterprise hierarchy anomaly is reported without changing an allocation',()=>{
 const result=comparePublicCapabilities([{plan_id:'p',plan_version_id:'v5',code:'pro',name:'Pro',capabilities:[feature]},{plan_id:'e',plan_version_id:'v3',code:'enterprise',name:'Enterprise',capabilities:[{...feature,enabled:false}]}]);
 assert.deepEqual(result.issues,['ENTERPRISE_CAPABILITY_GAP']);assert.equal(result.rows[0].cells.e.state,'excluded');
});
test('duplicate or conflicting definitions fail closed rather than merging unrelated capabilities',()=>{
 const pro={plan_id:'p',plan_version_id:'v5',code:'pro',name:'Pro',capabilities:[feature,feature]};
 assert.deepEqual(comparePublicCapabilities([pro]).issues,['DUPLICATE_CAPABILITY']);
 assert.equal(comparePublicCapabilities([{...pro,capabilities:[feature]},{...pro,plan_id:'e',capabilities:[{...feature,availability:'PLANNED'}]}]).rows.length,0);
});
test('four unique offer versions share definitions while retaining their own allocations',()=>{
 const offers=['solo','pro','business-360','enterprise'].map((code,i)=>({plan_id:code,plan_version_id:'version-'+i,code,name:code,capabilities:[{...feature,enabled:i>0}]}));
 const result=comparePublicCapabilities(offers);assert.deepEqual(result.issues,[]);assert.equal(Object.keys(result.rows[0].cells).length,4);assert.equal(result.rows[0].cells.solo.state,'excluded');assert.equal(result.rows[0].cells.enterprise.state,'included');
});

test('English comparison covers the source catalogue and preserves unknown source labels', () => {
 const catalogue = readFileSync('docs/p6one-v18/candidates/P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql', 'utf8');
 const entries = [...catalogue.matchAll(/^\s+\('([a-z_]+\.[a-z_]+)','([^']+)','([^']+)',.*?'(?:AVAILABLE|PLANNED|CONTRACT)',\d+\),?;?$/gm)];
 assert.ok(entries.length >= 30);
 for (const [, id, category, label] of entries) {
  const row = {id, category, label, description: '', cells: {}};
  assert.equal(subscriptionCapabilityRowLabel(row, 'EN').usesSourceLanguage, false, id);
  assert.deepEqual(subscriptionCapabilityRowLabel(row, 'FR'), {label, category, usesSourceLanguage: false}, id);
 }
 assert.deepEqual(subscriptionCapabilityRowLabel({id: 'new.feature', category: 'Nouveau', label: 'Nouvelle capacité', description: '', cells: {}}, 'EN'),
  {label: 'Nouvelle capacité', category: 'Nouveau', usesSourceLanguage: true});
});

test('localized table and exports retain distinct contract, planned, absent and undocumented states', () => {
 const cases = [
  [publicCapabilityCell(feature), 'Included'],
  [publicCapabilityCell({...feature, allocation_recorded: false}), 'Not included'],
  [publicCapabilityCell({...feature, availability: 'PLANNED'}), 'Planned · unavailable'],
  [publicCapabilityCell({...feature, availability: 'CONTRACT'}), 'Quote and contract required'],
  [publicCapabilityCell({...feature, execution_enabled: false}), 'Included · activation to be confirmed'],
  [{state: 'unknown', label: 'Attribution non documentée', executable: false} as const, 'Undocumented allocation'],
 ] as const;
 for (const [cell, expected] of cases) {
  assert.equal(subscriptionCapabilityCellLabel(cell, 'EN'), expected);
  assert.equal(subscriptionCapabilityCellLabel(cell, 'FR'), cell.label);
 }
 assert.deepEqual(Object.keys(getSubscriptionCapabilityCopy('EN')), Object.keys(getSubscriptionCapabilityCopy('FR')));
 const route = readFileSync('src/app/[orgId]/(protected)/account/page.tsx', 'utf8');
 const page = readFileSync('src/components/profile/AccountSubscriptionPage.tsx', 'utf8');
 const comparison = readFileSync('src/components/profile/SubscriptionCapabilityComparison.tsx', 'utf8');
 assert.match(route, /<AccountSubscriptionPage\b/);
 assert.match(page, /<P6ExportPolicyProvider value=\{exportAccessPolicy\}><SubscriptionCapabilityComparison/);
 assert.match(comparison, /comparison\.issues\.length > 0 && <P6CoverageNotice\b/);
 assert.match(comparison, /<DataExportMenu data=\{rows\} columns=\{\[[\s\S]+?\.\.\.planColumns,/);
 assert.match(comparison, /<GoldenTable rows=\{rows\} columns=\{\[featureColumn, \.\.\.planColumns\]\}/);
});

test('the account plan drawer distinguishes loading, retry, verified empty and displayable offers', () => {
 const initial = {hasData:false, loading:true, error:false, count:0};
 assert.equal(accountCatalogState(initial), 'loading');
 assert.equal(accountCatalogState({...initial, loading:false}), 'unavailable');
 assert.equal(accountCatalogState({...initial, hasData:true, loading:false, count:3, error:true}), 'unavailable');
 assert.equal(accountCatalogState({...initial, hasData:true, loading:false}), 'empty');
 assert.equal(accountCatalogState({...initial, hasData:true, loading:false, count:3}), 'ready');
 assert.deepEqual(Object.keys(getAccountCatalogCopy('EN')), Object.keys(getAccountCatalogCopy('FR')));
 const page = readFileSync('src/components/profile/AccountSubscriptionPage.tsx', 'utf8');
 assert.match(page, /onClick=\{\(\) => void catalogueQuery\.refetch\(\)\}/);
 assert.match(page, /catalogState === "ready" && <>[\s\S]*<P6ViewSwitcher\b/);
 assert.match(page, /catalogState === "empty" && <P6EmptyState\b/);
 assert.match(page, /canManageSubscription && item\.self_service_enabled && !isCurrent/);
});

test('annual price messaging is supported by the canonical published prices', () => {
 assert.equal(accountCatalogAnnualOffer(14.9,149), true);
 assert.equal(accountCatalogAnnualOffer(14.9,179), false);
 assert.equal(accountCatalogAnnualOffer(14.9,null), false);
 assert.equal(accountCatalogAnnualOffer(0,0), false);
});

test('a catalogue capability reopens after reload in the exact category and closes without losing it', () => {
 const offer={plan_id:'p',plan_version_id:'v5',code:'pro',name:'Pro',capabilities:[feature,{...feature,feature_key:'projects.portfolio',category:'Projets'}]};
 const {rows}=comparePublicCapabilities([offer]);
 const expected=rows.find(row=>row.id===feature.feature_key);
 assert.ok(expected);
 const initial=new URLSearchParams('account.catalogue=1&account.catalogue.cycle=annual&account.catalogue.category=Reporting');
 const open=mergeWorkspaceQuery(initial,subscriptionCapabilityWorkspaceDefaults,{'account.catalogue.feature':feature.feature_key});
 const reloaded=new URLSearchParams(open);
 assert.deepEqual(subscriptionCapabilityScope(rows,reloaded),{requested:true,unavailableCategory:false,category:'Reporting',feature:expected});
 assert.equal(mergeWorkspaceQuery(reloaded,subscriptionCapabilityWorkspaceDefaults,{'account.catalogue.feature':''}),initial.toString());
 const otherCategory=new URLSearchParams(reloaded);
 otherCategory.set('account.catalogue.category','Projets');
 assert.equal(subscriptionCapabilityScope(rows,otherCategory).feature,null);
 const duplicate=new URLSearchParams(reloaded);
 duplicate.append('account.catalogue.feature',feature.feature_key);
 assert.equal(subscriptionCapabilityScope(rows,duplicate).feature,null);
 assert.equal(subscriptionCapabilityScope([expected,expected],reloaded).feature,null);
 assert.equal(subscriptionCapabilityScope([],reloaded).feature,null);
 const missingCategory=new URLSearchParams(reloaded);
 missingCategory.set('account.catalogue.category','Management reporting');
 assert.equal(subscriptionCapabilityScope(rows,missingCategory).unavailableCategory,true);
 assert.equal(subscriptionCapabilityScope(rows,missingCategory).feature,null);
 const duplicateCategory=new URLSearchParams(reloaded);
 duplicateCategory.append('account.catalogue.category','Reporting');
 assert.equal(subscriptionCapabilityScope(rows,duplicateCategory).unavailableCategory,true);
 const closed=new URLSearchParams(mergeWorkspaceQuery(reloaded,subscriptionCapabilityWorkspaceDefaults,subscriptionCapabilityWorkspaceDefaults));
 assert.equal(closed.get('account.catalogue.cycle'),'annual');
 assert.equal(closed.has('account.catalogue.category'),false);
 assert.equal(closed.has('account.catalogue.feature'),false);
});

test('the active comparison binds record selection and canonical allocations without opening a subscription command', () => {
 const comparison=readFileSync('src/components/profile/SubscriptionCapabilityComparison.tsx','utf8');
 const account=readFileSync('src/components/profile/AccountSubscriptionPage.tsx','utf8');
 assert.match(comparison,/subscriptionCapabilityScope\(comparison.rows, searchParams\)/);
 assert.match(comparison,/selectedId=\{feature\?\.id\} onSelect=\{row => selectFeature\(row.id\)\}/);
 assert.match(comparison,/feature && featureLabel && <P6Drawer[\s\S]*footer=.*selectFeature\(''\)/);
 assert.match(comparison,/subscriptionCapabilityCellLabel\(feature.cells\[offer.plan_id\], language\)/);
 assert.match(account,/!open\?subscriptionCapabilityWorkspaceDefaults:\{\}/);
 assert.match(account,/<P6ExportPolicyProvider value=\{exportAccessPolicy\}><SubscriptionCapabilityComparison/);
 assert.doesNotMatch(comparison,/openSubscriptionOperation|\.rpc\(/);
});

test('the mounted comparison preserves exact offer versions and allocation filters with the same table, detail and export scope',()=>{
 const portfolio={...feature,feature_key:'projects.portfolio',category:'Projets',fr_label:'Portefeuille projet'};
 const offers:CapabilityOffer[]=[
  {plan_id:'solo',plan_version_id:'version-solo',code:'solo',name:'Solo',capabilities:[feature,portfolio]},
  {plan_id:'pro',plan_version_id:'version-pro',code:'pro',name:'Pro',capabilities:[feature,{...portfolio,allocation_availability:'PLANNED'}]},
  {plan_id:'business',plan_version_id:'version-business',code:'business',name:'Business',capabilities:[feature,portfolio]},
 ];
 const source=readFileSync('src/components/profile/SubscriptionCapabilityComparison.tsx','utf8');
 const script=ts.transpileModule(source,{
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
 }).outputText;
 type Table={rows:{id:string}[];columns:{key:string;label:string}[];selectedId?:string;onSelect:(row:{id:string})=>void;minWidthClassName:string};
 type PlanControl={filter:{options:{value:string;label:string}[]};value:{values:string[]};onChange:(selection:{values:string[]})=>void};
 type Drawer={title:string;onClose:()=>void};
 const wrap=({title,children,action,footer}:React.PropsWithChildren<{title?:string;action?:React.ReactNode;footer?:React.ReactNode}>)=>
  React.createElement('section',null,title,children,action,footer);
 function render(initial:URLSearchParams,language:'FR'|'EN'='EN',catalogue:CapabilityOffer[]=offers){
  let query=new URLSearchParams(initial);
  const controls:{table?:Table;plans?:PlanControl;drawer?:Drawer;allocation?:(value:string)=>void;reset?:()=>void;exports?:string[];exportRows?:string[];detailPlans?:string[]}={};
  const fallback=createRequire(import.meta.url);
  const capture=(create:typeof jsxRuntime.jsx)=>(type:React.ElementType,props:{
   children?:React.ReactNode;onChange?:(e:{target:{value:string}})=>void;
  },key?:React.Key)=>{
   const change=props.onChange;
   if(type==='select'&&change&&React.Children.toArray(props.children).some(child=>React.isValidElement<{value:string}>(child)&&child.props.value==='planned')){
    controls.allocation=value=>change({target:{value}});
   }
   return create(type,props,key);
  };
  const deps:Record<string,unknown>={
   'react/jsx-runtime':{...jsxRuntime,jsx:capture(jsxRuntime.jsx),jsxs:capture(jsxRuntime.jsxs)},
   'next/navigation':{useSearchParams:()=>query},'@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
   '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:(defaults:Record<string,string>)=>[
    readWorkspaceQuery(query,defaults),(change:Record<string,string>)=>{query=new URLSearchParams(mergeWorkspaceQuery(query,defaults,change));},
   ]},
   '@/components/golden/GoldenPage':{GoldenFilterBlock:({children,onReset}:React.PropsWithChildren<{onReset:()=>void}>)=>{
    controls.reset=onReset;return React.createElement('section',null,children);
   }},
   '@/components/golden/GoldenTable':{GoldenTable:(props:Table)=>{
    controls.table=props;return React.createElement('section',null,...props.columns.map(column=>column.label));
   }},
   '@/components/p6/P6ColumnFilter':{P6ColumnFilter:(props:PlanControl)=>{controls.plans=props;return null;}},
   '@/components/p6/P6Primitives':{
    P6Button:'button',P6CoverageNotice:wrap,P6SearchField:()=>null,
    P6Drawer:(props:React.PropsWithChildren<Drawer>)=>{controls.drawer=props;return wrap(props);},
    P6PropertyGrid:({items}:{items:{label:string;value:string}[]})=>{
     controls.detailPlans=items.map(item=>item.label);
     return React.createElement('p',null,...items.map(item=>item.value));
    },
   },
   '@/components/projects/ProjectVisualActions':{default:({betweenActions}:{betweenActions:React.ReactNode})=>betweenActions},
   '@/components/ui/DataExportMenu':{default:({data,columns}:{data:{id:string}[];columns:{key:string}[]})=>{
    controls.exports=columns.map(column=>column.key);controls.exportRows=data.map(row=>row.id);
    return null;
   }},
   '@/lib/subscription/capabilityComparison':comparisonModel,'@/lib/p6-ui/formatters':formatters,
   './subscriptionCapabilityCopy':comparisonCopy,'./subscriptionCapabilityWorkspace':comparisonWorkspace,
  };
  const exported={} as {default:React.ComponentType<{offers:CapabilityOffer[]}>};
  new Function('require','exports',script)((id:string)=>deps[id]??(id.startsWith('@/')||id.startsWith('.')?{}:fallback(id)),exported);
  const html=renderToStaticMarkup(React.createElement(exported.default,{offers:catalogue}));
  return {html,controls,query:()=>query};
 }
 const open=render(new URLSearchParams('account.catalogue=1&account.catalogue.cycle=annual'));
 assert.deepEqual(open.controls.plans?.filter.options.map(option=>option.value),['version-solo','version-pro','version-business']);
 assert.equal(open.controls.table?.minWidthClassName,'min-w-[820px]');
 const choose=open.controls.plans?.onChange;
 assert.ok(choose);
 choose({values:['version-business','version-pro']});
 const reduced=render(open.query());
 assert.match(reduced.html,/2 \/ 3 plans/);
 assert.equal(reduced.controls.table?.minWidthClassName,'min-w-[560px]');
 assert.deepEqual(reduced.controls.table?.columns.map(column=>column.key),['label','pro','business']);
 assert.deepEqual(reduced.controls.exports,['label','category','pro','business']);
 assert.ok(reduced.controls.allocation);
 reduced.controls.allocation('planned');
 const filtered=render(reduced.query());
 assert.deepEqual(filtered.controls.table?.rows.map(row=>row.id),['projects.portfolio']);
 assert.deepEqual(filtered.controls.exportRows,['projects.portfolio']);
 filtered.controls.table?.onSelect({id:'projects.portfolio'});
 const french=render(new URLSearchParams(filtered.query().toString()),'FR');
 assert.match(french.html,/État d’attribution/);
 assert.match(french.html,/2 \/ 3 offres/);
 assert.deepEqual(french.controls.detailPlans,['Pro','Business']);
 assert.match(french.html,/Prévu · non disponible/);
 assert.equal(french.controls.table?.selectedId,'projects.portfolio');
 assert.ok(french.controls.drawer);
 french.controls.drawer.onClose();
 assert.equal(french.query().get('account.catalogue.versions'),'version-pro,version-business');
 assert.equal(french.query().get('account.catalogue.allocation'),'planned');
 assert.equal(french.query().get('account.catalogue.cycle'),'annual');
 assert.equal(french.query().has('account.catalogue.feature'),false);

 const replaced=render(french.query(),'EN',[offers[0],{...offers[1],plan_version_id:'new-pro'},offers[2]]);
 assert.match(replaced.html,/Comparison scope unavailable/);
 assert.equal(replaced.controls.table,undefined);
 assert.equal(replaced.controls.exports,undefined);
 assert.ok(replaced.controls.reset);
 replaced.controls.reset();
 assert.equal(replaced.query().has('account.catalogue.versions'),false);
 assert.equal(replaced.query().has('account.catalogue.allocation'),false);
 assert.equal(replaced.query().get('account.catalogue.cycle'),'annual');
 const duplicate=new URLSearchParams('account.catalogue.versions=version-pro,version-pro');
 assert.equal(comparisonWorkspace.subscriptionCapabilityFilters(offers,duplicate).unavailable,true);
 const badAllocation=new URLSearchParams('account.catalogue.allocation=not-a-status');
 assert.equal(comparisonWorkspace.subscriptionCapabilityFilters(offers,badAllocation).unavailable,true);
});
