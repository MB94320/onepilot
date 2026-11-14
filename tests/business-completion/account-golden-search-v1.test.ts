import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as access from '../../src/components/profile/accountAccessCopy.ts';
import * as catalogue from '../../src/components/profile/accountCatalogCopy.ts';
import * as seatUsage from '../../src/components/profile/accountSeatUsageCopy.ts';
import * as summary from '../../src/components/profile/accountSubscriptionSummaryCopy.ts';
import * as settingsCopy from '../../src/components/profile/UserSettingsCopy.ts';
import * as settings from '../../src/lib/profile/settingsPreferences.ts';
import * as security from '../../src/lib/profile/settingsSecurity.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import * as columnFilters from '../../src/lib/p6-ui/columnFilters.ts';
import {normalizeSearch} from '../../src/lib/p6-ui/search.ts';
import {readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

type SearchEvent={target:{value:string}};
type BlockProps=React.PropsWithChildren<{resultCount:number;totalCount:number;onReset:()=>void}>;
type TableRow={id:string};
const ORG_ID='11111111-1111-4111-8111-111111111111';
const USER_ID='22222222-2222-4222-8222-222222222222';
const GRANT_ID='33333333-3333-4333-8333-333333333333';
const slug='demo-compte';
const org={id:ORG_ID,slug,name:'Équipe Démonstration'};
const user={id:USER_ID,email_confirmed_at:'2026-11-01',last_sign_in_at:'2026-11-01T10:00:00Z',user_metadata:{display_name:'Synthetic account',timezone:'UTC',notifications_app:false,notifications_email:true}};

function compile(path:string){
 const output=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(output.diagnostics?.length,0);
 return output.outputText;
}
const components={settings:compile('src/components/profile/UserSettingsPage.tsx'),account:compile('src/components/profile/AccountSubscriptionPage.tsx')};
const fallback=createRequire(import.meta.url);
const wrap=({children}:React.PropsWithChildren)=>React.createElement('div',null,children);
const link=({children,href}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children);
const labelOnly=({title}: {title:string})=>React.createElement('p',null,title);

function mount(mode:'access'|'preferences'|'security',language:'FR'|'EN',initial='',flags:{securityUnavailable?:boolean;status?:string;grantsComplete?:boolean;freshGrantsComplete?:boolean;freshDifferentTenant?:boolean}={}){
 const isAccount=mode==='access';
 const params=new URLSearchParams(isAccount?{'account.view':'access',...(flags.status?{'account.access.status':flags.status}:{})}:{});
 const updates:Record<string,string>[]=[];
 const searchUpdates:string[]=[];
 let searchChange:(event:SearchEvent)=>void=()=>assert.fail('No scope search rendered');
 let controls:React.ReactNode[]=[];
 let count:{visible:number;total:number}|undefined;
 let columnControlCount=0;
 let exportRows:string[]=[];
 let exportPolicy:{allowed:boolean;authorize:()=>Promise<void>;copy:{allowed:boolean;authorize:()=>Promise<void>}}|undefined;
 let state=0;
 const FilterBlock=({children,resultCount,totalCount}:BlockProps)=>{
  count={visible:resultCount,total:totalCount};
  const [first,...rest]=React.Children.toArray(children);
  assert.ok(React.isValidElement<{children:React.ReactNode}>(first));
  const input=React.Children.toArray(first.props.children).find(child=>React.isValidElement(child)&&child.type==='input');
  assert.ok(React.isValidElement<{type:string;onChange:(event:SearchEvent)=>void}>(input));
  assert.equal(input.props.type,'search');
  searchChange=input.props.onChange;
  controls=rest;
  return React.createElement('div',null,React.createElement('div',{'data-first-search':true},first),rest);
 };
 const mocks:Record<string,unknown>={
  react:{...React,use:()=>({orgId:slug}),useState:(value:unknown)=>++state===(isAccount?1:7)
   ?[initial,(next:string)=>searchUpdates.push(next)]:[typeof value==='function'?value():value,()=>{}]},
  'next/link':{default:link},'next/navigation':{useRouter:()=>({}),useSearchParams:()=>params},
  '@tanstack/react-query':{useQuery:({queryKey:[key]}:{queryKey:string[]})=>{
   if(key==='account-access-golden')return {isSuccess:true,
    refetch:async()=>({data:{organization:flags.freshDifferentTenant?{...org,id:'other-tenant'}:org,grantsComplete:flags.freshGrantsComplete??true,grants:[],founder:true}}),
    data:{organization:org,membership:{status:'active'},grantsComplete:flags.grantsComplete??true,loadedAt:Date.parse('2026-11-14'),grants:[
    {id:GRANT_ID,user_id:USER_ID,organization_id:ORG_ID,status:'suspended',access_type:'external_client',module_key:'commerce'},
   ]}};
   if(key==='own-mfa-overview')return flags.securityUnavailable?{isError:true}:{data:{verifiedFactors:[{}],currentLevel:'aal2'}};
   return {};
  },useMutation:()=>({}),useQueryClient:()=>({})},
  '@/lib/AuthContext':{useAuth:()=>({rawUser:user,organization:org})},'@/lib/useThemePreference':{useThemePreference:()=>['light',()=>{},'light']},
  '@/lib/p6-ui/shellCopy':{useShellLanguage:()=>language},'@/lib/supabase/client':{createClient:()=>({auth:{}})},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},'@/components/p6/useWorkspaceQuery':{
   useWorkspaceQuery:(defaults:Record<string,string>)=>[readWorkspaceQuery(params,defaults),(change:Record<string,string>)=>updates.push(change)],
  },
  '@/components/golden/GoldenPage':{GoldenFilterBlock:FilterBlock,GoldenBlock:({children,right}:React.PropsWithChildren<{right:React.ReactNode}>)=>React.createElement('section',null,right,children),GoldenHeader:()=>null,GoldenFormSection:wrap,goldenInputClassName:'golden-search'},
  '@/components/golden/GoldenTable':{GoldenTable:({rows,columns}:{rows:TableRow[];columns:{headerAddon:React.ReactNode}[]})=>{
   columnControlCount=columns.filter(column=>Boolean(column.headerAddon)).length;
   return React.createElement('ul',null,rows.map(row=>React.createElement('li',{key:row.id},row.id)));
  }},
  '@/components/projects/ProjectVisualActions':{default:({betweenActions}:{betweenActions:React.ReactNode})=>betweenActions},
  '@/components/ui/DataExportMenu':{default:({data}:{data:TableRow[]})=>{exportRows=data.map(row=>row.id);return null;}},
  '@/components/p6/P6ExportPolicy':{P6ExportPolicyProvider:({value,children}:React.PropsWithChildren<{value:NonNullable<typeof exportPolicy>}>)=>{exportPolicy=value;return children;}},'@/components/p6/P6LocalSectionSelect':{P6WorkflowSelector:()=>null},
  '@/components/p6/P6Primitives':{P6Button:'button',P6EmptyState:labelOnly,P6CoverageNotice:labelOnly,P6KpiCard:()=>null,P6KpiGrid:wrap,P6Loading:labelOnly,P6PageHeader:()=>null,
   P6PageShell:({composition,children}:React.PropsWithChildren<{composition:{scope:React.ReactNode}}>)=>React.createElement('main',null,composition.scope,children),
   P6PropertyGrid:({items}:{items:{label:string;value:React.ReactNode}[]})=>React.createElement('dl',null,items.map(item=>React.createElement('div',{key:item.label},item.label,item.value))),
  },
  '@/components/profile/MfaSecurityPanel':{default:()=>React.createElement('p',null,'Verified MFA fixture')},
  '@/components/p6/useP6DirtyGuard':{useP6CanonicalDirtyGuard:()=>({})},'@/components/profile/AccountSectionTabs':{default:()=>null},
  '@/components/golden/GoldenAccessSelector':{decodeGoldenAccessSelection:()=>({moduleKeys:[]}),GOLDEN_ACCESS_GROUPS:[]},
  '@/lib/p6-ui/domainLabels':{domainLabel:(key:string)=>key},
  '@/lib/p6-ui/search':{normalizeSearch},'@/lib/p6-ui/formatters':formatters,'@/lib/p6-ui/columnFilters':columnFilters,
  '@/lib/profile/settingsPreferences':settings,'@/lib/profile/settingsSecurity':security,'./UserSettingsCopy':settingsCopy,
  './accountAccessCopy':access,'./accountCatalogCopy':catalogue,'./accountSeatUsageCopy':seatUsage,'./accountSubscriptionSummaryCopy':summary,
  '@/lib/subscription/accessUsage':{accountAccessExpiration:()=> 'none',accountAccessUsage:()=>null,accountExportGranted:()=>true},
  '@/lib/subscription/canonicalSubscription':{canonicalSubscriptionQueryKey:()=>['subscription']},
  '@/lib/subscription/accountSubscriptionNavigation':{accountSubscriptionAdminHref:()=>null},
  './subscriptionCapabilityWorkspace':{subscriptionCapabilityWorkspaceDefaults:{}},
 };
 const exported={} as {default:React.ComponentType<{params?:Promise<{orgId:string}>;mode?:string}>};
 new Function('require','exports',isAccount?components.account:components.settings)((name:string)=>mocks[name]??(name.startsWith('@/')||name.startsWith('.')?{}:fallback(name)),exported);
 const html=renderToStaticMarkup(React.createElement(exported.default,{mode}));
 return {html,count,searchChange,searchUpdates,controls,updates,columnControlCount,exportRows,exportPolicy};
}

test('account access search matches localized visible values, and applies to the same rows as export',()=>{
 const open=mount('access','EN','External customer');
 assert.match(open.html,/data-first-search="true"[\s\S]*type="search"/);
 assert.equal(open.controls.length,6);
 assert.equal(open.columnControlCount,11);
 assert.deepEqual(open.count,{visible:1,total:2});
 assert.deepEqual(open.exportRows,[GRANT_ID]);
 open.searchChange({target:{value:'other'}});
 assert.deepEqual(open.searchUpdates,['other']);
 assert.deepEqual(mount('access','FR','equipe demonstration').count,{visible:2,total:2});
 assert.deepEqual(mount('access','EN','[object Object]').exportRows,[]);
 assert.deepEqual(mount('access','EN','External customer',{status:'active'}).exportRows,[]);
});

test('both mounted settings searches come first and can find values actually shown in the active panel',()=>{
 const preferences=mount('preferences','EN','Email notifications');
 assert.equal(preferences.controls.length,4);
 assert.match(preferences.html,/data-first-search="true"[\s\S]*aria-label="Search preferences"/);
 assert.match(preferences.html,/Email notifications/);
 assert.deepEqual(preferences.count,{visible:1,total:1});
 assert.deepEqual(mount('preferences','FR','format de date').count,{visible:1,total:1});
 assert.deepEqual(mount('preferences','EN','does not exist').count,{visible:0,total:1});
 const security=mount('security','FR','e-mail verifie');
 assert.equal(security.controls.length,4);
 assert.match(security.html,/data-first-search="true"[\s\S]*aria-label="Rechercher dans la sécurité"/);
 assert.match(security.html,/Verified MFA fixture/);
 assert.deepEqual(security.count,{visible:1,total:1});
 assert.equal(mount('security','EN','Email verified',{securityUnavailable:true}).count,undefined);
});

test('a verified account register is required at render and use time for export and copy',async()=>{
 const incomplete=mount('access','EN','',{grantsComplete:false});
 assert.ok(incomplete.exportPolicy);
 assert.equal(incomplete.exportPolicy.allowed,false);
 assert.equal(incomplete.exportPolicy.copy.allowed,false);

 const verified=mount('access','FR');
 assert.ok(verified.exportPolicy);
 assert.equal(verified.exportPolicy.allowed,true);
 assert.equal(verified.exportPolicy.copy.allowed,true);
 await verified.exportPolicy.authorize();
 await verified.exportPolicy.copy.authorize();

 for(const flags of [{freshGrantsComplete:false},{freshDifferentTenant:true}]){
  const stale=mount('access','FR','',flags);
  assert.ok(stale.exportPolicy);
  assert.equal(stale.exportPolicy.allowed,true);
  await assert.rejects(stale.exportPolicy.authorize(),/Export non autorisé/);
  await assert.rejects(stale.exportPolicy.copy.authorize(),/La source des accès du compte est indisponible/);
 }
});
