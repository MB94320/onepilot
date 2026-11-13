import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=(file:string)=>readFileSync(new URL(`../../${file}`,import.meta.url),'utf8');

test('Audit keeps reference, title, type, conformity and numeric score independent for filtering/export',()=>{
 const text=source('src/components/quality/QualityTargetWorkspace.tsx');
 const register=text.slice(text.indexOf('const recordTable='),text.indexOf('return <P6PageShell>'));
 for(const key of ['number','title','type','project','score','conformity'])assert.match(register,new RegExp(`key:'${key}'`));
 assert.match(register,/label:'N° audit',value:a=>a.number,filter:\{kind:'text'\}/);
 assert.match(register,/label:'Intitulé',value:a=>a.title/);
 assert.match(register,/label:'Score \(%\)',value:a=>a.metrics.score,filter:\{kind:'number'\}/);
 assert.doesNotMatch(register,/value:a=>a.projectLabel|formatP6Percent\(a.metrics.score\)\} ·/);
 assert.match(register,/exportConfig=\{\{fileName:'p6one-registre-audits'\}\}/);
});
test('Project summaries and action projections no longer concatenate identity and title',()=>{
 for(const file of ['ProjectManagementPage','ProjectDetailPage']){
  const text=source(`src/components/projects/${file}.tsx`);
  assert.doesNotMatch(text,/value: \(row\) => `\$\{row.code\} · \$\{row.(title|name)\}`/);
  assert.match(text,/label: "N° action"/);
  assert.match(text,/label: "Intitulé"/);
 }
 const wbs=source('src/components/projects/ProjectWbsBoard.tsx');
 assert.match(wbs,/key: "reference", label: "N° tâche", value: \(row\) => row.code/);
 assert.match(wbs,/key: "wbs", label: "Code WBS", value: \(row\) => row.wbs_code \|\| "—"/);
 assert.match(wbs,/key: "name", label: "Intitulé"/);
});
test('existing Quality and Commerce registries retain separate reference and title accessors',()=>{
 const quality=source('src/components/platform/OperationalModulePage.tsx');
 for(const label of ['N° risque','N° non-conformité','N° livrable','N° audit'])assert.ok(quality.includes(`label: "${label}"`));
 assert.match(quality,/key: "title", label: "Risque", value: \(row\) => row.title/);
 assert.match(quality,/key: "title", label: "Non-conformité", value: \(row\) => row.title/);
 assert.match(quality,/key: "name", label: "Livrable", value: \(row\) => row.name/);
 const commerce=source('src/components/commerce/CommerceEntityPage.tsx');
 for(const field of ['number','title','owner','date'])assert.ok(commerce.includes(`column("${field}"`));
 const requirements=source('src/components/projects/ProjectRequirementsPanel.tsx');
 assert.match(requirements,/key:'code'.*value:row=>row.code/);
 assert.match(requirements,/key:'title'.*value:row=>row.title/);
});
test('canonical table copy and exports stay based on the same independent column definitions',()=>{
 const table=source('src/components/p6/P6DataTable.tsx');
 assert.match(table,/exportConfig\?\.columns \?\? columns.map/);
 assert.match(table,/sortGoldenRows\(filtered, sortColumn.value, sort.direction\)/);
 assert.match(table,/value:\(row:T\)=>p6ExportDisplayValue\(column.value\(row\),column.filter\)/);
});
