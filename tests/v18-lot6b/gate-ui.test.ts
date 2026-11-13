import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectGateDraft,GateTemplates,defaultGatePolicy} from '../../src/lib/business/gates.ts';
const read=(p:string)=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('absent checklist is empty, never an evaluated zero or an implicit GO',()=>{
 assert.deepEqual(inspectGateDraft([],[],defaultGatePolicy),{evaluation:null,error:null});
});
test('invalid weights fail closed with understandable display error',()=>{
 const bad=inspectGateDraft([{...GateTemplates[0].criteria[0],weight:20}],[],defaultGatePolicy);
 assert.equal(bad.evaluation,null);assert.match(bad.error??'',/template versionné/);
});
test('display uses the same weighted gate engine for partial answers and critical KO',()=>{
 const template=GateTemplates[0];const draft=inspectGateDraft(template.criteria,[],template.policy);
 assert.equal(draft.evaluation?.recommendation,'IN_REVIEW');
 const failed=inspectGateDraft(template.criteria,[{key:template.criteria[0].key,result:'KO'}],template.policy);
 assert.equal(failed.evaluation?.recommendation,'BLOCKED');
});
test('gate fullscreen removes standard height without dataset cloning or remount',()=>{
 const css=read('src/components/p6/p6.css');assert.match(css,/p6-gate-review:is\(:fullscreen,\.project-visual-expanded\) \[data-p6-gate-body\].*max-height: none/);
 const review=read('src/components/p6/P6GateReview.tsx');assert.match(review,/inspectGateDraft/);assert.match(review,/data-p6-gate-body/);assert.match(review,/Boolean\(criteria.length\)/);assert.doesNotMatch(review,/createPortal/);
});
test('checklist reuses Golden table and exports, summary first, N/A always selectable, no implicit KO on typing',()=>{
 const s=read('src/components/p6/P6GateReview.tsx');assert.match(s,/<GoldenTable/);assert.match(s,/<DataExportMenu/);assert.match(s,/<P6Formula/);assert.match(s,/<option value="NA">/);assert.doesNotMatch(s,/result:'KO',\.\.\.patch|!c.mandatory&&!c.critical/);
 assert.ok(s.indexOf('aria-label="Synthèse Gate"')<s.indexOf('<P6TableToolbar'));
 for(const label of ['Critère','Attendu','Résultat','Commentaire / preuve'])assert.ok(s.includes(label));
});
