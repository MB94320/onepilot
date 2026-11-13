import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceSourceUnavailable} from '../../src/lib/hr/resourceSourceAvailability.ts';
test('complete and empty reads do not create a failure or a made-up measure',()=>{
 assert.equal(resourceSourceUnavailable([]),null);
 assert.equal(resourceSourceUnavailable([{source:'Calendriers',error:null}]),null);
});
test('schema drift and insufficient privileges have distinct remediation paths',()=>{
 const schema=resourceSourceUnavailable([{source:'Calendriers',error:{code:'PGRST202',message:'private raw detail'}}]);
 assert.match(schema!.message,/Calendriers : Structure/);assert.doesNotMatch(schema!.message,/Lecture refusée|private raw detail/);
 const denied=resourceSourceUnavailable([{source:'Contrats',error:{code:'42501'}}]);
 assert.match(denied!.message,/Contrats : Lecture refusée/);assert.doesNotMatch(denied!.message,/Structure/);
});
test('session and unqualified collection errors never suggest zero, a grant or schema fallback',()=>{
 const failure=resourceSourceUnavailable([{source:'Temps approuvés',error:{code:'PGRST303'}},{source:'Compétences',error:new Error('secret diagnostic')}]);
 assert.match(failure!.message,/parcours de connexion normal/);assert.match(failure!.message,/Lecture incomplète/);
 assert.match(failure!.message,/Aucun total/);assert.doesNotMatch(failure!.message,/secret diagnostic|Structure|Lecture refusée/);
});
test('all failed sources are qualified without leaking database hints or row contents',()=>{
 const failure=resourceSourceUnavailable([{source:'Contrats',error:{code:'42703',message:'salary 123456',details:'PII',hint:'token'}},{source:'Calendriers',error:{code:'42P01'}},{source:'Contrats',error:{code:'42703'}}]);
 assert.match(failure!.message,/Contrats, Calendriers : Structure/);
 assert.equal((failure!.message.match(/Contrats/g)||[]).length,1);
 assert.doesNotMatch(failure!.message,/salary|123456|PII|token/);
});

test('collection errors preserve the qualified source cause without exposing its contents',()=>{
 const failure=resourceSourceUnavailable([{source:'Temps approuvés',error:new Error('collection incomplete',{cause:{code:'42703',message:'private row detail'}})}]);
 assert.match(failure!.message,/Temps approuvés : Structure/);assert.doesNotMatch(failure!.message,/private row detail/);
});
