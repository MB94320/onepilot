import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const project=readFileSync(new URL('../../src/components/projects/ProjectDetailPage.tsx',import.meta.url),'utf8');
const canonical=readFileSync(new URL('../../src/components/quality/CanonicalQualityRecordForm.tsx',import.meta.url),'utf8');
const detail=readFileSync(new URL('../../src/components/quality/QualityRecordDetail.tsx',import.meta.url),'utf8');

test('Project quality rows open the canonical read workflow instead of a generic drawer',()=>{
 assert.match(project,/onView\?: \(row: AnyRow\) => void/);
 assert.match(project,/const viewRow = \(row:AnyRow\) => \{ if\(!onView\|\|onView\(row\)===false\)setSelected\(row\); \}/);
 assert.match(project,/onSelect=\{viewRow\}/);
 assert.match(project,/title="Registre des risques"[\s\S]*?onView=\{row=>openQualityRecord\('project_risks',row\)\}/);
 assert.match(project,/title="Non-conformités et actions correctives"[\s\S]*?onView=\{row=>openQualityRecord\('project_nonconformities',row\)\}/);
 assert.match(project,/title="Qualité et efficacité"[\s\S]*?onView=\{row=>openQualityRecord\('project_actions',row\)\}/);
});

test('read-only Project users can mount the governed Quality detail without write escalation',()=>{
 const parsed=ts.createSourceFile('ProjectDetailPage.tsx',project,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const matches:ts.VariableDeclaration[]=[];
 function visit(node:ts.Node){
  if(ts.isVariableDeclaration(node)&&ts.isIdentifier(node.name)&&node.name.text==='hasOpenForm')matches.push(node);
  ts.forEachChild(node,visit);
 }
 visit(parsed);
 assert.equal(matches.length,1);
 const initializer=matches[0].initializer;
 assert.ok(initializer);
 function orOperands(node:ts.Expression):ts.Expression[]{
  if(ts.isParenthesizedExpression(node))return orOperands(node.expression);
  if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.BarBarToken)return [...orOperands(node.left),...orOperands(node.right)];
  return [node];
 }
 const guards=orOperands(initializer);
 assert.ok(guards.some(guard=>ts.isIdentifier(guard)&&guard.text==='qualityRecordRequested'));
 assert.ok(guards.some(guard=>guard.getText(parsed).startsWith('Boolean(canManage &&')));
 assert.match(project,/form:\s*hasOpenForm && <>[\s\S]*?\{qualityViewing&&<CanonicalQualityRecordForm[^>]*initialMode="view"/);
 assert.doesNotMatch(project,/canManage\s*&&\s*qualityViewing/);
 assert.match(canonical,/if\(initialMode==='view'&&row\.id\)/);
 assert.match(canonical,/const fresh=\(table==='project_risks'\?query\.data\.risks:[^\n]+\.find\(item=>item\.id===row\.id\)/);
 assert.match(canonical,/if\(!fresh\)return <P6Drawer title=\{languageKey==='EN'\?'Record unavailable':'Objet non accessible'\}/);
 assert.match(canonical,/canWrite=\{query\.data\.canWrite\}/);
 assert.match(detail,/canWrite\?<P6Button onClick=\{onEdit\}>/);
});

test('the canonical detail exposes source, linked actions, 8D and evidence from the same guarded read',()=>{
 assert.match(canonical,/QualityRecordSourceLinks/);
 assert.match(canonical,/table==='project_risks'\s*\?qualityRiskActions\(linkedParent,query\.data\?\.actions\?\?\[\]\)\s*:qualityLinkedActions\(linkedParent,'nonconformity',query\.data\?\.actions\?\?\[\]\)/);
 assert.match(canonical,/actions=\{isEightD\?linkedActions\.filter\(action=>resolveQualityNcAction\(String\(action\.id\),fresh,linkedActions\)!==null\):linkedActions\}/);
 assert.match(detail,/Plan d’actions canonique/);
 assert.match(detail,/Démarche 8D et efficacité/);
 assert.match(detail,/Preuves, commentaires et traçabilité/);
 assert.match(canonical,/queryKey:\['project-quality',orgId,projectId\]/);
 assert.match(canonical,/cache:'no-store'/);
});
