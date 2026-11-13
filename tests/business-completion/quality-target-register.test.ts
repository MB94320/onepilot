import {test} from 'node:test';
import assert from 'node:assert/strict';
import {qualityTargetCatalog} from '../../src/lib/business/qualityTargetCatalog.ts';
import {qualityTargetRaciV1} from '../../src/lib/business/qualityTargetRaci.ts';
import {auditThemeProjection} from '../../src/lib/projects/auditThemeProjection.ts';
import {auditQuestionRegister} from '../../src/lib/projects/auditQuestionRegister.ts';
import {auditProjectRaci} from '../../src/lib/projects/auditProjectRaci.ts';
test('complete register preserves all 175 snapshot questions, domains and unknown states',()=>{
 const themes=qualityTargetCatalog.themes.map(t=>({id:t.id,code:`QT-V1-${t.id}`,name:t.title,audit_scope:t.scope,display_order:t.order}));
 const questions=qualityTargetCatalog.themes.flatMap(t=>t.questions.map(q=>({id:q.id,theme_id:t.id,code:q.sourceId,question_text:q.title,weight:q.weight,mandatory:q.mandatory})));
 const model=auditThemeProjection({id:'audit',template_snapshot:{id:qualityTargetCatalog.id,version:1,themes,questions}},[],[],[]);
 const rows=auditQuestionRegister(model,[],[],[]);
 assert.equal(rows.length,175);assert.equal(new Set(rows.map(r=>r.id)).size,175);
 assert.equal(rows.filter(r=>r.domain==='AVV').length,23);assert.equal(rows.filter(r=>r.domain==='Delivery').length,152);
 assert.ok(rows.every(r=>r.answer==='À traiter'&&r.applicability==='À déterminer'&&r.conformity==='Non évaluée'&&r.reviewedAt===null));
});
test('register links the same NC actions and distinguishes inaccessible identities',()=>{
 const model=auditThemeProjection({id:'a',template_snapshot:{id:'QUALITY_TARGET_P6ONE',version:1,themes:[{id:'t',name:'Risque',audit_scope:'delivery'}],questions:[{id:'q',theme_id:'t',weight:1}]}},[],[],[{audit_id:'a',question_id:'q',answer:'no',nonconformity_id:'nc',owner_employee_id:'protected',auditor_user_id:'hidden'}],[{id:'act',origin_type:'nonconformity',origin_id:'nc',status:'done'}]);
 const row=auditQuestionRegister(model,[{id:'act',origin_type:'nonconformity',origin_id:'nc',status:'done'}],[],[])[0];
 assert.equal(row.actions,1);assert.equal(row.reevaluation,'Oui');assert.equal(row.owner,'Ressource non accessible');assert.equal(row.auditor,'Identité non accessible');assert.equal(row.nc,'NC non accessible');
});
test('versioned RACI covers 22 themes and 88 source practices without legacy identities',()=>{
 assert.equal(qualityTargetRaciV1.version,1);assert.equal(qualityTargetRaciV1.themes.length,22);
 assert.deepEqual(qualityTargetRaciV1.themes.map(t=>t.themeOrder),Array.from({length:22},(_,i)=>i+1));
 assert.equal(qualityTargetRaciV1.themes.reduce((n,t)=>n+t.practices.length,0),88);
 assert.ok(qualityTargetRaciV1.themes.every(t=>t.practices.length>0&&t.practices.every(p=>Object.values(p.assignments).every(c=>/^[RACI]+$/.test(c)))));
 assert.doesNotMatch(JSON.stringify(qualityTargetRaciV1),/Altran|AFN|ATN|Business Manager|Project Manager|DARE|\bPAC\b/i);
});
test('project RACI comparison uses only latest validated KOM and preserves protected identities',()=>{
 const versions=[{id:'old',kind:'KOM',version:1,status:'VALIDATED',content:{raci:[]}},{id:'draft',kind:'KOM',version:3,status:'DRAFT',content:{raci:[]}},{id:'current',kind:'KOM',version:2,status:'VALIDATED',content:{raci:[{taskId:'t',responsibleId:'known',accountableId:'protected',consultedIds:[],informedIds:['known']}]},snapshot:{tasks:[{id:'t',code:'L1',name:'Lot QA'}]}}];
 const result=auditProjectRaci({versions,people:[{id:'known',name:'Ressource QA'}]});
 assert.equal(result?.versionId,'current');assert.equal(result?.rows[0].R,'Ressource QA');assert.equal(result?.rows[0].A,'Ressource non accessible');assert.equal(result?.rows[0].C,'Non affecté');assert.equal(versions[0].id,'old');
 assert.equal(auditProjectRaci({versions:[],people:[]}),null);
});
