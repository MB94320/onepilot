import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {emptyEightD,eightDSteps,qualityClosureFailures} from '../../src/lib/business/qualityRecords.ts';
import {qualityActionWorkflowFailures,qualityNcClosing} from '../../src/lib/projects/qualityWorkflowValidation.ts';

test('linked action completion requires a proof without treating a draft as completed',()=>{
 const linked={status:'done',source_entity_type:'risk',source_entity_id:'risk-1',proof_reference:'',evidence_url:''};
 assert.deepEqual(qualityActionWorkflowFailures(linked),['Ajoutez une preuve avant de terminer l’action liée.']);
 assert.deepEqual(qualityActionWorkflowFailures({...linked,status:'in_progress'}),[]);
 assert.deepEqual(qualityActionWorkflowFailures({...linked,proof_reference:'QA-42'}),[]);
 assert.deepEqual(qualityActionWorkflowFailures({status:'done',source_entity_type:'manual'}),[]);
});

test('corrective NC closure requires measured effectiveness, date and actual result',()=>{
 const action={status:'closed',source_entity_type:'nonconformity',source_entity_id:'nc-1',action_category:'corrective',proof_reference:'QA-42'};
 assert.deepEqual(qualityActionWorkflowFailures(action),['Vérifiez l’efficacité, sa date et le résultat obtenu avant la clôture corrective.']);
 assert.deepEqual(qualityActionWorkflowFailures({...action,effectiveness_status:'effective',effectiveness_review_date:'2026-11-13',actual_result:'Réduction confirmée'}),[]);
});

test('the NC closure gate is evaluated only on an explicit terminal transition',()=>{
 assert.equal(qualityNcClosing({id:'nc-1',status:'open'},{id:'nc-1',status:'closed'}),true);
 assert.equal(qualityNcClosing({id:'nc-1',status:'closed'},{id:'nc-1',status:'closed'}),false);
 assert.equal(qualityNcClosing({id:'nc-1',status:'open'},{id:'nc-1',status:'in_progress'}),false);
});

test('a complete 8D, proven root cause and effective corrective action satisfy the canonical closure contract',()=>{
 const eightD=emptyEightD();
 for(const [key] of eightDSteps)eightD.steps[key]={status:'completed',summary:`Étape ${key}`,evidence:key==='d6'?'PREUVE-D6':''};
 eightD.team=[{employeeId:'11111111-1111-4111-8111-111111111111',role:'leader'}];
 eightD.effectiveness={expected:'Défaut supprimé',criterion:'Aucune récidive',reviewDate:'2026-11-13',verifierId:'22222222-2222-4222-8222-222222222222',result:'Aucune récidive observée',effective:true,comment:''};
 eightD.capitalization='Standard mis à jour';
 const five_whys={version:1 as const,nodes:[{id:'33333333-3333-4333-8333-333333333333',parentId:null,cause:'Contrôle absent',nature:'escape' as const,category:'method' as const,validated:true,evidence:'PREUVE-CAUSE'}]};
 const action={action_category:'corrective',status:'closed',effectiveness_status:'effective',proof_reference:'QA-42'};
 assert.deepEqual(qualityClosureFailures({eight_d:eightD,five_whys},[action]),[]);
});

test('the Project/Quality form binds the local gate while retaining server-side authorization',()=>{
 const form=readFileSync(new URL('../../src/components/quality/CanonicalQualityRecordForm.tsx',import.meta.url),'utf8');
 const route=readFileSync(new URL('../../src/app/api/organizations/[orgId]/projects/[id]/quality/route.ts',import.meta.url),'utf8');
 assert.match(form,/qualityActionWorkflowFailures\(draft\)/);
 assert.match(form,/qualityNcClosing\(row,draft\)\?qualityClosureFailures/);
 assert.match(form,/workflowFailures\.length===0/);
 assert.match(form,/Contrôles requis avant changement d’état/);
 assert.match(route,/authorize\('APPROVE'\)/);
 assert.match(route,/QUALITY_ACTION_PROOF_REQUIRED/);
 assert.match(route,/QUALITY_EFFECTIVENESS_REQUIRED/);
 assert.match(route,/QUALITY_NC_CLOSURE_INCOMPLETE/);
});
