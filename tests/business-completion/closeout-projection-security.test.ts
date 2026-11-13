import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

function closeoutAttributes(){
 const source=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 const ast=ts.createSourceFile('detail.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 let attributes:ts.JsxAttributes|undefined;
 const visit=(node:ts.Node)=>{
  if((ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node))&&node.tagName.getText(ast)==='P6DataTable'&&node.attributes.properties.some(item=>ts.isJsxAttribute(item)&&item.name.getText(ast)==='label'&&item.initializer&&ts.isStringLiteral(item.initializer)&&item.initializer.text==='Réserves de clôture — objets canoniques'))attributes=node.attributes;
  ts.forEachChild(node,visit);
 };
 visit(ast);assert.ok(attributes);
 const selectedAttributes=attributes;
 const expression=(name:string)=>{
  const attr=selectedAttributes.properties.find(item=>ts.isJsxAttribute(item)&&item.name.getText(ast)===name);
  assert.ok(attr&&ts.isJsxAttribute(attr)&&attr.initializer&&ts.isJsxExpression(attr.initializer)&&attr.initializer.expression,name);
  return attr.initializer.expression.getText(ast);
 };
 return {source,expression};
}

test('mixed closeout requirements projection cannot inherit Project export/copy permission',()=>{
 const {source,expression}=closeoutAttributes();
 assert.equal(expression('canExport'),'false');assert.equal(expression('canCopy'),'false');
 assert.match(source,/Aucune réserve listée sous les droits courants ; cela ne remplace pas la revue de clôture/);
});

test('closeout keeps separate source fields and only joins requirement actions by explicit canonical ID',()=>{
 const {source,expression}=closeoutAttributes();
 const compiled=ts.transpileModule(`return (${expression('rows')});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const data={requirementRecords:[{id:'e1',code:'REQ-1',title:'Control',criticality:'critical',conformity:'partial',source_reference:'Client §1',owner_resource_id:null,deliverable_id:null}],deliverables:[],employeeMap:new Map(),actions:[{id:'a1',code:'ACT-1',source_entity_type:'requirement',source_entity_id:'e1',source_reference:'REQ-1'},{id:'a2',code:'ACT-2',source_entity_type:'requirement',source_entity_id:'other',source_reference:'REQ-1'},{id:'a3',code:'ACT-3',source_entity_type:'requirement',source_reference:'REQ-1'}]};
 const project=new Function('data','employeeName','requirementConformities','actionBlocksCloseout','qualityReferenceLabel',compiled);
 const rows=project(data,()=> 'QA',{partial:'Partielle'},()=>false,(value:string)=>value);
 assert.equal(rows.length,1);assert.equal(rows[0].linkedActions,'ACT-1');assert.equal(rows[0].origin,'Exigence');assert.equal(rows[0].source,'Client §1');
 data.actions=[];assert.match(project(data,()=> 'QA',{partial:'Partielle'},()=>false,(value:string)=>value)[0].linkedActions,/périmètre accessible/);
 const columns=ts.transpileModule(`return (${expression('columns')});`,{compilerOptions:{target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS}}).outputText;
 // Inspect the real column definitions without invoking cell render functions.
 const fields=new Function('formatDate','require','exports',columns)((date:unknown)=>date,()=>({}),{});
 assert.deepEqual(fields.filter((field:{secondary?:boolean})=>!field.secondary).map((field:{label:string})=>field.label),['Référence','Intitulé','Criticité','Responsable','Échéance','État']);
 for(const key of ['origin','source','linkedActions','proof','comment'])assert.equal(fields.find((field:{key:string})=>field.key===key).secondary,true);
 assert.doesNotMatch(source,/action:'Aucune action dédiée liée à cette exigence'/);
});
