import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {ptfChapters,ptfEditableFields,ptfMissingFields,comparePtfContent} from '../../src/lib/business/ptf.ts';
import * as editorCopy from '../../src/lib/business/ptfEditorCopy.ts';
import * as navigation from '../../src/lib/business/ptfDocumentNavigation.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {businessCommandModules,validateBusinessCommand} from '../../src/lib/business/command.ts';
test('PTF has the eleven requested chapters, including every identification field',()=>{
 assert.deepEqual(ptfChapters.map(c=>c.id),['identification','context','references','technical','organization','resources','planning','quality','management','financial','conditions']);
 assert.equal(ptfChapters[0].fields.length,9);
 assert.equal(new Set(ptfChapters.flatMap(c=>c.fields).map(f=>f.key)).size,ptfChapters.flatMap(c=>c.fields).length);
});
test('every field has guidance, rationale, example, source, required metadata and object link',()=>{
 for(const c of ptfChapters)for(const f of c.fields){for(const key of ['label','what','why','example','source','linkedObject'] as const)assert.ok(f[key].trim(),`${c.id}/${f.key}/${key}`);assert.equal(typeof f.required,'boolean');}
});
test('identity, signatures and canonical prices cannot be edited as free text',()=>{
 for(const key of ['reference','client','opportunity','author','verifier','approver','amount','currency','validity'])assert.equal(ptfEditableFields.some(f=>f.key===key),false);
 const sql=readFileSync(new URL('../../supabase/migrations/20261012095833_p6one_ptf_guided_versions.sql',import.meta.url),'utf8');
 const whitelist=sql.split('e.key<>ALL(ARRAY[')[1].split(']))')[0];
 assert.deepEqual([...whitelist.matchAll(/'([^']+)'/g)].map(m=>m[1]).sort(),ptfEditableFields.map(f=>f.key).sort());
});
test('incomplete draft stays incomplete; examples never become a default',()=>{
 assert.equal(ptfMissingFields({}).length,7);assert.equal(ptfMissingFields({object:'  '}).length,7);
 const complete=Object.fromEntries(ptfEditableFields.filter(f=>f.required).map(f=>[f.key,'Fixture explicitement saisie']));assert.equal(ptfMissingFields(complete).length,0);
});
test('version comparison uses canonical fields and does not mutate snapshots',()=>{
 const before=Object.freeze({object:'Version A',scope:'Lot A'}),after=Object.freeze({object:'Version B',scope:'Lot A'});
 assert.deepEqual(comparePtfContent(before,after),[{key:'object',label:'Objet de la proposition',before:'Version A',after:'Version B'}]);
});
test('PTF actions are backend-capability gated and retain canonical form/tenant boundaries',()=>{
 const docs=readFileSync(new URL('../../src/components/p6/P6CommercialDocuments.tsx',import.meta.url),'utf8');
 const editor=readFileSync(new URL('../../src/components/p6/P6PtfSheet.tsx',import.meta.url),'utf8');
 const route=readFileSync(new URL('../../src/app/api/organizations/[orgId]/business/route.ts',import.meta.url),'utf8');
 assert.match(docs,/ptfEnabled\?/);assert.match(editor,/P6BusinessForm/);assert.match(editor,/revision:selected\.revision/);
 assert.match(editor,/setLockedVersion\(structuredClone\(selected\)\)/);assert.match(editor,/\(editing\|\|pending\)&&lockedVersion\?lockedVersion/);
 assert.match(route,/sameOriginBusinessRequest/);assert.match(route,/p_tenant:tenant.id/);assert.doesNotMatch(editor,/service_role|localStorage/);
});
test('PTF commands use Commerce scope and do not allow actor or tenant substitution',()=>{
 const body={operation:'CREATE_PTF',targetId:'11111111-1111-4111-8111-111111111111',requestId:'22222222-2222-4222-8222-222222222222',payload:{},reason:'Fixture locale'};
 assert.equal(validateBusinessCommand(body).operation,'CREATE_PTF');assert.deepEqual(businessCommandModules('APPROVE_PTF',{}),['commerce']);
 assert.throws(()=>validateBusinessCommand({...body,actorId:'invented'}),/VALIDATION_ERROR/);assert.throws(()=>validateBusinessCommand({...body,tenantId:'invented'}),/VALIDATION_ERROR/);
});
test('PTF creation reloads the latest page, while edits and decisions retain the current page',()=>{
 const editor=readFileSync(new URL('../../src/components/p6/P6PtfSheet.tsx',import.meta.url),'utf8');
 const execute=editor.slice(editor.indexOf('async function execute('),editor.indexOf('function readonlyValue('));
 assert.match(editor,/queryKey:\[\.\.\.ptfQueryKey,offset\]/);
 assert.match(execute,/const createsVersion=operation==='CREATE_PTF'\|\|operation==='CREATE_PTF_VERSION';\s*if\(createsVersion\)await queryClient\.invalidateQueries\(\{queryKey:ptfQueryKey,refetchType:'none'\}\);\s*onHistoryChange\(\{offset:createsVersion\?0:offset,versionId:result\.id,compareId:createsVersion\?null:compareId\}\);/);
 assert.equal(execute.match(/onHistoryChange\(/g)?.length,1);
 assert.match(execute,/if\(!createsVersion\|\|offset===0\)await query\.refetch\(\);/);
 assert.match(editor,/const matchingVersions=selectedId\?data\?\.versions\.filter\(v=>v\.id===selectedId\):undefined;/);
 assert.match(editor,/selectedId\?matchingVersions\?\.length===1\?matchingVersions\[0\]:undefined:data\?\.versions\[0\]/);
});

test('the localized chapter catalogue keeps every canonical field and translates guidance without changing submission requirements',()=>{
 const fr=editorCopy.getPtfEditorChapters('FR'),en=editorCopy.getPtfEditorChapters('EN');
 assert.deepEqual(fr.map(chapter=>chapter.id),ptfChapters.map(chapter=>chapter.id));
 assert.deepEqual(en.map(chapter=>chapter.id),ptfChapters.map(chapter=>chapter.id));
 for(const [index,original] of ptfChapters.entries()){
  assert.notEqual(en[index].purpose,original.purpose);
  assert.deepEqual(en[index].fields.map(field=>[field.key,field.required]),original.fields.map(field=>[field.key,field.required]));
  assert.deepEqual(fr[index].fields.map(field=>field.label),original.fields.map(field=>field.label));
  for(const field of original.fields){
   const localized=en[index].fields.find(candidate=>candidate.key===field.key);
   assert.ok(localized?.label&&localized.source&&localized.linkedObject);
   for(const key of ['what','why','example','source'] as const)assert.notEqual(localized[key],field[key],field.key);
   assert.doesNotMatch(localized.linkedObject,/^[A-Z_]+$/);
  }
 }
 const {getPtfEditorCopy,ptfEditorError}=editorCopy;
 assert.equal(getPtfEditorCopy('EN').quantityValue('123456789012.012345'),'123,456,789,012.012345');
 assert.equal(getPtfEditorCopy('FR').quantityValue('123456789012.012345'),'123\u202f456\u202f789\u202f012,012345');
 assert.equal(getPtfEditorCopy('EN').quantityValue(''),'Not entered');
 assert.match(ptfEditorError(Object.assign(Error('French'),{code:'PTF_STALE_REVISION'}),'EN'),/Reload it before editing/);
 assert.match(ptfEditorError(Object.assign(Error('French'),{code:'GRANT_DENIED'}),'EN'),/current access/);
 assert.doesNotMatch(ptfEditorError(Error('private upstream detail'),'EN'),/private upstream detail/);
});

test('the active PTF editor localizes a real draft, submits exact fields and retains the draft after a governed refusal',async()=>{
 const sheet=readFileSync('src/components/p6/P6PtfSheet.tsx','utf8');
 const compiled=ts.transpileModule(sheet,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const fallback=createRequire(import.meta.url);
 const quote='11111111-1111-4111-8111-111111111111',versionId='22222222-2222-4222-8222-222222222222';
 const identity={reference:'DEV-221',client:'Example client',opportunity:null,amount:1234.56,currency:'EUR',validity:'2026-02-24',costingStatus:'PUBLISHED',saleLines:[{lot:'A',designation:'Example service',quantity:'1200.012345',unit:'h',unitSalePrice:'12.34'}]};
 const draft={id:versionId,version:2,revision:4,status:'DRAFT',source_stale:false,identity_snapshot:identity,
  content:{object:'Scope agreed',scope:'Defined package'},created_at:'2026-02-12T09:30:00.000Z',created_by:'Test author'};
 type CommandArgs=[operation:string,id:string,payload:Record<string,unknown>,reason:string];
 type TestForm={dirty:boolean;valid:boolean;submitLabel:string;onSave:()=>Promise<void>;onCancel:()=>void};
 type Control=(event:{target:{value:string}})=>void;
 const container=({children,title}:React.PropsWithChildren<{title?:string}>)=>React.createElement('section',null,title,children);
 const heading=({label}: {label:string})=>React.createElement('span',null,label);
 const properties=({items}:{items:{label:string;value:string}[]})=>React.createElement('dl',null,...items.map(item=>React.createElement('div',{key:item.label},item.label,' ',item.value)));
 function harness(language:'FR'|'EN',{canWrite=true,canApprove=false,status='DRAFT',sourceStale=false,complete=false}:{
  canWrite?:boolean;canApprove?:boolean;status?:'DRAFT'|'SUBMITTED'|'VALIDATED';sourceStale?:boolean;complete?:boolean;
 }={}){
  const calls:CommandArgs[]=[],state:unknown[]=[];
  const controls=new Map<string,Control>();
  let hook=0,form:TestForm|undefined,fail=true;
  function useState<T>(initial:T){
   const index=hook++;
   if(index===state.length)state.push(initial);
   const set=(next:T|((current:T)=>T))=>{state[index]=typeof next==='function'?(next as (current:T)=>T)(state[index] as T):next;};
   return [state[index] as T,set] as const;
  }
  const capture=(factory:typeof jsxRuntime.jsx)=>(type:React.ElementType,props:{children?:React.ReactNode;id?:string;onChange?:Control;onClick?:Control},key?:React.Key)=>{
   if(type==='button'&&typeof props.children==='string'&&props.onClick)controls.set(props.children,props.onClick);
   if(type==='textarea'&&props.id&&props.onChange)controls.set(props.id,props.onChange);
   if(type==='input'&&props.onChange)controls.set('reason',props.onChange);
   return factory(type,props,key);
  };
  const content=complete?Object.fromEntries(ptfEditableFields.filter(field=>field.required).map(field=>[field.key,'Proof from fixture'])):draft.content;
  const version={...draft,status,source_stale:sourceStale,content};
  const data={ptfV1:true,total:1,versions:[version],canWrite,canApprove};
  const deps:Record<string,unknown>={
   react:{useState},
   'react/jsx-runtime':{...jsxRuntime,jsx:capture(jsxRuntime.jsx),jsxs:capture(jsxRuntime.jsxs)},
   '@tanstack/react-query':{useQueryClient:()=>({invalidateQueries:async()=>{}}),useQuery:()=>({isSuccess:true,isFetchedAfterMount:true,data,refetch:async()=>{}})},
   '@/lib/business/ptf':{ptfMissingFields,comparePtfContent},'@/lib/business/ptfEditorCopy':editorCopy,
   '@/lib/business/ptfDocumentNavigation':navigation,'@/lib/p6-ui/formatters':formatters,
   './P6Primitives':{P6Drawer:container,P6Accordion:container,P6EmptyState:container,P6Button:'button',P6PropertyGrid:properties},
   './P6BusinessBadge':{P6SemanticBadge:heading},
   './P6BusinessForm':{P6BusinessForm:({children,...props}:React.PropsWithChildren<TestForm>)=>{
    form=props;
    return React.createElement('form',null,children,React.createElement('button',{disabled:!props.valid},props.submitLabel));
   }},
   './P6DataTable':{P6DataTable:({label,rows,columns}:{label:string;rows:object[];columns:{render?:(row:object)=>React.ReactNode}[]})=>
    React.createElement('div',null,label,...rows.flatMap(row=>columns.map(column=>column.render?.(row))))},
   './p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
   './P6TenantContext':{useP6Tenant:()=>({active:{slug:'asteria-industries'},allowedModules:['commerce']})},
  };
  const command=async(...args:CommandArgs)=>{
   calls.push(args);
   if(fail)throw Object.assign(Error('Message du service'),{code:'PTF_STALE_REVISION'});
   return {id:versionId};
  };
  const exports:Record<string,React.ComponentType<Record<string,unknown>>>={};
  new Function('require','exports',compiled)((key:string)=>deps[key]??(key.startsWith('.')||key.startsWith('@/')?{}:fallback(key)),exports);
  const render=():{html:string;form:TestForm|undefined}=>{
   hook=0;
   form=undefined;
   controls.clear();
   const html=renderToStaticMarkup(React.createElement(exports.P6PtfSheet,{
    orgId:'asteria-industries',quoteId:quote,source:{document:null,version:null,offset:0},
    history:{offset:0,versionId,compareId:null},onHistoryChange:()=>{},command,
   }));
   return {html,form};
  };
  const trigger=(name:string,value='')=>{const control=controls.get(name);assert.ok(control,name);control({target:{value}});};
  return {render,trigger,calls,allowCommand:()=>{fail=false;}};
 }
 const english=harness('EN');
 const viewing=english.render();
 assert.match(viewing.html,/Technical and financial proposal/);
 assert.match(viewing.html,/Snapshot sales items1,200\.012345 h/);
 assert.match(viewing.html,/€1,234\.56/);
 assert.doesNotMatch(viewing.html,/Objet de la proposition|Soumettre pour validation|Submit for validation/);
 english.trigger('Edit version');
 const draftView=english.render();
 assert.equal(draftView.form?.valid,false);
 assert.match(draftView.html,/Proposal purpose/);
 assert.match(draftView.html,/Help · Payment terms/);
 assert.match(draftView.html,/Enter a reason/);
 assert.match(draftView.html,/5 required fields are still missing/);
 assert.doesNotMatch(draftView.html,/textarea[^>]+id="ptf-(reference|amount|validity)"/);
 english.trigger('ptf-object','Revised scope');
 english.trigger('reason','Clarifying the delivery');
 const dirty=english.render().form;
 assert.ok(dirty?.valid&&dirty.dirty);
 assert.equal(dirty.submitLabel,'Save draft');
 await assert.rejects(dirty.onSave(),/Reload it before editing/);
 assert.deepEqual(english.calls[0],['SAVE_PTF',versionId,{content:{object:'Revised scope',scope:'Defined package'},revision:4},'Clarifying the delivery']);
 assert.match(english.render().html,/Revised scope/);
 english.allowCommand();
 await dirty.onSave();
 assert.equal(english.render().form,undefined);

 const french=harness('FR');
 assert.match(french.render().html,/Objet de la proposition/);
 french.trigger('Modifier la version');
 assert.match(french.render().html,/Il reste 5 champs obligatoires/);
 assert.match(french.render().html,/Enregistrer le brouillon/);
 const submitted=harness('EN',{canWrite:false,canApprove:true,status:'SUBMITTED'});
 submitted.render();
 submitted.trigger('Validate');
 assert.match(submitted.render().html,/locks the saved content/);
 assert.equal(submitted.render().form?.submitLabel,'Validate');
 const stale=harness('EN',{canWrite:false,canApprove:true,status:'SUBMITTED',sourceStale:true});
 const staleView=stale.render();
 assert.match(staleView.html,/Sources have changed/);
 assert.doesNotMatch(staleView.html,/>Edit version<|>Validate</);
 const ready=harness('EN',{complete:true});
 assert.match(ready.render().html,/>Submit for validation</);
});
