import {pulseQuota,pulseRouteDecision} from '../../src/lib/business/pulseAdmission.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import {sameOriginBusinessRequest} from '../../src/lib/business/requestSecurity.ts';
import {pulseBoundedJson} from '../../src/lib/server/pulseProjectAnalysis.ts';
import type * as SecureModule from '../../src/lib/server/pulseProviderConnections';

const require=createRequire(import.meta.url);
const bindings={};
const source=readFileSync('src/lib/server/pulseProviderConnections.ts','utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
new Function('require','exports',code)((name:string)=>name==='server-only'?{}:require(name),bindings);
const {openPulseProviderKey,pulseProviderCommand,pulseProviderConnection,pulseProviderMasterKey,sealPulseProviderKey}=bindings as typeof SecureModule;

const fixtureKey='fixture'+ 'A'.repeat(24);
const master=Buffer.alloc(32,71);
const organization='00000000-0000-4000-8000-000000000001';
const other='00000000-0000-4000-8000-000000000002';
const metadata={
 provider:'openai',model:'gpt-5.4-mini',accountLabel:'Équipe ORION',monthlyLimitCents:750,currency:'EUR',
 status:'configured',updatedAt:'2026-11-30T10:00:00.000Z',
};

test('provider credentials are authenticated, random-nonce sealed and bound to tenant and provider',()=>{
 assert.deepEqual(pulseProviderMasterKey(master.toString('base64url')),master);
 assert.equal(pulseProviderMasterKey('not-an-encryption-key'),null);
 const envelope=sealPulseProviderKey(master,organization,'openai',fixtureKey);
 assert.notEqual(envelope,sealPulseProviderKey(master,organization,'openai',fixtureKey));
 assert.equal(envelope.includes(fixtureKey),false);
 assert.equal(openPulseProviderKey(master,organization,'openai',envelope),fixtureKey);
 assert.throws(()=>openPulseProviderKey(master,other,'openai',envelope),/PROVIDER_CREDENTIAL_UNAVAILABLE/);
 assert.throws(()=>openPulseProviderKey(master,organization,'google',envelope),/PROVIDER_CREDENTIAL_UNAVAILABLE/);
 const tampered=envelope.split('.');
 tampered[3]=(tampered[3][0]==='a'?'b':'a')+tampered[3].slice(1);
 assert.throws(()=>openPulseProviderKey(master,organization,'openai',tampered.join('.')),/PROVIDER_CREDENTIAL_UNAVAILABLE/);
});

test('provider commands validate model, account and cost ceiling and never project credential fields',()=>{
 const {provider,model,accountLabel,monthlyLimitCents}=metadata;
 const input={action:'save',provider,model,accountLabel,monthlyLimitCents,apiKey:fixtureKey};
 assert.equal(pulseProviderCommand(input)?.action,'save');
 assert.equal(pulseProviderCommand({...input,provider:'google'}),null);
 assert.equal(pulseProviderCommand({...input,accountLabel:fixtureKey}),null);
 assert.equal(pulseProviderCommand({...input,model:'sk-credential-like'}),null);
 assert.equal(pulseProviderCommand({...input,monthlyLimitCents:0}),null);
 assert.equal(pulseProviderCommand({...input,monthlyLimitCents:10_000_001}),null);
 assert.equal(pulseProviderCommand({...input,monthlyLimitCents:42.5}),null);
 assert.equal(pulseProviderCommand({...input,tenant:other}),null);
 assert.equal(pulseProviderCommand({action:'test',provider,apiKey:fixtureKey}),null);
 assert.deepEqual(pulseProviderConnection({...metadata,credentialEnvelope:fixtureKey}),metadata);
});

test('BYOK HTTP checks origin and MFA, encrypts prior to SQL, and blocks connection tests without spending approval',async()=>{
 const scope={params:Promise.resolve({orgId:organization})};
 const uri='https://p6one.test/api/organizations/'+organization+'/ai/providers';
 const requests:Record<string,unknown>[]=[];
 let assurance='aal2';
 let available=true;
 let canAdmin=true;
 let rpcDenied=false;
 const stubs={
  'next/server':{NextResponse:Response},
  '@/lib/business/pulseAdmission':{pulseQuota,pulseRouteDecision},
  '@/lib/business/requestSecurity':{sameOriginBusinessRequest},
  '@/lib/server/auth/uiContext':{getUiContext:async()=>({tenants:[{id:organization}],canAdmin})},
  '@/lib/supabase/server':{createClient:async()=>({
   auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({error:null,data:{currentLevel:assurance}})}},
   rpc:async(_name:string,params:Record<string,unknown>)=>{
    requests.push(params);
    if(rpcDenied)return {error:{code:'42501'}};
    return available?{error:null,data:params.p_action==='list'?[metadata]:metadata}:{error:{code:'PGRST202'}};
   },
  })},
  '@/lib/server/pulseProjectAnalysis':{pulseBoundedJson},
  '@/lib/server/pulseProviderConnections':{...bindings,pulseProviderMasterKey:()=>master},
  '@/lib/server/pulseByokProvider':{pulseByokCeiling:()=>20_000,pulseByokPrice:()=>({model:metadata.model})},
  '@/lib/server/pulseByokRuntime':{pulsePaidByokEnabled:()=>false,pulseUsageClient:async()=>async()=>({
   period:'2026-11', providers:[{provider:'openai',status:'configured',consumedMicros:5000,reservedMicros:10_000}],
   recent:[{provider:'openai',model:metadata.model,status:'settled',createdAt:metadata.updatedAt,actualMicros:5000,
    inputTokens:12,outputTokens:7,requestId:'private-request-id',actorId:'private-actor-id',envelope:fixtureKey}],
  })},
 };
 const route:Record<string,unknown>={};
 const routeSource=readFileSync('src/app/api/organizations/[orgId]/ai/providers/route.ts','utf8');
 const routeCode=ts.transpileModule(routeSource,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 new Function('require','exports',routeCode)((name:string)=>stubs[name as keyof typeof stubs],route);
 const get=route.GET as (request:Request,scope:unknown)=>Promise<Response>;
 const post=route.POST as typeof get;
 const request=(body:unknown,origin='https://p6one.test')=>new Request(uri,{method:'POST',headers:{origin},body:JSON.stringify(body)});
 const input={action:'save',provider:'openai',model:'gpt-5.4-mini',accountLabel:'Équipe ORION',monthlyLimitCents:750,apiKey:fixtureKey};

 assert.equal((await post(request(input,'https://other.test'),scope)).status,403);
 assurance='aal1';
 assert.equal((await post(request(input),scope)).status,403);
 assurance='aal2';
 assert.equal((await post(request({action:'test',provider:'openai'}),scope)).status,409);
 assert.equal(requests.length,0);

 const saved=await post(request(input),scope);
 assert.equal(saved.status,200);
 assert.equal(saved.headers.get('cache-control'),'private, no-store');
 assert.equal(JSON.stringify(requests[0]).includes(fixtureKey),false);
 assert.equal(requests[0].p_tenant,organization);
 assert.equal(openPulseProviderKey(master,organization,'openai',String(requests[0].p_envelope)),fixtureKey);
 assert.deepEqual(await saved.json(),{connection:metadata});

 canAdmin=false;
 assert.deepEqual(await (await get(new Request(uri),scope)).json(),{error:'ORG_ADMIN_REQUIRED'});
 canAdmin=true;
 assurance='aal1';
 assert.deepEqual(await (await get(new Request(uri),scope)).json(),{error:'MFA_REQUIRED'});
 assurance='aal2';
 rpcDenied=true;
 assert.deepEqual(await (await get(new Request(uri),scope)).json(),{error:'PROVIDER_AUTHORITY_DENIED'});
 rpcDenied=false;
 const configured=await (await get(new Request(uri),scope)).json();
 assert.equal(configured.events[0].actualMicros,5000);
 assert.equal(configured.routing.byok[0].estimatedCents,2);
 assert.equal(configured.routing.byok[0].quota.committedCents,2);
 assert.equal(configured.routing.byok[0].state,'budget_approval_required');
 assert.doesNotMatch(JSON.stringify(configured),/private-request-id|private-actor-id|fixtureA/);

 available=false;
 const missingStore=await get(new Request(uri),scope);
 const readiness=await missingStore.json();
 assert.equal(readiness.availability,'storage_unavailable');
 assert.equal(readiness.canManage,false);
 assert.equal(readiness.inference,'budget_approval_required');
 assert.equal(readiness.routing.included.state,'budget_approval_required');
 assert.equal(readiness.routing.byok[0].quota.committedCents,null);
});


test('Pulse routes distinguish disconnected providers, consent, unknown usage and available quota',()=>{
 const quota=pulseQuota('2026-11',750,650);
 assert.equal(quota.remainingCents,100);
 const request={mode:'byok' as const,connected:true,quota,estimatedCents:80,approval:true,fallback:true,fallbackConsent:true};
 assert.equal(pulseRouteDecision(request),'reservation_required');
 assert.equal(pulseRouteDecision({...request,connected:false}),'provider_not_connected');
 assert.equal(pulseRouteDecision({...request,approval:false}),'budget_approval_required');
 assert.equal(pulseRouteDecision({...request,fallbackConsent:false}),'provider_consent_required');
 assert.equal(pulseRouteDecision({...request,quota:pulseQuota('2026-11',750,null)}),'quota_unavailable');
 assert.equal(pulseRouteDecision({...request,estimatedCents:101}),'quota_exhausted');
});
