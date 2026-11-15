import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as securityCopy from '../../src/components/profile/profileSecurityCopy.ts';
import * as userSettings from '../../src/components/profile/UserSettingsCopy.ts';
import * as personalCopy from '../../src/components/profile/profilePersonalCopy.ts';
import * as formatter from '../../src/lib/p6-ui/formatters.ts';
import * as sections from '../../src/lib/profile/profileWorkspaceSection.ts';
import {parsePersonalProfile,type ProfileModel} from '../../src/lib/profile/profileContract.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const workspacePath='src/components/profile/ProfileWorkspace.tsx';
const compiled=ts.transpileModule(readFileSync(workspacePath,'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
}).outputText;
const original:ProfileModel={
 personal:{firstName:'Initial',lastName:'Owner',displayName:'Recorded owner',phone:'555-001'},
 account:{email:'profile@example.invalid',status:'active',createdAt:'2026-08-15T11:00:00Z',lastSignIn:null,founder:false},
 organizations:[],grants:[],privacy:[],preferences:{language:'en',theme:'system',dateFormat:'yyyy-MM-dd',timezone:'UTC'},
 security:{aal:'AAL1',methods:[]},sessionHistory:{state:'ready',rows:[]},unavailable:[],canSave:true,
};
type Form={dirty:boolean;valid:boolean;disabledReason?:string;onSave:()=>Promise<void>;onCancel:()=>void};
const fallback=createRequire(import.meta.url);

function mount(language:'EN'|'FR',options:{request?:typeof fetch;decide?:()=>Promise<boolean>}={}){
 const states:unknown[]=[],refs:{current:unknown}[]=[],inputs=new Map<string,(value:string)=>void>(),buttons=new Map<string,()=>void>();
 const navigation={focus:0,refresh:0,discard:0};
 let stateIndex=0,refIndex=0,form:Form|undefined,query=new URLSearchParams('keep=other-context');
 let sectionChange:((section:sections.ProfileSection)=>void)|undefined;
 const container=({children,title}:React.PropsWithChildren<{title?:string}>)=>React.createElement('section',null,title,children);
 const capture=(create:typeof jsxRuntime.jsx)=>(type:React.ElementType,props:{
  name?:string;onChange?:(event:{target:{value:string}})=>void;ref?:{current:unknown};
 },key?:React.Key)=>{
  const change=props.onChange;
  if(type==='input'&&props.name&&change)inputs.set(props.name,value=>change({target:{value}}));
  if(type==='div'&&props.ref)props.ref.current={querySelector:()=>({focus:()=>{navigation.focus++;}})};
  return create(type,props,key);
 };
 const dependencies:Record<string,unknown>={
  react:{...React,useMemo:(factory:()=>unknown)=>factory(),
   useState:(initial:unknown)=>{
    const i=stateIndex++;
    if(!(i in states))states[i]=initial;
    return [states[i],(value:unknown)=>{states[i]=typeof value==='function'?value(states[i]):value;}];
   },useRef:(initial:unknown)=>{const i=refIndex++;return refs[i]??(refs[i]={current:initial});}},
  'react/jsx-runtime':{...jsxRuntime,jsx:capture(jsxRuntime.jsx),jsxs:capture(jsxRuntime.jsxs)},
  'next/navigation':{useSearchParams:()=>query,useRouter:()=>({refresh:()=>{navigation.refresh++;}})},
  '@/components/golden/GoldenPage':{GoldenBlock:container,useGoldenDiscardChanges:()=>({request:()=>{
   navigation.discard++;
   return options.decide?.()??Promise.resolve(false);
  }})},
  '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:(defaults:Record<string,string>)=>[
   readWorkspaceQuery(query,defaults),(updates:Record<string,string>)=>{query=new URLSearchParams(mergeWorkspaceQuery(query,defaults,updates));},
  ]},
  '@/components/p6/P6Primitives':{
   P6Button:({children,onClick,disabled}:React.PropsWithChildren<{onClick:()=>void;disabled?:boolean}>)=>{
    if(typeof children==='string'&&onClick&&!disabled)buttons.set(children,onClick);
    return React.createElement('button',{disabled},children);
   },
   P6PageHeader:container,P6CoverageNotice:container,P6StatusBadge:()=>null,
   P6Tabs:({onChange,value}:{onChange:(next:sections.ProfileSection)=>void;value:string})=>{
    sectionChange=onChange;
    return React.createElement('nav',{'data-section':value});
   },
  },
  '@/components/p6/P6BusinessForm':{P6BusinessForm:({children,...props}:React.PropsWithChildren<Form>)=>{
   form=props;
   return React.createElement('form',null,children,props.disabledReason);
  }},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
  '@/components/p6/P6TenantContext':{useP6Tenant:()=>({})},
  '@/lib/AuthContext':{useAuth:()=>({rawUser:{id:'fixture-owner'},refreshUser:async()=>{navigation.refresh++;},isLoadingAuth:false})},
  '@/lib/auth/useAccountAvatar':{useAccountAvatar:()=>({})},'@/lib/useThemePreference':{useThemePreference:()=>['system',()=>true]},
  '@/lib/profile/profileWorkspaceSection':sections,'@/lib/profile/preferences':{validTimezone:()=>true},
  '@/lib/profile/settingsPreferences':{profileNotificationDestinations:()=>({state:'empty',destinations:[]})},
  '@/lib/p6-ui/formatters':formatter,'@/lib/p6-ui/timezones':{timezoneOptions:()=>[]},
  './profileSecurityCopy':securityCopy,'./profilePersonalCopy':personalCopy,'./UserSettingsCopy':userSettings,
  './ProfileAvatarEditor':{ProfileAvatarEditor:()=>null},'./ProfileSessionHistory':{ProfileSessionHistory:()=>null},
  './MfaSecurityPanel':{default:()=>null},'@/components/ui/PageHelp':{default:()=>null},
 };
 const exports:Record<string,React.ComponentType<Record<string,unknown>>>={};
 const request=options.request??(async()=>assert.fail('Unexpected profile request'));
 new Function('require','exports','fetch','requestAnimationFrame',compiled)(
  (id:string)=>dependencies[id]??(id.startsWith('.')||id.startsWith('@/')?{}:fallback(id)),exports,request,(callback:()=>void)=>callback(),
 );
 function render(model=original):{html:string;form:Form|undefined}{
  stateIndex=0;refIndex=0;form=undefined;buttons.clear();inputs.clear();
  const html=renderToStaticMarkup(React.createElement(exports.ProfileWorkspace,{model}));
  return {html,form};
 }
 return {render,navigation,query:()=>query,select:(section:sections.ProfileSection)=>{assert.ok(sectionChange);sectionChange(section);},
  click:(label:string)=>{const action=buttons.get(label);assert.ok(action,label);action();},
  write:(field:string,value:string)=>{const action=inputs.get(field);assert.ok(action,field);action(value);}};
}

const flushed=()=>new Promise<void>(done=>setImmediate(done));

test('the mounted Profile Personal draft survives a refused tab change and clears only after a confirmed discard',async()=>{
 const first=Promise.withResolvers<boolean>();
 let answer=first.promise;
 const view=mount('EN',{decide:()=>answer});
 assert.match(view.render().html,/Personal information/);
 view.click('Edit');view.render();
 view.write('displayName','Draft display name');
 assert.equal(view.render().form?.dirty,true);
 view.select('security');
 view.select('privacy');
 assert.equal(view.navigation.discard,1);
 assert.equal(view.query().get('profile_section'),null);
 first.resolve(false);
 await flushed();
 assert.equal(view.navigation.focus,1);
 assert.match(view.render().html,/Draft display name/);

 answer=Promise.resolve(true);
 view.select('security');await flushed();
 assert.equal(view.query().get('profile_section'),'security');
 assert.equal(view.query().get('keep'),'other-context');
 assert.equal(view.navigation.discard,2);
 view.render();view.select('personal');
 const returned=view.render();
 assert.equal(returned.form,undefined);
 assert.match(returned.html,/Recorded owner/);
 assert.doesNotMatch(returned.html,/Draft display name/);
});

test('the real Personal editor blocks stale inputs and keeps a refused save open with the same values',async()=>{
 const response=Promise.withResolvers<Response>(),calls:unknown[]=[];
 let pending=response.promise;
 const view=mount('FR',{request:async(input,init)=>{
  assert.equal(input,'/api/account/profile');
  assert.equal(init?.method,'POST');
  calls.push(parsePersonalProfile(JSON.parse(String(init.body))));
  return pending;
 }});
 view.render();view.click('Modifier');view.render();view.write('phone','555-999');
 const updated={...original,personal:{...original.personal,displayName:'Newly recorded owner',phone:'555-777'}};
 const stale=view.render(updated);
 assert.ok(stale.form);
 assert.match(stale.html,/Les informations enregistrées ont changé/);
 assert.match(stale.html,/555-999/);
 assert.equal(stale.form.valid,false);
 await assert.rejects(stale.form.onSave(),/Annulez ce brouillon/);
 assert.equal(calls.length,0);
 stale.form.onCancel();
 view.render(updated);view.click('Modifier');
 assert.match(view.render(updated).html,/555-777/);
 view.write('displayName','Actual updated draft');
 const ready=view.render(updated).form;
 assert.ok(ready?.valid);
 const saving=ready.onSave();
 view.select('security');
 assert.equal(view.query().has('profile_section'),false);
 assert.equal(view.navigation.focus,1);
 response.resolve(Response.json({verified:false},{status:409}));
 await assert.rejects(saving,/L’enregistrement du profil n’a pas pu être confirmé/);
 assert.match(view.render(updated).html,/Actual updated draft/);
 assert.equal(view.navigation.refresh,0);
 pending=Promise.resolve(Response.json({verified:true}));
 await view.render(updated).form?.onSave();
 assert.equal(view.render(updated).form,undefined);
 assert.deepEqual(calls,[{...updated.personal,displayName:'Actual updated draft'},{...updated.personal,displayName:'Actual updated draft'}]);
 assert.equal(view.navigation.refresh,2);
 assert.match(readFileSync('src/app/profile/page.tsx','utf8'),/<ProfileWorkspace model=\{model\}/);
});
