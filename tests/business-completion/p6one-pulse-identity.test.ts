import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {pulseChatProjectReference,pulseChatSources} from '../../src/lib/business/pulseChatContext.ts';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {legacyAutomationDestination} from '../../src/lib/business/assistantPreparationContext.ts';
import {navigationEntryForPath,visibleBusinessNavigation} from '../../src/lib/business/navigation.ts';

test('P6ONE AI remains the product while the conversational assistant is P6ONE Pulse',()=>{
 const assistant=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(assistant,/title="P6ONE Pulse"/);
 assert.match(assistant,/Assistant conversationnel de P6ONE AI/);
 assert.doesNotMatch(assistant,/P6ONE AI Assistant/);
 const project=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(project,/P6PulseIcon[\s\S]+?Préparer le résumé avec P6ONE Pulse/);
 const resource=readFileSync('src/components/hr/Resource360.tsx','utf8');
 assert.match(resource,/P6PulseIcon[\s\S]+?Préparer la lecture des absences avec P6ONE Pulse/);
});

test('P6ONE AI navigation requires both its entitlement and access to canonical document sources',()=>{
 assert.equal(visibleBusinessNavigation(['ai']).some(entry=>entry.key==='ai'),false);
 assert.equal(visibleBusinessNavigation(['documents']).some(entry=>entry.key==='ai'),false);
 assert.equal(visibleBusinessNavigation(['ai','documents']).find(entry=>entry.key==='ai')?.href,'/p6one-ai');
 assert.equal(navigationEntryForPath('/p6one-ai')?.key,'ai');
});
test('the Pulse pictogram is vector-only and connects exactly six domain nodes',()=>{
 const icon=readFileSync('src/components/branding/P6PulseIcon.tsx','utf8');
 assert.match(icon,/createLucideIcon\('P6Pulse'/);
 assert.equal((icon.match(/key:'domain-[1-6]'/g)??[]).length,6);
 assert.match(icon,/key:'pulse'/);
 assert.doesNotMatch(icon,/<img|\.png|\.jpe?g/i);
});

test('legacy automation links keep the tenant, Pulse source context and ambiguous inputs',()=>{
 const origin='https://preview.example';
 const query={assistant_domain:'ged',assistant_document:['a','b'],ged_view:'analyses'};
 const linked=new URL(legacyAutomationDestination('Nexa Conseil',query,true),origin);
 assert.equal(linked.pathname,'/Nexa%20Conseil/p6one-ai');
 assert.equal(linked.searchParams.get('ai_area'),'pulse');
 assert.deepEqual(linked.searchParams.getAll('assistant_document'),['a','b']);
 const catalogue=new URL(legacyAutomationDestination('nexa',{ged_view:'analyses'},true),origin);
 assert.equal(catalogue.searchParams.get('ai_area'),'agents');
 assert.equal(catalogue.searchParams.get('ged_view'),'analyses');
 const legacy=new URL(legacyAutomationDestination('Nexa Conseil',query,false),origin);
 assert.equal(legacy.pathname,'/Nexa%20Conseil/documents/automatisations');
 assert.deepEqual(legacy.searchParams.getAll('assistant_document'),['a','b']);
});

test('floating Pulse requires the route tenant, both Pulse grants and the current module grant',()=>{
 const source=readFileSync('src/components/platform/P6FloatingAssistant.tsx','utf8');
 const code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 const require=createRequire(import.meta.url);
 function rendered(modules:string[],slug='orion',section='finance',switching=false){
  const exports:Record<string,unknown>={};
  const stubs={
   'next/dynamic':()=>()=>null,
   'next/link':()=>null,
   'next/navigation':{useSearchParams:()=>new URLSearchParams()},
   '@/components/branding/P6PulseIcon':{P6PulseIcon:()=>null},
   '@/components/golden/GoldenPage':{goldenSecondaryButtonClassName:''},
   '@/components/p6/P6Primitives':{P6Button:'button',P6Drawer:'aside',P6Loading:'span'},
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:'tenant',slug},allowedModules:modules,switching})},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>'EN'},
   '@/lib/business/assistantProjectFacts':{assistantProjectId:()=>null},
   '@/lib/business/assistantTopics':{assistantDomains:[]},
   '@/lib/business/navigation':{navigationEntryForPath,visibleBusinessNavigation},
  };
  new Function('require','exports',code)((name:string)=>Object.hasOwn(stubs,name)?stubs[name as keyof typeof stubs]:require(name),exports);
  const Assistant=exports.P6FloatingAssistant as (props:{orgId:string;pathname:string})=>React.ReactNode;
  return renderToStaticMarkup(createElement(Assistant,{orgId:'orion',pathname:'/orion/'+section}));
 }
 const granted=['ai','documents','finance'];
 assert.match(rendered(granted),/aria-label="Open P6ONE AI"/);
 assert.equal(rendered(['finance','documents']),'');
 assert.equal(rendered(['ai','finance']),'');
 assert.equal(rendered(['ai','documents']),'');
 assert.equal(rendered(granted,'nexa'),'');
 assert.equal(rendered(granted,'orion','finance',true),'');
 assert.equal(rendered(granted,'orion','p6one-ai'),'');
});


test('Pulse chat resolves typed subjects through authorized tenant routes and carries the topic into a follow-up',()=>{
 const finance=pulseChatSources('Où vérifier la marge et les risques ?', 'nexa', ['finance','quality','documents']);
 assert.deepEqual(finance?.topic,{domain:'finance',intent:'finance-margin'});
 assert.ok(finance?.links.some(link=>link.href==='/nexa/finance/marges'));
 assert.ok(finance?.links.some(link=>link.href==='/nexa/qualite/risques'));
 assert.equal(finance?.links.some(link=>link.href.includes('/projects')),false);
 const followup=pulseChatSources('Et pour ce mois-ci ?', 'nexa', ['finance'], finance?.topic);
 assert.deepEqual(followup?.links,[{label:'Valorisation et marges',href:'/nexa/finance/marges'}]);
 assert.equal(pulseChatSources('What about margin?', 'nexa', ['documents'], finance?.topic),null);
 assert.equal(pulseChatProjectReference('Please open prj-2026-003.'),'PRJ-2026-003');
 assert.equal(pulseChatProjectReference('Open a project'),null);
});
