import {test} from 'node:test';
import assert from 'node:assert/strict';
import {layoutProcess} from '../../src/lib/business/processLayout.ts';
import {resourceProcessCatalog} from '../../src/lib/hr/resourceProcesses.ts';
import {ProcessCatalog} from '../../src/lib/business/processes.ts';

test('decision success labels follow their vertical connector, away from the refusal branch',()=>{
 const layout=layoutProcess(resourceProcessCatalog.find(p=>p.processId==='RH_TIME')!);
 const yes=layout.edges.find(edge=>edge.from==='approval'&&edge.kind==='forward')!,no=layout.edges.find(edge=>edge.from==='approval'&&edge.kind==='branch')!;
 const from=layout.nodes.find(node=>node.id===yes.from)!,to=layout.nodes.find(node=>node.id===yes.to)!;
 assert.ok(yes.labelY>from.y+from.height/2);assert.ok(yes.labelY<to.y-to.height/2);
 assert.ok(no.labelX>from.x+from.width/2);assert.notEqual(yes.labelX,no.labelX);assert.notEqual(yes.labelY,no.labelY);
});
test('shared label change preserves Commerce/Project graph nodes, branches and finite geometry',()=>{
 for(const id of ['COMMERCE','PROJECT']){
  const process=ProcessCatalog.find(p=>p.processId===id)!,layout=layoutProcess(process),nodes=new Map(layout.nodes.map(node=>[node.id,node]));
  assert.ok(layout.edges.some(edge=>edge.kind==='loop'));
  for(const edge of layout.edges){assert.ok(nodes.has(edge.from)&&nodes.has(edge.to));assert.ok(Number.isFinite(edge.labelX)&&Number.isFinite(edge.labelY));assert.ok(!edge.path.includes('NaN'));}
  for(const edge of layout.edges.filter(edge=>edge.kind==='forward'&&edge.label)){
   const a=nodes.get(edge.from)!,b=nodes.get(edge.to)!;
   if(layout.nodes.indexOf(b)===layout.nodes.indexOf(a)+1)assert.ok(edge.labelY>a.y+a.height/2&&edge.labelY<b.y-b.height/2);
  }
 }
});
