import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sortGoldenRows} from '../../src/lib/projects/goldenModel.ts';
import {matchesColumnFilter} from '../../src/lib/p6-ui/columnFilters.ts';
const source=(path:string)=>readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');
test('date ordering and filtering use ISO chronology across month/year boundaries',()=>{
 const rows=[{date:'2027-01-02'},{date:'2026-12-18'},{date:'2026-11-30'}];
 assert.deepEqual(sortGoldenRows(rows,row=>row.date,'asc').map(row=>row.date),['2026-11-30','2026-12-18','2027-01-02']);
 assert.equal(matchesColumnFilter('2026-12-18',{kind:'date'},{min:'2026-12-01',max:'2026-12-31'}),true);
 const operational=source('src/components/platform/OperationalModulePage.tsx');
 assert.doesNotMatch(operational,/raw: \(row\) => date\(/);
 assert.match(operational,/label: "N° projet"|label:"N° projet"/);
 assert.match(operational,/label:"Intitulé projet"/);
 assert.match(source('src/components/quality/QualityRegistry.tsx'),/c.kind\?\?/);
});
test('linked Quality actions expose their canonical code and use governed status badges',()=>{
 const form=source('src/components/quality/CanonicalQualityRecordForm.tsx');
 assert.match(form,/key:'code',label:'N° action'/);
 const detail=source('src/components/quality/QualityRecordDetail.tsx');
 assert.match(detail,/<P6SemanticBadge label=\{label\('action_status',a\.status\)\} semanticValue=\{String\(a\.status\?\?''\)\} tone=\{operationalStatusEntry\(a\.status,'project_actions'\)\.tone\}/);
 assert.match(source('src/components/quality/QualityTargetAuditPanel.tsx'),/<P6GovernedBadge reference="action_status"/);
 assert.match(source('src/components/quality/QualityTargetAuditPanel.tsx'),/<P6GovernedBadge reference="nc_severity"/);
});
test('Audit workspace persists scope through view navigation and reset without local duplicate state',()=>{
 const audit=source('src/components/quality/QualityTargetWorkspace.tsx');
 assert.match(audit,/const scope=readAuditScope\(search\)/);
 assert.doesNotMatch(audit,/\[scope,setScope\]/);
 assert.match(audit,/auditWorkspaceQuery\(new URLSearchParams\(window.location.search\),values\)/);
 assert.match(audit,/replaceContext\(clearAuditScope\(\)\)/);
});
