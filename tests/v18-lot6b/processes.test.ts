import {test} from 'node:test';import assert from 'node:assert/strict';
import {ProcessCatalog,processDocuments,ProcessArchitecture,processGraph,processRaci,processLinks} from '../../src/lib/business/processes.ts';
import {BusinessObjectRegistry,DocumentTemplateRegistry} from '../../src/lib/business/architecture.ts';
test('six process definitions link unique stages to canonical objects and one document registry',()=>{
 assert.equal(ProcessCatalog.length,6);assert.equal(new Set(ProcessCatalog.map(p=>p.processId)).size,6);
 assert.equal(new Set(DocumentTemplateRegistry.map(t=>t.key)).size,DocumentTemplateRegistry.length);
 for(const p of ProcessCatalog){assert.equal(new Set(p.stages.map(s=>s.id)).size,p.stages.length);for(const k of p.canonicalObjects)assert.ok(BusinessObjectRegistry.some(o=>o.key===k),k);for(const k of [...p.inputs,...p.outputs,...p.stages.flatMap(s=>[...s.inputs,...s.outputs])])assert.ok(processDocuments(p).some(t=>t.key===k),k);assert.equal(p.availability,'DEFINITION');}
 assert.deepEqual(ProcessArchitecture.slice(0,4),['PROCESS','STAGES','GATES','CHECKLISTS']);
});
test('Commerce places technical/costing and offer review before GO and order review before project',()=>{
 const ids=ProcessCatalog.find(p=>p.processId==='COMMERCE')!.stages.map(s=>s.id);
 for(const [before,after] of [['costing','quote'],['quote','offer-review'],['offer-review','decision'],['decision','send'],['order-review','project']])assert.ok(ids.indexOf(before)<ids.indexOf(after));
});
test('document metadata is complete but unavailable generation/import never falsely advertised',()=>{
 for(const t of DocumentTemplateRegistry){assert.ok(t.templateId);assert.equal(t.version,1);assert.ok(t.mandatoryFields.includes('source_id'));assert.ok(t.requiredMetadata.includes('header'));assert.ok(t.requiredMetadata.includes('footer'));assert.equal(t.importSupported,false);assert.deepEqual(t.exportFormats,[]);assert.equal(t.availability,'CONTRACT_ONLY');}
});
test('connected synoptics expose branches and loops with no dangling endpoint',()=>{
 for(const p of ProcessCatalog){const {nodes,edges}=processGraph(p);const ids=new Set(nodes.map(n=>n.id));assert.equal(ids.size,nodes.length);assert.ok(edges.length>=p.stages.length-1);assert.ok(edges.some(e=>e.kind==='loop'));for(const edge of edges){assert.ok(ids.has(edge.from));assert.ok(ids.has(edge.to));}assert.equal(p.status,'DRAFT');assert.equal(p.effectiveFrom,null);assert.equal(p.effectiveTo,null);}
 const commerce=processGraph(ProcessCatalog[0]);assert.ok(commerce.edges.some(e=>e.from==='qualification-gate'&&e.to==='lost'));assert.ok(commerce.edges.some(e=>e.from==='decision'&&e.to==='costing'));
 assert.equal(commerce.nodes.find(n=>n.id==='qualification-gate')?.stage.gate,'QUALIFICATION');assert.equal(commerce.nodes.find(n=>n.id==='decision')?.stage.gate,'QUOTE');assert.equal(commerce.nodes.find(n=>n.id==='handover')?.shape,'handover');
});
test('RACI has a single accountable and a responsible role for every definition stage',()=>{for(const p of ProcessCatalog)for(const row of processRaci(p)){assert.equal(Object.values(row.assignments).filter(v=>v==='A').length,1);assert.ok(Object.values(row.assignments).includes('R'));}});
test('contextual destinations never imply an entitlement or invent a route',()=>{assert.deepEqual(processLinks(ProcessCatalog[0],'asteria-industries',[]),[]);for(const link of processLinks(ProcessCatalog[0],'asteria-industries',['commerce'])){assert.equal(link.module,'commerce');assert.ok(link.href.startsWith('/asteria-industries/'));}assert.ok(processLinks(ProcessCatalog[2],'orion-freelance',['projects']).every(l=>l.module==='projects'));});
