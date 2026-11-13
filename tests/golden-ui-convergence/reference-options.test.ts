import assert from 'node:assert/strict';
import {test} from 'node:test';
import {referenceOptions} from '../../src/lib/p6-ui/referenceOptionLabel.ts';

test('existing distinct business codes disambiguate homonyms without exposing extra ids',()=>{
 assert.deepEqual(referenceOptions([{id:'id-a',name:'Site',code:'A'},{id:'id-b',name:'Site',code:'B'}]),[{id:'id-a',label:'Site · A'},{id:'id-b',label:'Site · B'}]);
});
test('unresolved homonyms retain their real ids and receive unique stable labels',()=>{
 const records=[{id:'id-a',name:'Besoin'},{id:'id-b',name:'Besoin'},{id:'id-c',name:'Autre'}];
 const options=referenceOptions(records);
 assert.equal(new Set(options.map(item=>item.label)).size,records.length);
 assert.deepEqual(options.map(item=>item.id),records.map(item=>item.id));
 assert.equal(options[0].label,'Besoin · réf. id-a');
 assert.equal(options[2].label,'Autre');
 assert.deepEqual(referenceOptions([...records].reverse()).reverse(),options);
 assert.equal(records[0].name,'Besoin');
});
test('a duplicate business code cannot make two choices indistinguishable',()=>{
 const result=referenceOptions([{id:'id-a',name:'Site',code:'A'},{id:'id-b',name:'Site',code:'A'}]);
 assert.notEqual(result[0].label,result[1].label);
 assert.deepEqual(result.map(item=>item.id),['id-a','id-b']);
});

test('compact identity prefixes expand when needed and never merge distinct choices',()=>{
 const rows=[{id:'11111111-a123',name:'Besoin'},{id:'11111111-b456',name:'Besoin'},{id:'22222222-c789',name:'Besoin'}];
 const result=referenceOptions(rows);
 assert.equal(new Set(result.map(row=>row.label)).size,3);
 assert.ok(result[0].label.endsWith('11111111-a'));
 assert.ok(result[2].label.endsWith('22222222'));
 assert.deepEqual(result.map(row=>row.id),rows.map(row=>row.id));
});
