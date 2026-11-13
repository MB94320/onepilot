import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceProcessCatalog} from '../../src/lib/hr/resourceProcesses.ts';
import {processGraph} from '../../src/lib/business/processes.ts';
import {layoutProcess} from '../../src/lib/business/processLayout.ts';

test('all ten RH definitions use canonical process shapes, connected decisions and a reachable finish',()=>{
 assert.equal(resourceProcessCatalog.length,10);
 for(const process of resourceProcessCatalog){
  const graph=processGraph(process),ids=new Set(graph.nodes.map(node=>node.id));
  assert.equal(ids.size,graph.nodes.length);assert.equal(process.availability,'DEFINITION');assert.equal(process.status,'DRAFT');
  for(const edge of graph.edges){assert.ok(ids.has(edge.from),edge.from);assert.ok(ids.has(edge.to),edge.to);}
  for(const node of graph.nodes.filter(node=>node.shape==='decision')){
   const outgoing=graph.edges.filter(edge=>edge.from===node.id);
   assert.equal(outgoing.length,2);assert.match(outgoing[0].label!,/^Oui/);assert.match(outgoing[1].label!,/^Non/);assert.notEqual(outgoing[0].to,outgoing[1].to);
  }
  const reached=new Set(['start']);for(let i=0;i<graph.nodes.length;i++)for(const edge of graph.edges)if(reached.has(edge.from))reached.add(edge.to);
  assert.equal(reached.size,graph.nodes.length);assert.ok(reached.has('closed'));
  assert.equal(graph.nodes.find(node=>node.id==='closed')?.shape,'event');assert.ok(graph.nodes.some(node=>node.shape==='document'));
  const layout=layoutProcess(process);assert.equal(layout.nodes.length,graph.nodes.length);assert.ok(layout.edges.every(edge=>edge.path&&!edge.path.includes('NaN')));
 }
});

test('Time, Skills and identity boundaries remain explicit documentary constraints',()=>{
 const text=(id:string)=>resourceProcessCatalog.find(process=>process.processId===id)!.stages.map(stage=>stage.objective).join(' ');
 assert.match(text('RH_TIME'),/Seuls les temps approuvés/);assert.match(text('RH_TIME'),/coût zéro/);
 assert.match(text('RH_SKILL'),/Pas d’auto-validation/);assert.match(text('RH_RECRUIT'),/canal Admin exclusivement/);
 assert.match(text('RH_ABSENCE'),/motifs ou documents privés/);
});
