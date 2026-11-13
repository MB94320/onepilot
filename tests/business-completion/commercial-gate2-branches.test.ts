import test from 'node:test';
import assert from 'node:assert/strict';
import {ProcessCatalog,processGraph} from '../../src/lib/business/processes.ts';
import {layoutProcess} from '../../src/lib/business/processLayout.ts';
test('Gate 2 has distinct proceed, revision and governed internal abandonment branches',()=>{
 const commerce=ProcessCatalog.find(p=>p.processId==='COMMERCE')!;
 assert.equal(commerce.stages.find(s=>s.id==='decision')?.onRefusal,'NOGO : abandon interne ; sinon poursuivre ou réviser le chiffrage');
 const graph=processGraph(commerce);
 assert.ok(graph.edges.some(e=>e.from==='decision'&&e.to==='lost'&&e.label==='NOGO : abandon interne'&&e.kind==='branch'));
 assert.ok(graph.edges.some(e=>e.from==='decision'&&e.to==='costing'&&e.label==='Réviser le chiffrage'));
 assert.ok(graph.edges.some(e=>e.from==='decision'&&e.to==='send'&&e.label==='GO : poursuivre'));
 assert.ok(graph.edges.some(e=>e.from==='accept'&&e.to==='lost'&&e.label==='Refus définitif'));
 const visual=layoutProcess(commerce);
 assert.ok(visual.edges.some(e=>e.from==='decision'&&e.to==='lost'&&e.path.startsWith('M ')));
});
test('AVV NOGO also ends in internal abandonment, not a costing revision labelled NOGO',()=>{
 const avv=ProcessCatalog.find(p=>p.processId==='AVV')!;
 assert.equal(avv.stages.find(s=>s.id==='score')?.onRefusal,'NOGO : abandon interne ; sinon poursuivre ou réviser le chiffrage');
 const graph=processGraph(avv);
 assert.ok(graph.edges.some(e=>e.from==='score'&&e.to==='lost'&&e.label==='NOGO : abandon interne'));
 assert.ok(!graph.edges.some(e=>e.to==='build'&&/NO.?GO/i.test(e.label??'')));
});
