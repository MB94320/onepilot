import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resourcePagedCollection} from '../../src/lib/hr/resourcePagedCollection.ts';
import {canonicalOrganizationWorkspace} from '../../src/lib/business/organizations.ts';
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

test('Commerce directory roles and contacts still resolve when their records are beyond the first page',async()=>{
 const canonical=(id:string,roles:('client'|'supplier')[])=>({id,roles,legal_name:id,trade_name:null,address:null,status:'ACTIVE'});
 const parties=[...Array.from({length:500},(_,index)=>canonical(`party-${index}`,['client'])),canonical('supplier',['supplier'])];
 const contacts=[...Array.from({length:500},(_,index)=>({id:`contact-${index}`,external_organization_id:null,display_name:`Contact ${index}`,job_title:null,email:null,phone:null,status:'ACTIVE'})),{id:'linked',external_organization_id:'supplier',display_name:'Supplier contact',job_title:null,email:null,phone:null,status:'ACTIVE'}];
 const readAll=<T extends {id:string}>(rows:T[])=>resourcePagedCollection(async(from,to)=>({data:rows.slice(from,to+1),count:rows.length,error:null}),row=>row.id);
 const directory=canonicalOrganizationWorkspace(await readAll(parties),await readAll(contacts));
 assert.deepEqual(directory.parties.filter(party=>party.roles.includes('supplier')).map(({id,contactCount})=>({id,contactCount})),[{id:'supplier',contactCount:1}]);
 assert.equal(directory.contacts.find(contact=>contact.id==='linked')?.organizationName,'supplier');
 const page=read('src/components/commerce/ThirdPartiesPage.tsx');
 assert.match(page,/select\(columns,\{count:'exact'\}\)\.eq\('organization_id',organizationId\)/);
 assert.match(page,/order\('id'\)\.range\(from,to\)\.abortSignal\(signal\)/);
 assert.match(page,/if \(!query.data\|\|query.error\) return <P6PageShell/);
 assert.doesNotMatch(page,/\.limit\(/);
});

test('Commerce Tiers exports require the Commerce server decision and both table modes opt into it',()=>{
 const route=read('src/app/[orgId]/(protected)/commerce/tiers/page.tsx');
 const page=read('src/components/commerce/ThirdPartiesPage.tsx');
 const workspace=read('src/components/commerce/ThirdPartiesWorkspace.tsx');
 assert.match(route,/p_organization_id:tenant.id,p_module_key:'commerce',p_permission_key:'EXPORT'/);
 assert.match(route,/CommerceExportPolicy[^>]+allowed=\{canExport\}/);
 assert.match(page,/canExport=\{canExport&&query.data.mode==='canonical'\}/);
 assert.equal([...workspace.matchAll(/canCopy=\{canExport\} canExport=\{canExport\}/g)].length,2);
});
