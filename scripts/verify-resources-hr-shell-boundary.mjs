import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createServerClient} from '@supabase/ssr';
import {project,target,sql,state} from './resources-hr-runtime.mjs';
import {fixtures} from './resources-hr-fixtures.mjs';

// Actual HTTP route checks using credentials and session cookies produced by
// the normal Supabase SSR sign-in. No JWT generation, browser injection,
// privileged business mutation, provisioning or permission modification.
const folders=['projects','commerce','qualite','finance','documents','pilotage','avant-vente','commandes','prospects','clients'];
const dependencies=['src/components/p6/P6ModuleBoundary.tsx',...folders.map(folder=>'src/app/[orgId]/(protected)/'+folder+'/layout.tsx')];
const sourceHash=createHash('sha256').update(dependencies.map(path=>readFileSync(path)).join('\n')).digest('hex');
const receipt=join(project,'shell-boundary-proof.json');
const previous=existsSync(receipt)?JSON.parse(readFileSync(receipt,'utf8')):null;
if(previous?.target&&previous.target!==target)throw Error('RH_TARGET_MISMATCH');
if(previous?.status==='PASS'&&previous.sourceHash===sourceHash){console.log('RH_SHARED_SHELL_BOUNDARY_ACQUIRED_NO_REPLAY');process.exit(0);}
const checks=previous?.sourceHash===sourceHash?previous.checks:[];
let stage='target',lastHttp=null;
const persist=status=>{const temporary=receipt+'.'+process.pid+'.tmp';writeFileSync(temporary,JSON.stringify({target,status,sourceHash,stage,checks,lastHttp,businessE2E:'NOT_CERTIFIED_BY_ROUTE_GUARD'},null,2));renameSync(temporary,receipt);};
const step=async(name,run)=>{if(checks.some(check=>check.name===name&&check.status==='PASS'))return;stage=name;await run();checks.push({name,status:'PASS'});persist('IN_PROGRESS');console.log(name+'=PASS');};
async function normalSession(label){
 const config=state(),credential=fixtures().accounts[label],jar=new Map();
 const client=createServerClient(config.origin,config.anon,{cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:cookies=>{for(const cookie of cookies)jar.set(cookie.name,cookie.value);}}});
 const signed=await client.auth.signInWithPassword({email:credential.email,password:credential.password});
 if(signed.error||signed.data.user?.id!==credential.id)throw Error('RH_NORMAL_LOGIN_FAILED');
 return {client,header:()=>[...jar].map(([name,value])=>name+'='+value).join('; ')};
}
try{
 if(target!=='p6one_resources_hr_20261022'||sql('SELECT current_database()')!==target)throw Error('RH_TARGET_MISMATCH');
 const writer=await normalSession('writer');
 const read=async(actor,path)=>{const response=await fetch('http://127.0.0.1:3003/qa-rh-a'+path,{headers:{Cookie:actor.header()},redirect:'manual',signal:AbortSignal.timeout(45000)}),body=await response.text();lastHttp={path,status:response.status,denied:/Accès refusé/.test(body),requiresLogin:response.headers.get('location')?.startsWith('/login')===true,verificationUnavailable:body.includes('Vérification des accès indisponible'),sourceError:body.includes('Impossible de charger Portefeuille projets')};return {status:response.status,body};};
 for(const folder of folders)await step('RH_SHELL_DIRECT_'+folder.toUpperCase().replaceAll('-','_')+'_DENIED',async()=>{
  const moduleKey=folder==='qualite'?'quality':['avant-vente','commandes','prospects','clients'].includes(folder)?'commerce':folder;
  const decision=await writer.client.rpc('p6one_authorize',{p_organization_id:fixtures().tenantA,p_module_key:moduleKey,p_permission_key:'READ'});
  assert.equal(decision.error,null);assert.equal(decision.data,false);
  const result=await read(writer,folder==='pilotage'?'/pilotage/rapports':'/'+folder);assert.equal(result.status,200);assert.match(result.body,/Accès refusé/);assert.doesNotMatch(result.body,/Impossible de charger Portefeuille projets/);
 });
 // Client AuthGuard renders its loading state before hydration. Its sidebar
 // cannot be asserted from response HTML; that is a separate browser proof.
 await step('RH_SHELL_WRITER_RESOURCES_REMAINS_ALLOWED',async()=>{const decision=await writer.client.rpc('p6one_authorize',{p_organization_id:fixtures().tenantA,p_module_key:'resources',p_permission_key:'READ'});assert.equal(decision.error,null);assert.equal(decision.data,true);const result=await read(writer,'/rh');assert.equal(result.status,200);assert.doesNotMatch(result.body,/Ce module n’est pas autorisé/);assert.equal(lastHttp.verificationUnavailable,false);});
 const authority=await normalSession('platform');
 for(const folder of ['commerce','projects','qualite'])await step('RH_SHELL_EXISTING_AUTHORITY_'+folder.toUpperCase()+'_ALLOWED',async()=>{const decision=await authority.client.rpc('p6one_authorize',{p_organization_id:fixtures().tenantA,p_module_key:folder==='qualite'?'quality':folder,p_permission_key:'READ'});assert.equal(decision.error,null);assert.equal(decision.data,true);const result=await read(authority,'/'+folder);assert.equal(result.status,200);assert.doesNotMatch(result.body,/Ce module n’est pas autorisé/);assert.equal(lastHttp.verificationUnavailable,false);});
 persist('PASS');console.log(JSON.stringify({status:'PASS',checks:checks.length,scope:'server module boundary only; source availability and browser proofs separate'}));
}catch(error){persist('FAIL');console.log(JSON.stringify({status:'FAIL',stage,lastHttp,type:error?.name,code:/^RH_[A-Z_]+$/.test(error?.message??'')?error.message:'RH_SHELL_BOUNDARY_ASSERTION_FAILED'}));process.exitCode=1;}
