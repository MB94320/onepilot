import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateGate,authorizeGateDecision} from '../../src/lib/business/gates.ts';
const criteria=[{key:'essential',label:'Essentiel',category:'QA',mandatory:true,critical:true,weight:80},{key:'reserve',label:'Réserve',category:'QA',mandatory:true,critical:false,weight:20}];
test('approver may choose stricter conditional GO or NOGO, never a silent approval escalation',()=>{
 const go=evaluateGate(criteria,[{key:'essential',result:'OK'},{key:'reserve',result:'OK'}]);
 assert.equal(authorizeGateDecision(go,'CONDITIONAL_GO','Conditions ouvertes',true).override,false);
 assert.equal(authorizeGateDecision(go,'NO_GO','Abandon gouverné',true).override,false);
 assert.throws(()=>authorizeGateDecision(go,'CONDITIONAL_GO','',true),/REASON_REQUIRED/);
 assert.throws(()=>authorizeGateDecision(go,'CONDITIONAL_GO','Sans droits',false),/ROLE_DENIED/);
 const conditional=evaluateGate([{...criteria[0],weight:70},{...criteria[1],weight:30}],[{key:'essential',result:'OK'},{key:'reserve',result:'KO'}]);
 assert.throws(()=>authorizeGateDecision(conditional,'GO','Forcer',true),/OVERRIDE_REQUIRED/);
 const blocked=evaluateGate(criteria,[{key:'essential',result:'KO'},{key:'reserve',result:'OK'}]);
 assert.throws(()=>authorizeGateDecision(blocked,'CONDITIONAL_GO','Contourner KO critique',true),/CRITICAL_BLOCKER/);
 assert.throws(()=>authorizeGateDecision(blocked,'GO','Contourner KO critique',true,true),/CRITICAL_BLOCKER/);
});
