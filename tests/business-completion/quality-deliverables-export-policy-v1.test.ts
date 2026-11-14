import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import ts from 'typescript';
import * as authority from '../../src/lib/business/qualityDeliverablesExportAuthority.ts';
import {qualityDeliverablesAuthority,requestQualityDeliverablesAuthority} from '../../src/lib/business/qualityDeliverablesExportAuthority.ts';

const tenant='11111111-1111-4111-8111-111111111111';
const context={tenants:[{id:tenant,slug:'asteria'}],allowedModules:['quality']};
function load<T>(file:string,dependencies:Record<string,unknown>):T{
 const source=readFileSync(file,'utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(compiled.diagnostics?.length,0);
 const fallback=createRequire(import.meta.url),exports={};
 new Function('require','exports',compiled.outputText)((key:string)=>dependencies[key]??fallback(key),exports);
 return exports as T;
}

test('Quality deliverables copy and export use independent exact fresh authority',async()=>{
 const decisions:string[]=[];
 const guards:Record<string,unknown>[]=[];
 const dependencies={
  context:async()=>context,
  decide:async(_organizationId:string,permission:'READ'|'EXPORT')=>{decisions.push(permission);return {data:true,error:null};},
  guard:async(input:Record<string,unknown>)=>{guards.push(input);},
 };
 assert.deepEqual(await qualityDeliverablesAuthority('asteria','read',dependencies),{canRead:true,canExport:false});
 assert.deepEqual(decisions,['READ']);
 assert.deepEqual(guards,[{orgId:tenant,module:'quality',submodule:'quality.deliverables',action:'view',authorizeMembershipRoles:false}]);
 decisions.length=0;guards.length=0;
 assert.deepEqual(await qualityDeliverablesAuthority(tenant,'export',dependencies),{canRead:true,canExport:true});
 assert.deepEqual(decisions,['READ','EXPORT']);
 assert.deepEqual(guards.map(row=>row.action),['view','export']);
 assert.ok(guards.every(row=>row.submodule==='quality.deliverables'&&row.authorizeMembershipRoles===false));
});

test('export fails closed without Quality READ, EXPORT or the exact effective guard',async()=>{
 const base={context:async()=>context,guard:async()=>{}};
 for(const denied of ['READ','EXPORT'] as const){
  const calls:string[]=[];
  await assert.rejects(qualityDeliverablesAuthority('asteria','export',{...base,
   decide:async(_id,permission)=>{calls.push(permission);return {data:permission!==denied,error:null};},
  }),new RegExp(`QUALITY_${denied}_DENIED`));
  assert.deepEqual(calls,denied==='READ'?['READ']:['READ','EXPORT']);
 }
 await assert.rejects(qualityDeliverablesAuthority('foreign','read',{...base,decide:async()=>({data:true,error:null})}),/QUALITY_READ_DENIED/);
 await assert.rejects(qualityDeliverablesAuthority('asteria','export',{...base,decide:async()=>({data:true,error:null}),guard:async input=>{
  if(input.action==='export')throw Error('EXACT_GRANT_DENIED');
 }}),/EXACT_GRANT_DENIED/);
});

test('the client requests no-store decisions for the exact action and rejects malformed success',async()=>{
 const seen:string[]=[];
 const request=async(input:RequestInfo|URL,init?:RequestInit)=>{
  seen.push(String(input));
  assert.deepEqual(init,{cache:'no-store',credentials:'same-origin'});
  return Response.json({canRead:true,canExport:String(input).endsWith('action=export')});
 };
 assert.equal(await requestQualityDeliverablesAuthority('asteria','read',request as typeof fetch),true);
 assert.equal(await requestQualityDeliverablesAuthority('asteria','export',request as typeof fetch),true);
 assert.deepEqual(seen,['/api/organizations/asteria/quality/deliverables-authority?action=read','/api/organizations/asteria/quality/deliverables-authority?action=export']);
 await assert.rejects(requestQualityDeliverablesAuthority('asteria','export',async()=>Response.json({canRead:true,canExport:false})),/indisponible/);
 await assert.rejects(requestQualityDeliverablesAuthority('asteria','read',async()=>new Response(null,{status:401})),/Connexion requise/);
 await assert.rejects(requestQualityDeliverablesAuthority('asteria','read',async()=>new Response(null,{status:403})),/Lecture Qualité non autorisée/);
 await assert.rejects(requestQualityDeliverablesAuthority('asteria','export',async()=>new Response(null,{status:403})),/Export non autorisé/);
 await assert.rejects(requestQualityDeliverablesAuthority('asteria','export',async()=>new Response(null,{status:503})),/indisponible/);
});

test('the server route rejects ambiguous actions and maps authentication, denial and outages without fallback',async()=>{
 class Denied extends Error{readonly status:number;constructor(status:number){super('DENIED');this.status=status;}}
 async function execute(options:{url?:string;context?:typeof context|null;read?:boolean;exported?:boolean;rpcError?:boolean;guardStatus?:number}={}){
  const calls:string[]=[];
  const route=load<{GET:(request:Request,context:{params:Promise<{orgId:string}>})=>Promise<Response>}>(
   'src/app/api/organizations/[orgId]/quality/deliverables-authority/route.ts',{
    'next/server':{NextResponse:Response},
    '@/lib/business/qualityDeliverablesExportAuthority':authority,
    '@/lib/server/auth/uiContext':{getUiContext:async()=>{calls.push('context');return options.context===undefined?context:options.context;}},
    '@/lib/supabase/server':{createClient:async()=>({rpc:async(_name:string,args:Record<string,unknown>)=>{
     const permission=String(args.p_permission_key);calls.push(permission);return {data:permission==='READ'?options.read!==false:options.exported!==false,error:options.rpcError?{}:null};
    }})},
    '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:Denied,requireOrganizationAccess:async(input:Record<string,unknown>)=>{
     calls.push(String(input.action));if(options.guardStatus)throw new Denied(options.guardStatus);
    }},
   });
  const response=await route.GET(new Request(options.url??'https://p6one.invalid/api?action=export'),{params:Promise.resolve({orgId:'asteria'})});
  return {response,calls};
 }
 const allowed=await execute();
 assert.equal(allowed.response.status,200);
 assert.deepEqual(allowed.calls,['context','READ','view','EXPORT','export']);
 const duplicate=await execute({url:'https://p6one.invalid/api?action=read&action=export'});
 assert.equal(duplicate.response.status,400);assert.deepEqual(duplicate.calls,[]);
 assert.equal((await execute({context:null})).response.status,401);
 assert.equal((await execute({read:false})).response.status,403);
 assert.equal((await execute({guardStatus:403})).response.status,403);
 assert.equal((await execute({rpcError:true})).response.status,503);
});

test('the mounted route supplies P6DataTable with separate READ copy and EXPORT policies',()=>{
 const page=readFileSync('src/app/[orgId]/(protected)/qualite/livrables/page.tsx','utf8');
 const provider=readFileSync('src/components/quality/QualityDeliverablesExportPolicy.tsx','utf8');
 const route=readFileSync('src/app/api/organizations/[orgId]/quality/deliverables-authority/route.ts','utf8');
 assert.match(page,/QualityDeliverablesExportPolicy orgId=\{orgId\}[^]*?OperationalModulePage[^]*?mode="deliverables"/);
 assert.match(provider,/tenant\.active\.id===orgId\|\|tenant\.active\.slug===orgId/);
 assert.match(provider,/!tenant\.loading&&!tenant\.switching&&!tenant\.error&&tenant\.allowedModules\.includes\('quality'\)/);
 assert.match(provider,/enabled:tenantReady&&read\.isSuccess&&!read\.isFetching&&!read\.isPlaceholderData&&read\.data===true/);
 assert.match(provider,/const exportReady=readReady&&exported\.isSuccess&&!exported\.isFetching&&!exported\.isPlaceholderData&&exported\.data===true/);
 assert.match(provider,/allowed:exportReady[^]*?authorize:async\(\)=>\{await requestQualityDeliverablesAuthority\(orgId,'export'\);\}/);
 assert.match(provider,/copy:\{allowed:readReady,authorize:async\(\)=>\{await requestQualityDeliverablesAuthority\(orgId,'read'\);\}\}/);
 assert.match(route,/p_module_key:'quality',p_permission_key:permission/);
 assert.match(route,/guard:requireOrganizationAccess/);
 assert.match(route,/getAll\('action'\)[^]*?actionValues\.length===1/);
 assert.doesNotMatch(`${page}${provider}${route}`,/service_role|documents\/export-authority/);
});
