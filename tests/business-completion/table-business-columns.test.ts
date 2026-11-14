import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {qualityDeliverablesCopy,qualityDeliverableStatusLabel} from '../../src/components/quality/qualityDeliverablesCopy.ts';
import {formatP6Date} from '../../src/lib/p6-ui/formatters.ts';
import {operationalStatusEntry} from '../../src/lib/business/taxonomies.ts';
import {renderTable,type TableActions} from '../golden-ui-convergence/render-data-table.ts';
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
 for(const label of ['N° risque','N° non-conformité','N° audit'])assert.ok(quality.includes(`label: "${label}"`));
 assert.match(quality,/key: "title", label: "Risque", value: \(row\) => row.title/);
 assert.match(quality,/key: "title", label: "Non-conformité", value: \(row\) => row.title/);
 const parsed=ts.createSourceFile('OperationalModulePage.tsx',quality,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const columnsFor=parsed.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='columnsFor');
 assert.ok(columnsFor);
 const compiled=ts.transpileModule(columnsFor.getText(parsed),{compilerOptions:{jsx:ts.JsxEmit.React}}).outputText;
 const columns=new Function('qualityDeliverablesCopy','qualityDeliverableStatusLabel','formatP6Date','operationalStatusEntry',
  'configs',compiled+'; return columnsFor;')(qualityDeliverablesCopy,qualityDeliverableStatusLabel,formatP6Date,operationalStatusEntry,
  {deliverables:{table:'project_deliverables'}}) as (mode:'deliverables',english:boolean)=>{key:string;label:string;raw:(row:unknown)=>unknown;value:(row:unknown)=>unknown}[];
 const deliverable={code:'AST-LIV-005',name:'Dossier de conception détaillée'};
 for(const english of [false,true]){
  const fields=columns('deliverables',english);
  const reference=fields.find(column=>column.key==='code'),title=fields.find(column=>column.key==='name');
  assert.equal(reference?.label,english?'Deliverable no.':'N° livrable');
  assert.equal(title?.label,english?'Deliverable':'Livrable');
  assert.equal(reference?.raw(deliverable),deliverable.code);
  assert.equal(reference?.value(deliverable),deliverable.code);
  assert.equal(title?.raw(deliverable),deliverable.name);
  assert.equal(title?.value(deliverable),deliverable.name);
 }
 const commerce=source('src/components/commerce/CommerceEntityPage.tsx');
 for(const field of ['number','title','owner','date'])assert.ok(commerce.includes(`column("${field}"`));
 const requirements=source('src/components/projects/ProjectRequirementsPanel.tsx');
 assert.match(requirements,/key:'code'.*value:row=>row.code/);
 assert.match(requirements,/key:'title'.*value:row=>row.title/);
});
test('canonical table copy and exports stay based on the same independent column definitions',()=>{
 type Row={id:string;name:string;reference:string;status:string};
 const rows=[{id:'a',name:'Alpha',reference:'A-1',status:'active'},{id:'b',name:'Bravo',reference:'B-1',status:'archived'}];
 const columns=[{key:'reference',label:'Reference',value:(row:Row)=>row.reference},{key:'name',label:'Title',value:(row:Row)=>row.name},
  {key:'status',label:'Status',value:(row:Row)=>row.status,displayValue:(row:Row)=>row.status==='active'?'Active':'Archived'}];
 const props={rows,columns,copyMode:'data',searchControl:{value:'Bravo',onChange:()=>{}}};
 const defaults:TableActions={};
 renderTable(props,defaults,'EN');
 assert.deepEqual(defaults.exportRows,[['B-1','Bravo','Archived']]);
 assert.equal(defaults.copyText,'Reference\tTitle\tStatus\nB-1\tBravo\tArchived');
 const explicit:TableActions={};
 renderTable({...props,exportConfig:{fileName:'table',columns:[{key:'reference',label:'Ref',value:(row:Row)=>row.reference}]}},explicit,'EN');
 assert.deepEqual(explicit.exportRows,[['B-1']]);
 assert.equal(explicit.copyText,'Ref\nB-1');
});
