import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditPublicReadModel,auditSummaryColumns,auditQuestionColumns} from '../../src/lib/projects/auditPublicReadModel.ts';
import {auditThemeProjection} from '../../src/lib/projects/auditThemeProjection.ts';
import {auditQuestionRegister} from '../../src/lib/projects/auditQuestionRegister.ts';

test('public projection removes nested design provenance without altering a signed DB snapshot',()=>{
 const snapshot={id:'QUALITY_TARGET_P6ONE',version:1,themes:[{id:'t',name:'Thème P6ONE',sourceSlide:48,audit_scope:'delivery'}],questions:[{id:'q',theme_id:'t',code:'QT-V1-Q114',weight:1,source_reference:'ADM234_SU_35_10 · Q114 · diapositive 48',sourceQuestionId:'Q114'}]};
 const internal={template_snapshot:snapshot,raci_snapshot:{version:1,sourceSha256:'private',themes:[{themeOrder:1,sourceSlide:48,practices:[{practice:'Pratique P6ONE',assignments:{Client:'C'}}]}]}};
 const before=JSON.stringify(internal),visible=auditPublicReadModel(internal);
 assert.doesNotMatch(JSON.stringify(visible),/ADM234|diapositive|sourceSlide|source_reference|sourceQuestionId|sourceSha256/);
 assert.equal(visible.template_snapshot.questions[0].id,'q');assert.equal(visible.template_snapshot.questions[0].code,'QT-V1-Q114');
 assert.equal(visible.raci_snapshot.themes[0].practices[0].assignments.Client,'C');
 assert.equal(JSON.stringify(internal),before);
 const model=auditThemeProjection({id:'a',...internal},[],[],[]),rows=auditQuestionRegister(model,[],[],[]);
 assert.doesNotMatch(JSON.stringify(rows),/ADM234|diapositive|source_reference/);
 assert.equal(rows.length,1);assert.equal(rows[0].code,'QT-V1-Q114');
});

test('summary and question selectors exclude internal payloads at the query boundary',()=>{
 assert.doesNotMatch(auditSummaryColumns,/snapshot|source|\*/);
 assert.doesNotMatch(auditQuestionColumns,/source|\*/);
 assert.ok(auditSummaryColumns.includes('template_version'));
 assert.ok(auditQuestionColumns.includes('question_text'));
});
