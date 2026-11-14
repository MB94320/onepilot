import {p6WorksheetRows} from '../../src/lib/p6-ui/exportDisplay.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {auditArrowStateLabel,auditArrowThemeLabel,auditReferenceScores} from '../../src/lib/projects/auditArrowPresentation.ts';
import {auditArrowReference} from '../../src/lib/p6-ui/auditArrowGeometry.ts';
import * as analyticsCopy from '../../src/lib/p6-ui/analyticsCopy.ts';
import {authorizeP6Export} from '../../src/lib/p6-ui/exportAuthorization.ts';
import {escapeP6CsvValue} from '../../src/lib/p6-ui/csvExport.ts';
import {renderTable} from '../golden-ui-convergence/render-data-table.ts';
const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
test('shared page constrains intrinsic widths rather than hiding horizontal overflow', () => {
  const shell = source('src/components/layout/AppShell.tsx');
  const primitives = source('src/components/p6/P6Primitives.tsx');
  const golden = source('src/components/golden/GoldenPage.tsx');
  assert.doesNotMatch(shell, /overflow-x-hidden/);
  assert.match(shell, /flex min-h-screen w-full min-w-0/);
  assert.match(primitives, /mx-auto w-full min-w-0 max-w-full/);
  assert.match(primitives, /grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4/);
  assert.match(golden, /lg:flex-row lg:flex-wrap/);
});
test('normal and app-expanded audit use one segmented arrow, never a card serpent', () => {
  const board = source('src/components/quality/AuditComplianceBoard.tsx');
  assert.match(board, /AuditSegmentedProcess expanded=\{layout.expanded\}/);
  assert.match(board, /data-p6-surface-legend/);
  const process = source('src/components/quality/AuditSegmentedProcess.tsx');
  assert.match(process, /data-p6-audit-segmented-process/);
  assert.match(process, /metrics\.unanswered/);
  assert.match(process, /metrics\.reevaluations/);
  assert.match(process, /aria-label=\{\(segment.order \+ 1\)/);
  assert.doesNotMatch(process, /rounded-full|grid-column|row-reverse/);
  assert.match(process, /viewBox=\{auditArrowViewBox\}/);
  assert.match(process, /svg data-visual-svg data-p6-audit-single-arrow/);
  assert.match(process, /polygon points=\{segment.points\}/);
  assert.match(process, /preserveAspectRatio="xMinYMin meet"/);
  assert.doesNotMatch(process, /expanded \? .*points|expanded \? .*viewBox/);
});
test('Audit reference survives unavailable data with unchanged geometry, no scores and no unverified interactions',()=>{
 assert.equal(Object.keys(auditReferenceScores).length,22);
 assert.deepEqual(Object.keys(auditReferenceScores),auditArrowReference.map(segment=>segment.key));
 assert.ok(Object.values(auditReferenceScores).every(score=>score===null));
 assert.equal(auditArrowStateLabel('unavailable','en'),'Unavailable');
 assert.equal(auditArrowStateLabel('unavailable','fr'),'Indisponible');
 assert.equal(auditArrowThemeLabel('A','en'),'Requirements');
 assert.equal(auditArrowThemeLabel('A','fr'),'Exigences');
 const board=source('src/components/quality/AuditComplianceBoard.tsx');
 assert.match(board,/!referenceOnly&&<ProjectVisualActions/);
 assert.match(board,/scores=\{referenceOnly\?auditReferenceScores:scores\}/);
 assert.match(board,/onThemeSelect=\{!referenceOnly&&onThemeSelect\?select:undefined\}/);
 const workspace=source('src/components/quality/QualityTargetWorkspace.tsx');
 assert.match(workspace,/query.error.status===503&&activeTenant[^\n]+allowedModules.includes\('quality'\)&&<AuditComplianceArrow[^\n]+referenceOnly/);
 const projectRoute=source('src/app/api/organizations/[orgId]/projects/[id]/audits/route.ts');
 const get=projectRoute.split('export async function GET')[1].split('export async function POST')[0];
 assert.match(get,/AUDIT_\(\?:READ\|AUTHORITY\|LINKS\|LEGACY_REFERENCE\|EVIDENCE\)_UNAVAILABLE/);
 assert.match(get,/status:503,headers/);
 assert.match(get,/return failure\(error\)/);
 const process=source('src/components/quality/AuditSegmentedProcess.tsx');
 assert.match(process,/referenceOnly\?'unavailable'/);
 assert.match(process,/const selectTheme=referenceOnly\?undefined:onThemeSelect/);
 assert.match(process,/!referenceOnly&&<tspan/);
});
test('disabled shared export explains empty data independently from capability denial', () => {
  const require=createRequire(import.meta.url);
  const compile=(path:string)=>ts.transpileModule(source(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const load=(path:string,dependencies:Record<string,unknown>)=>{
    const exports:Record<string,unknown>={};
    new Function('require','exports',compile(path))((name:string)=>Object.hasOwn(dependencies,name)?dependencies[name]:require(name),exports);
    return exports.default as React.ComponentType<Record<string,unknown>>;
  };
  let language='FR';
  const dependencies={'@/components/p6/useP6ExportScope':{useP6ExportScope:(key:string)=>({key})},'@/components/p6/P6ExportPolicy':{useP6ExportPolicy:()=>null},'@/lib/p6-ui/exportAuthorization':{authorizeP6Export},
    '@/components/golden/GoldenPage':{},'@/lib/p6-ui/csvExport':{escapeP6CsvValue},'@/lib/p6-ui/analyticsCopy':analyticsCopy,'@/lib/p6-ui/exportDisplay':{p6WorksheetRows},
    '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language}};
  const pdf=load('src/components/projects/OnepilotPdfButton.tsx',dependencies);
  const disabledPdf=renderToStaticMarkup(React.createElement(pdf,{config:{},fileName:'scope',disabled:true}));
  assert.match(disabledPdf,/<button[^>]*disabled=""/);
  assert.match(disabledPdf,/data-p6-pdf-icon="true"[^>]*bg-red-700[^>]*text-white/);
  const Menu=load('src/components/ui/DataExportMenu.tsx',{...dependencies,'@/components/projects/OnepilotPdfButton':{default:pdf,__esModule:true}});
  const render=(props:Record<string,unknown>)=>renderToStaticMarkup(React.createElement(Menu,{data:[],columns:[],fileName:'table',...props}));
  for(const presentation of ['menu','golden-header']){
    const markup=render({presentation,disabled:true,disabledReason:'Permission refusée'});
    assert.match(markup,/Aucune ligne à exporter dans le périmètre affiché/);
    assert.match(markup,/<button[^>]*disabled=""/);
    const describedBy=markup.match(/aria-describedby="([^"]+)"/)?.[1];
    assert.ok(describedBy&&markup.includes(`id="${describedBy}"`));
    assert.doesNotMatch(markup,/Permission refusée/);
  }
  language='EN';
  assert.match(render({}),/There are no rows to export in this scope/);
  assert.match(render({data:[{id:'a'}],disabled:true}),/Export is unavailable in this context/);
  assert.match(render({data:[{id:'a'}],disabled:true,disabledReason:'Not permitted'}),/Not permitted/);
});
test('Project and Quality actions serialize governed badges with their canonical French labels', () => {
  const page = source('src/components/projects/ProjectManagementPage.tsx');
  assert.match(page, /value.type === P6GovernedBadge && props.reference\) return qualityReferenceLabel\(props.reference, props.value\)/);
  assert.match(page, /value.type === ProjectOriginBadge\) return originLabel\(props.origin\)/);
  assert.match(page, /value: \(row\) => column.raw \? column.raw\(row\)/);
  assert.match(page, /: columnText\(column.value\(row\)\)/);
  assert.match(page, /const pdfRows = sortColumn \? sortGoldenRows\(matchingRows, sortColumn.value/);
  assert.match(page, /const searchableColumns = canonicalColumns.map[^\n]*p6ExportDisplayValue\(column.value\(row\), column.filter\)/);
  assert.match(page, /rows:pdfRows.map\(row=>searchableColumns.map\(column=>column.displayValue\(row\)\)\)/);
});
test('shared table tooltips reuse localized export values without changing sorting keys', () => {
  const commerce = source('src/components/p6/P6BusinessWorkspace.tsx');
  type Row={id:string;name:string;state:string;date:string};
  const actions:{exportRows?:unknown[][]}={};
  const html=renderTable({contextKey:'test',rows:[{id:'a',name:'Alpha',state:'a',date:'2026-03-04'},{id:'b',name:'Bravo',state:'b',date:'2026-02-03'}],columns:[
    {key:'state',label:'State',value:(row:Row)=>row.state,displayValue:(row:Row)=>row.state==='a'?'Zeta':'Alpha'},
    {key:'date',label:'Date',value:(row:Row)=>row.date,filter:{kind:'date'}},
  ]},actions,'EN',{sort:'state',direction:'asc'});
  assert.match(html,/Alpha<span title="Zeta"><\/span><span title="2026\/03\/04"/);
  assert.ok(html.indexOf('title="Zeta"')<html.indexOf('title="Alpha"'));
  assert.deepEqual(actions.exportRows,[['Zeta','2026/03/04'],['Alpha','2026/02/03']]);
  assert.match(commerce, /value:r=>statusLabel\(r.status\),filter:\{kind:'text'\}/);
  assert.doesNotMatch(commerce, /value:r=>r.status,filter:\{kind:'text'\}/);
});
