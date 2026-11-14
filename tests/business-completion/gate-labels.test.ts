import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GateTemplates,gateDecisionLabel,gateRecommendationLabel} from '../../src/lib/business/gates.ts';
import {opportunityEditableStage,opportunityWorkflowPatch} from '../../src/lib/business/opportunityEdit.ts';
import {ProcessCatalog} from '../../src/lib/business/processes.ts';
const read=(path:string)=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');

test('qualification uses qualified vocabulary without changing stored decision codes',()=>{
 assert.equal(gateDecisionLabel('QUALIFICATION','GO'),'Qualifiée');
 assert.equal(gateDecisionLabel('QUALIFICATION','CONDITIONAL_GO'),'Qualifiée sous conditions');
 assert.equal(gateDecisionLabel('QUALIFICATION','NO_GO'),'Non qualifiée');
 assert.equal(gateRecommendationLabel('QUALIFICATION','GO_RECOMMENDED'),'Qualifiée · recommandation');
 assert.equal(gateDecisionLabel('QUOTE','NO_GO'),'NOGO');
 assert.equal(gateDecisionLabel(undefined,'GO'),'GO');
});
test('missing and unknown values are not fabricated approvals',()=>{
 assert.equal(gateRecommendationLabel('QUALIFICATION','BLOCKED'),'Bloqué');
 assert.equal(gateRecommendationLabel('QUALIFICATION','IN_REVIEW'),'Non évalué / en revue');
 assert.equal(gateDecisionLabel('QUALIFICATION','STALE'),'STALE');
});
test('both process definitions put qualification before costing and submission after it',()=>{
 const commerce=ProcessCatalog.find(p=>p.processId==='COMMERCE')!;
 assert.equal(commerce.stages.find(s=>s.gate==='QUALIFICATION')?.label,'Gate 1 — Qualification AO');
 assert.equal(commerce.stages.find(s=>s.gate==='QUOTE')?.label,'Gate 2 — Revue GO / NOGO');
 assert.ok(commerce.stages.findIndex(s=>s.gate==='QUALIFICATION')<commerce.stages.findIndex(s=>s.id==='costing'));
 assert.ok(commerce.stages.findIndex(s=>s.id==='costing')<commerce.stages.findIndex(s=>s.gate==='QUOTE'));
 const avv=ProcessCatalog.find(p=>p.processId==='AVV')!;
 assert.ok(avv.stages.findIndex(s=>s.gate==='AVV')<avv.stages.findIndex(s=>s.gate==='QUOTE'));
 assert.equal(commerce.availability,'DEFINITION');assert.equal(commerce.status,'DRAFT');
});
test('all current gate consumers pass actual kind and retain approval guard',()=>{
 for(const file of ['P6BusinessWorkspace.tsx','P6GoldenHarness.tsx'])assert.match(read('src/components/p6/'+file),/<P6GateDecision[^>]*gateKind=/);
 assert.match(read('src/components/p6/P6GateDecision.tsx'),/authorizeGateDecision/);
 assert.match(read('src/components/p6/P6BusinessConfiguration.tsx'),/gateDecisionLabel\(t.kind,'GO'\)/);
 assert.equal(GateTemplates.find(t=>t.kind==='QUALIFICATION')?.version,1);
});
test('legacy pipeline aliases normalize, but unavailable V2 cannot submit stage or status',()=>{
 assert.equal(opportunityEditableStage('Négociation'),'negotiation');
 assert.deepEqual(opportunityWorkflowPatch('negotiation','PENDING',false),{});
 assert.deepEqual(opportunityWorkflowPatch('negotiation','PENDING',true),{stage:'negotiation',status:'PENDING'});
 assert.deepEqual(opportunityWorkflowPatch('legacy-unknown','ARCHIVED',true),{});
});
test('new UI contract is backend-gated and no longer promises a structured PTF exists',()=>{
 const workspace=read('src/components/p6/P6BusinessWorkspace.tsx');
 assert.match(workspace,/disabled=\{Boolean\(edit&&!m\?\.opportunityUpdateV2\)\}/);
 assert.match(workspace,/opportunityWorkflowPatch/);assert.match(workspace,/<P6OpportunityHistory/);
 assert.match(read('src/components/p6/P6CommercialDocuments.tsx'),/ptfEnabled\?copy\.ptfEnabled:copy\.ptfDisabled/);
 assert.match(read('src/components/p6/p6CommercialDocumentsCopy.ts'),/PTF structurée en onze chapitres n’est pas encore disponible/);
});
