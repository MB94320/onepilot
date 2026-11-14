import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {emptyEightD,eightDSteps,parseQualityPatch,qualityClosureFailures,type WhyNode,type WhyTree} from '../../src/lib/business/qualityRecords.ts';
import {qualityActionWorkflowFailures,qualityEightDDraftFailures,qualityNcClosing,removeDraftEightDTeamMember,removeDraftWhyBranch} from '../../src/lib/projects/qualityWorkflowValidation.ts';

test('linked action completion requires a proof without treating a draft as completed',()=>{
 const linked={status:'done',source_entity_type:'risk',source_entity_id:'risk-1',proof_reference:'',evidence_url:''};
 assert.deepEqual(qualityActionWorkflowFailures(linked),['proof_required']);
 assert.deepEqual(qualityActionWorkflowFailures({...linked,status:'in_progress'}),[]);
 assert.deepEqual(qualityActionWorkflowFailures({...linked,proof_reference:'QA-42'}),[]);
 assert.deepEqual(qualityActionWorkflowFailures({status:'done',source_entity_type:'manual'}),[]);
 assert.deepEqual(qualityActionWorkflowFailures({status:'done',source_entity_type:'',origin_type:'audit_response',source_entity_id:'question-1'}),['proof_required']);
});

test('corrective NC closure requires measured effectiveness, date and actual result',()=>{
 const action={status:'closed',source_entity_type:'nonconformity',source_entity_id:'nc-1',action_category:'corrective',proof_reference:'QA-42'};
 assert.deepEqual(qualityActionWorkflowFailures(action),['effectiveness_required']);
 assert.deepEqual(qualityActionWorkflowFailures({...action,effectiveness_status:'effective',effectiveness_review_date:'2026-11-13',actual_result:'Réduction confirmée'}),[]);
 assert.deepEqual(qualityActionWorkflowFailures({...action,source_entity_type:'audit_response',action_category:'',action_type:'recurrence_prevention'}),['effectiveness_required']);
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
 const action={action_category:'',action_type:'corrective',status:'closed',closure_validated:true,effectiveness_status:'effective',effectiveness_review_date:'2026-11-13',actual_result:'Réduction confirmée',proof_reference:'QA-42'};
 assert.deepEqual(qualityClosureFailures({eight_d:eightD,five_whys},[action]),[]);
 assert.ok(qualityClosureFailures({eight_d:eightD,five_whys},[{...action,closure_validated:false}]).length>0);
});

test('a new D1 team entry and a D4 branch can be discarded without losing other NC edits or saved causes',()=>{
 const eightD=emptyEightD();
 eightD.problem.what='Defect reproduced on review';
 eightD.team=[{employeeId:'11111111-1111-4111-8111-111111111111',role:'leader'},{employeeId:'',role:'member'}];
 const cause=(id:string,parentId:string|null,text:string):WhyNode=>({id,parentId,cause:text,nature:'escape',category:'method',validated:false,evidence:''});
 const saved=cause('11111111-1111-4111-8111-111111111111',null,'Saved root');
 const added=cause('22222222-2222-4222-8222-222222222222',saved.id,'');
 const child=cause('33333333-3333-4333-8333-333333333333',added.id,'Working sub-cause');
 const other=cause('44444444-4444-4444-8444-444444444444',null,'Keep unrelated draft');
 const tree:WhyTree={version:1,nodes:[saved,added,child,other]};
 assert.deepEqual(qualityEightDDraftFailures(eightD,tree),['invalid_eight_d','invalid_cause_tree']);
 assert.throws(()=>parseQualityPatch('project_nonconformities',{eight_d:eightD,five_whys:tree}),/QUALITY_INVALID_8D/);
 const savedIds=new Set([saved.id]);
 assert.equal(removeDraftEightDTeamMember(eightD,0,1),eightD);
 assert.equal(removeDraftWhyBranch(tree,saved.id,savedIds),tree);
 assert.equal(removeDraftWhyBranch(tree,added.id,new Set([saved.id,child.id])),tree);
 const repairedEightD=removeDraftEightDTeamMember(eightD,1,1);
 const repairedTree=removeDraftWhyBranch(tree,added.id,savedIds);
 assert.deepEqual(repairedEightD.team,[eightD.team[0]]);
 assert.equal(repairedEightD.problem.what,eightD.problem.what);
 assert.deepEqual(repairedTree.nodes,[saved,other]);
 assert.deepEqual(qualityEightDDraftFailures(repairedEightD,repairedTree),[]);
 assert.deepEqual(parseQualityPatch('project_nonconformities',{eight_d:repairedEightD,five_whys:repairedTree}),{eight_d:repairedEightD,five_whys:repairedTree});
 assert.throws(()=>parseQualityPatch('project_nonconformities',{eight_d:repairedEightD,five_whys:tree}),/QUALITY_INVALID_CAUSE_TREE/);
});

test('the Project/Quality form binds the local gate while retaining server-side authorization',()=>{
 const form=readFileSync(new URL('../../src/components/quality/CanonicalQualityRecordForm.tsx',import.meta.url),'utf8');
 const route=readFileSync(new URL('../../src/app/api/organizations/[orgId]/projects/[id]/quality/route.ts',import.meta.url),'utf8');
 const auditMigration=readFileSync(new URL('../../supabase/migrations/20261014164708_p6one_quality_target_audit_engine.sql',import.meta.url),'utf8');
 assert.match(form,/qualityActionWorkflowFailures\(draft\)\.map/);
 assert.match(form,/qualityNcClosing\(row,draft\)\?qualityClosureFailures/);
 assert.match(form,/workflowFailures\.length===0/);
 assert.match(form,/draftFailures\.length===0&&workflowFailures\.length===0/);
 assert.match(form,/index>=savedTeamCount&&<P6Button onClick=\{\(\)=>setEightD\(previous=>removeDraftEightDTeamMember/);
 assert.match(form,/!savedCauseIds\.has\(node\.id\)&&<P6Button onClick=\{\(\)=>setTree\(previous=>removeDraftWhyBranch/);
 assert.match(form,/Remove the new branch and its sub-causes/);
 assert.match(form,/Contrôles requis avant changement d’état/);
 assert.match(form,/Required checks before changing status/);
 assert.match(form,/Add evidence before completing the linked action/);
 assert.match(form,/Verify effectiveness, its review date and the actual result before corrective closure/);
 assert.match(route,/authorize\('APPROVE'\)/);
 assert.match(route,/QUALITY_ACTION_PROOF_REQUIRED/);
 assert.match(route,/QUALITY_EFFECTIVENESS_REQUIRED/);
 assert.match(route,/QUALITY_NC_CLOSURE_INCOMPLETE/);
 assert.match(auditMigration,/source_type IN \('audit','audit_response'\)/);
 assert.match(auditMigration,/coalesce\(nullif\(btrim\(NEW\.proof_reference\),''\),nullif\(btrim\(NEW\.evidence_url\),''\)\) IS NULL/);
 assert.match(auditMigration,/act\.status<>'closed' OR NOT coalesce\(act\.closure_validated,false\)/);
});
