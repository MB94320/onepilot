import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pilotageAuthority,pilotageReadAuthority,requestPilotageAuthority} from '../../src/lib/pilotage/authorization.ts';

const readable={tenants:[{id:'tenant-a',slug:'asteria'}],allowedModules:['pilotage']};

test('Pilotage READ resolves only the requested visible tenant and module',async()=>{
 assert.deepEqual(await pilotageReadAuthority('asteria',async()=>readable),{canRead:true,organizationId:'tenant-a'});
 for(const context of [null,{...readable,tenants:[{id:'tenant-b',slug:'orion'}]},{...readable,allowedModules:['projects']}]){
  await assert.rejects(pilotageReadAuthority('asteria',async()=>context));
 }
});

test('READ never implies WRITE or EXPORT and both decisions fail closed',async()=>{
 const permissions:string[]=[];
 const decision=await pilotageAuthority('asteria',{context:async()=>readable,decide:async(id,permission)=>{
  assert.equal(id,'tenant-a');permissions.push(permission);return {data:false,error:null};
 }});
 assert.deepEqual(decision,{canRead:true,canWrite:false,canExport:false});
 assert.deepEqual(permissions.sort(),['EXPORT','WRITE']);
 await assert.rejects(pilotageAuthority('asteria',{context:async()=>readable,decide:async(_id,permission)=>({data:permission==='WRITE',error:permission==='EXPORT'?Error('offline'):null})}),/UNAVAILABLE/);
});

test('client authority requests encode tenant and scope and always bypass caches',async()=>{
 const calls:{url:string;init?:RequestInit}[]=[];
 const request:typeof fetch=async(input,init)=>{calls.push({url:String(input),init});return new Response(JSON.stringify({canRead:true,canWrite:true,canExport:false}));};
 assert.equal((await requestPilotageAuthority('ast eria','reports','write',request)).canWrite,true);
 assert.match(calls[0].url,/\/api\/organizations\/ast%20eria\/pilotage\/authority\?scope=reports&action=write$/);
 assert.equal(calls[0].init?.cache,'no-store');
 assert.equal(calls[0].init?.credentials,'same-origin');
});

test('denied, unavailable and malformed client responses never authorize an action',async()=>{
 for(const response of [new Response('{}',{status:401}),new Response('{}',{status:403}),new Response('{}',{status:503}),new Response(JSON.stringify({canRead:true,canWrite:'true',canExport:false}))]){
  await assert.rejects(requestPilotageAuthority('asteria','objectives','export',async()=>response));
 }
});

test('Pilotage route and page enforce fresh canonical WRITE and scoped EXPORT',()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/pilotage/authority/route.ts','utf8');
 assert.match(route,/p_module_key:'pilotage',p_permission_key:permission/);
 assert.match(route,/module:'pilotage',submodule:submodules\[scope\],action:'export',authorizeMembershipRoles:false/);
 assert.match(route,/dashboard:'Tableau de bord',reports:'Rapports',objectives:'Objectifs'/);
 const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
 assert.match(page,/requestPilotageAuthority\(orgId,mode,'write'\)/);
 assert.ok(page.indexOf('await authorizeWrite();')<page.indexOf('next_project_code'));
 assert.match(page,/P6ExportPolicyProvider value=\{\{allowed:canExport,authorize:authorizeExport,copy:/);
 assert.match(page,/mode === "dashboard"\|\|!canWrite \? undefined/);
 assert.match(page,/disabled=\{!canExport\|\|!visibleRows.length\}/);
});
