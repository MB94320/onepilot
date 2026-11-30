import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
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
