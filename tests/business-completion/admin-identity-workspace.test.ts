import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {adminIdentityAccountHref,adminIdentityCopy,adminIdentityValue,adminIdentityWorkspaceDefaults,selectAdminIdentity} from '../../src/components/admin/adminIdentityWorkspace.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const tenant={scope:'tenant',activeTenantId:'tenant-a',tenantReference:'asteria'} as const;
const platform={scope:'platform',activeTenantId:null,tenantReference:null} as const;
const resource={id:'a1111111-1111-4111-8111-111111111111',organization_id:'tenant-a',user_id:'b1111111-1111-4111-8111-111111111111'};
const account={id:resource.user_id,memberships:[{organization_id:'tenant-a'}]};

test('resource details open only from the exact authorized register row, and close preserves filter and page',()=>{
 const initial=new URLSearchParams('page=2&table.admin-identities.search=Alex');
 const url=mergeWorkspaceQuery(initial,adminIdentityWorkspaceDefaults,{admin_identity:resource.id});
 const reload=new URLSearchParams(url);
 assert.equal(selectAdminIdentity([resource],reload.getAll('admin_identity'),tenant),resource);
 assert.equal(selectAdminIdentity([resource],reload.getAll('admin_identity'),platform),resource);
 assert.equal(selectAdminIdentity([resource],reload.getAll('admin_identity'),{...tenant,activeTenantId:'tenant-b'}),null);
 assert.equal(selectAdminIdentity([resource],[],tenant),null);
 assert.equal(selectAdminIdentity([],[resource.id],tenant),null);
 assert.equal(selectAdminIdentity([resource,resource],[resource.id],tenant),null);
 assert.equal(selectAdminIdentity([resource],[resource.id,resource.id],tenant),null);
 assert.equal(mergeWorkspaceQuery(reload,adminIdentityWorkspaceDefaults,{admin_identity:''}),initial.toString());
});

test('linked account drill-down requires a unique exact user in the loaded register and a same-tenant membership',()=>{
 assert.equal(adminIdentityAccountHref(resource,[account],tenant),`/asteria/admin/utilisateurs?admin_user=${account.id}`);
 assert.equal(adminIdentityAccountHref(resource,[account],platform),`/platform/admin/users?admin_user=${account.id}`);
 assert.equal(adminIdentityAccountHref(resource,[],tenant),null);
 assert.equal(adminIdentityAccountHref(resource,[account,account],tenant),null);
 assert.equal(adminIdentityAccountHref(resource,[{...account,memberships:[{organization_id:'tenant-b'}]}],platform),null);
 assert.equal(adminIdentityAccountHref({...resource,user_id:null},[account],tenant),null);
 assert.equal(adminIdentityAccountHref({...resource,user_id:'not-an-id'},[account],tenant),null);
 assert.equal(adminIdentityAccountHref({...resource,organization_id:'tenant-b'},[account],tenant),null);
 assert.equal(adminIdentityAccountHref(resource,[account],{...tenant,tenantReference:null}),null);
});

test('the mounted Admin register uses localized data, an exact drawer and the existing scoped action operator',()=>{
 const read=(name:string)=>readFileSync(name,'utf8');
 for(const path of ['src/app/[orgId]/(protected)/admin/[section]/page.tsx','src/app/platform/admin/[section]/page.tsx'])assert.match(read(path),/<AdminRoute[^>]+section=\{section\}/);
 const workspace=read('src/components/admin/AdminWorkspace.tsx');
 const model=read('src/lib/server/admin/readModelCore.ts');
 const actions=read('src/components/admin/AdminProductActions.tsx');
 assert.match(model,/identities:\{table:"hr_employees",select:"id,organization_id,user_id,/);
 assert.match(workspace,/selectedIdentity=isIdentity&&!model.unavailable\?selectAdminIdentity\(model.rows,identityValues,context\)/);
 assert.match(workspace,/identityPaginationSearch.delete\('admin_identity'\)/);
 assert.match(workspace,/updateIdentityWorkspace\(\{admin_identity:row\?\.id\?\?""\}\)/);
 assert.match(workspace,/selectedIdentity&&<P6Drawer[\s\S]*<Link prefetch=\{false\}.*href=\{linkedIdentityAccount\}/);
 assert.match(actions,/attach\?"attach_resource":"detach_resource"/);
 assert.match(actions,/onConfirm=\{valid\?submit:undefined\}/);
 assert.equal(adminIdentityValue('employment_status','probation','EN'),'Probation');
 assert.equal(adminIdentityValue('employment_status','notice_period','FR'),'Préavis');
 assert.equal(adminIdentityValue('employment_status','constructor','EN'),'Not provided');
 assert.equal(adminIdentityValue('user_id',resource.user_id,'EN'),'Link recorded');
 assert.equal(adminIdentityValue('user_id',null,'EN'),'No link recorded');
 assert.equal(adminIdentityValue('user_id',undefined,'EN'),'Not provided');
 assert.equal(adminIdentityCopy('EN').account,'View linked account');
});
