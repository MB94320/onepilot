import {test} from 'node:test';
import assert from 'node:assert/strict';
import {actionDistribution,actionFilterMatches} from '../../src/lib/projects/actionPresentation.ts';
test('action charts use canonical French labels, semantic tones and merge true aliases without losing rows',()=>{
 const rows=[{status:'completed'},{status:'done'},{status:'closed'},{status:'open'},{status:null}];
 assert.deepEqual(actionDistribution(rows,'action_status',['status']).map(({name,value,tone})=>({name,value,tone})),[{name:'Terminée',value:2,tone:'success'},{name:'Clôturée',value:1,tone:'neutral'},{name:'Ouverte',value:1,tone:'info'},{name:'Non renseigné',value:1,tone:'neutral'}]);
 assert.equal(actionDistribution([{priority:'normal'}],'action_priority',['priority'])[0].name,'Moyenne');
 assert.equal(actionDistribution([{origin:'gate'}],'action_origin',['origin'])[0].name,'Gate');
 assert.equal(actionDistribution([{effectiveness:'effective'}],'effectiveness',['effectiveness'])[0].name,'Efficace');
 assert.match(actionDistribution([{effectiveness:'compliant'}],'effectiveness',['effectiveness'])[0].name,/efficacité non vérifiée/);
});
test('filters retain all canonical action statuses and aliases, never conflate completion with closure or unknown codes',()=>{
 assert.equal(actionFilterMatches('action_status','done','completed'),true);
 assert.equal(actionFilterMatches('action_status','done','closed'),false);
 assert.equal(actionFilterMatches('action_priority','medium','normal'),true);
 assert.equal(actionFilterMatches('action_origin','non_conformity','nonconformity'),true);
 assert.equal(actionFilterMatches('action_status','legacy-a','legacy-b'),false);
 assert.equal(actionFilterMatches('action_status','open','all'),true);
});
