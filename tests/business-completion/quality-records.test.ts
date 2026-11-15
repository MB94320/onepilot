import test from 'node:test';
import assert from 'node:assert/strict';
import {qualityProjectProjectionFailure,qualityProjectionPeople,qualityProjectionReferences,emptyEightD,eightDSteps,validateEightD,validateWhyTree,parseQualityPatch,validateQualityRecord,qualityRiskFailures,qualityRiskNeedsApproval,qualityClosureFailures,canonicalNcProjection,qualityLinkedActions,qualityPlanKpis,type WhyNode} from '../../src/lib/business/qualityRecords.ts';
import {qualityEightDEffectiveness} from '../../src/components/quality/qualityEightDEffectiveness.ts';

test('an 8D verification decision needs its recorded D6 evidence and a real date',()=>{
 const eightD=emptyEightD();
 assert.equal(qualityEightDEffectiveness(null),'legacy');
 assert.equal(qualityEightDEffectiveness(eightD),'pending');
 eightD.effectiveness={...eightD.effectiveness,effective:true,expected:'Correction',criterion:'No recurrence',result:'Verified',reviewDate:'2026-02-30',verifierId:'7464f718-ace7-4090-93f0-8a5abd97699f'};
 assert.equal(qualityEightDEffectiveness(eightD),'incomplete');
 eightD.effectiveness.reviewDate='2026-02-28';
 assert.equal(qualityEightDEffectiveness(eightD),'incomplete');
 eightD.steps.d6.evidence='PROOF-D6';
 assert.equal(qualityEightDEffectiveness(eightD),'effective');
 eightD.effectiveness.effective=false;
 assert.equal(qualityEightDEffectiveness(eightD),'ineffective');
 eightD.effectiveness.criterion=' ';
 assert.equal(qualityEightDEffectiveness(eightD),'incomplete');
});
import {qualityReferenceLabel,riskStrategyOptions,riskScore} from '../../src/lib/business/taxonomies.ts';
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',c='00000000-0000-4000-8000-000000000003';
const node=(id:string,parentId:string|null=null):WhyNode=>({id,parentId,cause:'Hypothèse QA explicite',nature:'occurrence',category:'method',validated:false,evidence:''});

test('la projection Projet distingue un refus et une indisponibilité sans ouvrir l’accès',()=>{
 assert.equal(qualityProjectProjectionFailure({code:'42501',message:'ROLE_DENIED'},null),'QUALITY_PROJECT_DENIED');
 assert.equal(qualityProjectProjectionFailure({code:'42501',message:'permission denied for schema p6one_delivery'},null),'QUALITY_PROJECT_PROJECTION_PRIVILEGE_UNAVAILABLE');
 assert.equal(qualityProjectProjectionFailure({code:'PGRST202',message:'missing function'},null),'QUALITY_PROJECT_PROJECTION_MISSING');
 assert.equal(qualityProjectProjectionFailure(null,null),'QUALITY_PROJECT_PROJECTION_UNAVAILABLE');
 assert.equal(qualityProjectProjectionFailure(null,{people:[]}),null);
});

test('les projections Qualité valident le contrat et distinguent une collection vide d’une source incompatible',()=>{
 assert.deepEqual(qualityProjectionPeople({people:[]}),[]);
 assert.deepEqual(qualityProjectionReferences({requirements:[],gates:[]}),{requirements:[],gates:[]});
 assert.throws(()=>qualityProjectionPeople({people:[{id:'resource'}]}),/QUALITY_PROJECT_PROJECTION_INCOMPATIBLE/);
 assert.throws(()=>qualityProjectionReferences({gates:[]}),/QUALITY_REQUIREMENT_PROJECTION_INCOMPATIBLE/);
 assert.throws(()=>qualityProjectionReferences({gates:[{id:'gate'}],requirements:[]}),/QUALITY_REQUIREMENT_PROJECTION_INCOMPATIBLE/);
});

test('canonical read projections retain tenant / parent links and truthful indicators',()=>{
 const d=emptyEightD();d.steps.d1={status:'completed',summary:'Équipe synthétique',evidence:'QA'};d.effectiveness.effective=true;
 const nc={id:a,organization_id:'tenant',project_id:b,status:'closed',five_whys:{version:1,nodes:[{...node(b),validated:true,evidence:'preuve QA'}]},eight_d:d};
 const action={id:c,organization_id:'tenant',project_id:b,source_entity_type:'nonconformity',source_entity_id:a,action_category:'corrective',title:'Correction QA',status:'closed'};
 const other={...action,organization_id:'other',title:'Confidentiel autre tenant'};
 assert.equal(qualityLinkedActions(nc,'nonconformity',[action,other]).length,1);
 const projection=canonicalNcProjection(nc,[action,other]);assert.equal(projection.root_cause,'Hypothèse QA explicite');assert.equal(projection.corrective_action,'Correction QA');assert.equal(projection.effectiveness_status,'effective');assert.equal(projection.eight_d_completed,1);
 const kpi=qualityPlanKpis([{...nc,status:'monitoring',probability:2,impact:3,residual_probability:null,residual_impact:null}],[{...action,status:'open',priority:'critical',due_date:'2026-10-12'}],[nc],'2026-10-13');
 assert.equal(kpi.risks.residualUnknown,1);assert.equal(kpi.actions.late,1);assert.equal(kpi.actions.critical,1);assert.equal(kpi.nc.closedEightD,0);
 assert.deepEqual(nc.eight_d,d);assert.equal('corrective_action' in nc,false);
});
test('référentiels FR et stratégie selon menace / opportunité',()=>{
 assert.equal(qualityReferenceLabel('risk_status','open'),'Ouvert');assert.equal(qualityReferenceLabel('risk_type','threat'),'Menace');assert.equal(qualityReferenceLabel('risk_category','project'),'Projet');
 assert.equal(qualityReferenceLabel('risk_status','unknown_code'),'Valeur historique à requalifier');
 assert.ok(!riskStrategyOptions('opportunity').some(item=>item.value==='mitigate'));assert.ok(riskStrategyOptions('opportunity').some(item=>item.value==='exploit'));
});
test('4×4 borné, résiduel non évalué et paire obligatoire',()=>{
 assert.equal(riskScore(null,null),null);assert.equal(riskScore(5,1),null);assert.equal(riskScore(2,4),8);
 assert.throws(()=>parseQualityPatch('project_risks',{impact:5}),/QUALITY_INVALID_REFERENCE/);
 assert.throws(()=>validateQualityRecord('project_risks',{title:'QA',probability:2,impact:2,residual_probability:1}),/PAIR_REQUIRED/);
});
test('acceptation risque justifiée et stratégie cohérente',()=>{
 assert.throws(()=>validateQualityRecord('project_risks',{title:'QA',probability:4,impact:4,status:'accepted'}),/JUSTIFICATION/);
 assert.throws(()=>validateQualityRecord('project_risks',{title:'QA',probability:2,impact:2,risk_type:'threat',response_strategy:'exploit'}),/MISMATCH/);
 const accepted={title:'QA',probability:2,impact:4,status:'accepted',mitigation_plan:'Decision evidence'};
 assert.deepEqual(qualityRiskFailures(accepted),[]);
 assert.equal(qualityRiskNeedsApproval(accepted),true);
 assert.equal(qualityRiskNeedsApproval({...accepted,status:'open',response_strategy:'accept'}),true);
 assert.equal(qualityRiskNeedsApproval({...accepted,impact:3}),false);
 assert.equal(qualityRiskNeedsApproval({...accepted,status:'open'}),false);
 assert.throws(()=>validateQualityRecord('project_risks',{...accepted,residual_probability:2,residual_impact:5}),/QUALITY_RESIDUAL_SCALE_INVALID/);
});
test('5 Pourquoi variable avec branches occurrence / non-détection',()=>{
 const nodes=[node(a),node(b,a),{...node(c,a),nature:'escape' as const}];assert.ok(validateWhyTree({version:1,nodes}));
 assert.ok(!validateWhyTree({version:1,nodes:[node(a,b),node(b,a)]}));assert.ok(!validateWhyTree({version:1,nodes:[node(a,c)]}));
});
test('cause validée exige preuve, aucun acteur JSON usurpé',()=>{
 assert.ok(!validateWhyTree({version:1,nodes:[{...node(a),validated:true}]}));
 assert.ok(!validateWhyTree({version:1,nodes:[{...node(a),approvedBy:b}]}));
 assert.ok(!validateEightD({...emptyEightD(),approvedBy:b}));
});
test('8D nouvelle sans progression inventée, résumé obligatoire',()=>{
 const d=emptyEightD();assert.ok(validateEightD(d));assert.equal(eightDSteps.filter(([key])=>d.steps[key].status==='completed').length,0);
 d.steps.d1.status='completed';assert.ok(!validateEightD({...d}));d.steps.d1.summary='Équipe QA constituée';assert.ok(validateEightD(d));
});
test('clôture NC interdit Done sans efficacité / preuve',()=>{
 const d=emptyEightD();for(const [key] of eightDSteps)d.steps[key]={status:'completed',summary:'QA simulation explicite',evidence:'fixture QA'};
 d.team=[{employeeId:a,role:'leader'}];d.capitalization='Capitalisation QA';d.effectiveness={expected:'Pas de récidive simulée',criterion:'Deux contrôles QA',reviewDate:'2026-10-13',verifierId:b,result:'Deux contrôles simulés conformes',effective:true,comment:'Pas de validation industrielle réelle'};
 const row={id:a,organization_id:'tenant',project_id:b,eight_d:d,five_whys:{version:1,nodes:[{...node(c),validated:true,evidence:'preuve QA'}]}};
 const action={id:c,organization_id:'tenant',project_id:b,source_entity_type:'nonconformity',source_entity_id:a,action_category:'corrective',status:'done',effectiveness_status:'pending',proof_reference:'preuve QA'};
 const verified={...action,status:'closed',closure_validated:true,effectiveness_status:'effective',effectiveness_review_date:'2026-10-13',actual_result:'Deux contrôles conformes'};
 assert.ok(qualityClosureFailures(row,[action]).length>0);assert.deepEqual(qualityClosureFailures(row,[verified]),[]);
 d.effectiveness.effective=false;assert.ok(qualityClosureFailures(row,[verified]).length>0);
});
test('scope et attribution restent hors patch utilisateur',()=>{
 assert.throws(()=>parseQualityPatch('project_actions',{organization_id:a}),/FIELD_DENIED/);assert.throws(()=>parseQualityPatch('project_actions',{closure_validated_by:a}),/FIELD_DENIED/);
 assert.throws(()=>parseQualityPatch('project_actions',{progress_percent:101}),/PROGRESS/);assert.throws(()=>parseQualityPatch('project_actions',{owner_employee_id:'Marc'}),/INVALID_ID/);
});
