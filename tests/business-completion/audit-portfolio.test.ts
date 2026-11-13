import assert from 'node:assert/strict';
import test from 'node:test';
import {auditPortfolio} from '../../src/lib/projects/auditPortfolio.ts';
test('latest audit is selected per project, incomplete and historical unknown remain distinct without a fake portfolio average',()=>{
 const snapshot={id:'QUALITY_TARGET_P6ONE',version:1,themes:[{id:'t',code:'QT-V1-A',name:'Thème',display_order:1}],questions:[{id:'q',theme_id:'t',weight:1}]};
 const audits:Record<string,unknown>[]=[{id:'old',project_id:'p1',audit_date:'2026-01-01',template_snapshot:snapshot},{id:'new',project_id:'p1',audit_date:'2026-02-01',template_snapshot:snapshot},{id:'historic',project_id:'p2',audit_date:'2026-01-10',workflow_stage:'validated',template_snapshot:snapshot},{id:'archived',project_id:'p1',audit_date:'2026-03-01',archived_at:'2026-03-02'}];
 const result=auditPortfolio(audits,[],[],[{audit_id:'old',question_id:'q',answer:'yes'},{audit_id:'historic',question_id:'q',answer:'yes'}],[],[]);
 assert.equal(result.length,2);assert.equal(result.find(r=>r.id==='p1')?.audit.id,'new');
 assert.equal(result.find(r=>r.id==='p1')?.model.metrics.state,'incomplete');
 assert.equal(result.find(r=>r.id==='p2')?.model.historicalResultUnavailable,true);
 assert.ok(result.every(r=>r.model.metrics.score===null));assert.equal(audits.length,4);
});
