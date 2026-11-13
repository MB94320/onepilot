import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(path:string)=>readFileSync(path,'utf8');
test('project detail keeps date raw keys, numeric scores and distinct probability/impact columns',()=>{
 const source=read('src/components/projects/ProjectDetailPage.tsx');
 assert.match(source,/value: \(row\) => column.raw \? column.raw\(row\)/);
 assert.match(source,/filter:column.kind\?\{kind:column.kind\}/);
 for(const label of ['Probabilité brute','Impact brut','Probabilité résiduelle','Impact résiduel'])assert.ok(source.includes(`label:'${label}'`));
 assert.match(source,/if\(raw==null\)return \{label:'Non évalué'/);
 assert.match(source,/level.factor==null\?'Non calculable'/);
 assert.doesNotMatch(source,/text.includes\(" · "\)/);
});
test('quality exports retain a separate secondary narrative without growing the default register',()=>{
 const columns=read('src/components/platform/OperationalModulePage.tsx');
 assert.match(columns,/key:"description",label:"Description"[^\n]+secondary:true/);
 assert.match(read('src/components/quality/QualityRegistry.tsx'),/secondary:c.secondary/);
});
test('Commerce view and party role are URL-derived; F5 cannot reset them from local initial state',()=>{
 const source=read('src/components/commerce/ThirdPartiesWorkspace.tsx');
 assert.match(source,/workspaceSearch.get\('entityView'\)\?\?initialTab/);
 assert.match(source,/workspaceSearch.get\('partyRole'\)\?\?initialRole/);
 assert.match(source,/window.history.replaceState/);
 assert.doesNotMatch(source,/\[entityTab,setEntityTab\]=useState|\[role,setRole\]=useState/);
});
