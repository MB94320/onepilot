import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import ts from 'typescript';
import {p6WorkflowOptionConflicts} from '../../src/lib/p6-ui/workflowOptions.ts';
import {qualityWorkflowViews} from '../../src/lib/projects/qualityNavigation.ts';
import {auditRegistryViews} from '../../src/lib/projects/auditRegistry.ts';
import {auditWorkspaceViews} from '../../src/lib/projects/auditNavigation.ts';
test('shared validation catches duplicate identifiers and labels after FR chart normalization without hiding views',()=>{
 assert.equal(p6WorkflowOptionConflicts([{key:'a',label:'Analyses'},{key:'b',label:'Graphiques'}])[0]?.kind,'label');assert.equal(p6WorkflowOptionConflicts([{key:'a',label:'Synthèse'},{key:'a',label:'Registre'}])[0]?.kind,'key');
 assert.deepEqual(p6WorkflowOptionConflicts(auditRegistryViews),[]);assert.deepEqual(p6WorkflowOptionConflicts(auditWorkspaceViews),[]);for(const list of [auditRegistryViews,auditWorkspaceViews]){assert.equal(list.filter(v=>v.label==='Graphiques').length,1);assert.ok(list.some(v=>v.key==='analyses'));}
});
test('all statically declared key/label selector catalogues keep unique visible choices',()=>{
 const files=(folder:string):string[]=>readdirSync(folder,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(folder,e.name)):/\.tsx?$/.test(e.name)?[join(folder,e.name)]:[]);
 const conflicts:string[]=[];let checked=0;
 for(const file of [...files('src/components'),...files('src/lib'),...files('src/app')]){const text=readFileSync(file,'utf8'),source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,file.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);for(const diagnostic of (source as ts.SourceFile & {parseDiagnostics:readonly ts.Diagnostic[]}).parseDiagnostics)conflicts.push(file+': syntax '+ts.flattenDiagnosticMessageText(diagnostic.messageText,' '));const visit=(node:ts.Node)=>{if(ts.isArrayLiteralExpression(node)&&node.elements.length>1){const items=node.elements.map(el=>{if(!ts.isObjectLiteralExpression(el))return null;const get=(key:string)=>{const p=el.properties.find(p=>ts.isPropertyAssignment(p)&&p.name.getText(source).replace(/["']/g,'')===key);if(!p||!ts.isPropertyAssignment(p))return null;let value=p.initializer;if(ts.isAsExpression(value))value=value.expression;return ts.isStringLiteralLike(value)?value.text:null;};const key=get('key'),label=get('label');return key&&label?{key,label}:null;});if(items.every((item):item is {key:string;label:string}=>item!==null)){checked++;for(const c of p6WorkflowOptionConflicts(items))conflicts.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line+1} ${c.kind} ${c.label}`);}}ts.forEachChild(node,visit);};visit(source);}
 assert.ok(checked>20);assert.deepEqual(conflicts,[]);
});

test('all five Qualité families expose exactly one Graphiques and retain their analytical register and specialist destinations',()=>{
 for(const mode of ['quality','risks','deliverables','nonconformities','audits']){const views=qualityWorkflowViews(mode);assert.deepEqual(p6WorkflowOptionConflicts(views),[]);assert.equal(views.filter(v=>v.label==='Graphiques').length,1);assert.ok(views.some(v=>v.key==='analyses'&&v.label==='Analyse par projet'));assert.equal(views.some(v=>v.key==='requirements'),mode==='quality');assert.equal(views.some(v=>v.key==='matrix'),mode==='risks');assert.equal(views.some(v=>v.key==='actions'),['quality','risks','nonconformities'].includes(mode));}
});
