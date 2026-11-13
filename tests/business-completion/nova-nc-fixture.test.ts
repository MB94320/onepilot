import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const fixture=readFileSync(new URL('../../docs/p6one-v18/evidence/nova-qa-inputs-20261013/nc-8d-documentary-fixture.md',import.meta.url),'utf8');
const versions=[...fixture.matchAll(/```json\s*([\s\S]*?)```/g)].map(match=>JSON.parse(match[1]));
function acceptable(document:{footer:{naturePreuve:string|null}}){return Boolean(document.footer.naturePreuve?.includes('Simulation QA')&&document.footer.naturePreuve?.includes('aucune qualification industrielle réelle'));}
test('NC NOVA : cas négatif V1 refusé, correction V2 explicitement QA',()=>{
 assert.equal(versions.length,2);assert.equal(acceptable(versions[0]),false);assert.equal(acceptable(versions[1]),true);
 assert.equal(versions[0].version,1);assert.equal(versions[1].version,2);assert.equal(versions[0].reference,versions[1].reference);
});
