import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {adminServerPage,adminServerPageHref,adminUserSelection} from '../../src/lib/admin/adminUsersWorkspace.ts';

const current='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';

test('the detail resolves against the current authorized server page and rejects ambiguous URL IDs',()=>{
 const row={id:current,role:'member'};
 assert.equal(adminUserSelection([row],[current]),row);
 assert.deepEqual(adminUserSelection([{...row,role:'admin'}],[current]),{id:current,role:'admin'});
 assert.equal(adminUserSelection([row],[other]),null);
 assert.equal(adminUserSelection([row],[current,current]),null);
 assert.equal(adminUserSelection([row],['../users']),null);
});

test('server pagination keeps filters and canonical route while clearing the previous user detail',()=>{
 const route='/asteria-industries/admin/utilisateurs';
 const previous=new URLSearchParams('table.admin-users.search=Alice&table.admin-users.filters=checked&page=1&admin_user='+current);
 const next=adminServerPageHref(route,previous,2);
 const url=new URL(next,'http://localhost');
 assert.equal(url.pathname,route);
 assert.equal(url.searchParams.get('table.admin-users.search'),'Alice');
 assert.equal(url.searchParams.get('table.admin-users.filters'),'checked');
 assert.equal(url.searchParams.has('admin_user'),false);
 assert.equal(adminServerPage(url.searchParams.get('page')??undefined),2);
 assert.equal(new URL(adminServerPageHref(route,url.searchParams,0),'http://localhost').searchParams.has('page'),false);
 for(const invalid of [undefined,['0','1'],'-1','1.2','999999999999999999999999999'])assert.equal(adminServerPage(invalid),0);
});

test('the mounted tenant users route reads the verified lot and restores its own record selection',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/admin/utilisateurs/page.tsx','utf8');
 const workspace=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 assert.match(route,/section="users" page=\{adminServerPage\(page\)\}/);
 assert.match(workspace,/context\.scope==="tenant"&&key==="users"\?"utilisateurs":key/);
 assert.match(workspace,/adminUserSelection\(model\.rows,userValues\)/);
 assert.match(workspace,/updateUsersWorkspace\(\{admin_user:row\?\.id\?\?""\}\)/);
 assert.match(workspace,/adminServerPageHref\(sectionHref\(section\),search,model\.page\+1\)/);
 assert.match(workspace,/isUsers&&userValues\.length>0&&!selectedUser/);
 assert.match(workspace,/User unavailable/);
 assert.match(workspace,/Utilisateur indisponible/);
});
