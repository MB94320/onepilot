import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(path:string)=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');

test('saving a checklist keeps the selected review and uses server-read answers',()=>{
 const source=read('src/components/p6/P6BusinessWorkspace.tsx');
 assert.match(source,/const refreshed=await query.refetch\(\)/);
 assert.match(source,/operation==='SAVE_GATE'.*refreshed.data\?\.reviews.find/);
 assert.doesNotMatch(source,/command\('SAVE_GATE'[^\n]*setSelected\(null\)/);
 assert.match(source,/command\('DECIDE_GATE'[^\n]*setSelected\(null\)/);
});

test('completed decision panel never renders a stray numeric zero',()=>{
 assert.match(read('src/components/p6/P6GateDecision.tsx'),/Boolean\(configurationError\|\|evaluation\?\.missing.length\)/);
});
