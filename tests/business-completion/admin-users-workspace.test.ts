import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {adminServerPage,adminServerPageHref,adminUserDetailFilterSelection,adminUserDetailFilters,adminUserSelection,adminUsersWorkspaceDefaults} from '../../src/lib/admin/adminUsersWorkspace.ts';
import {adminUserScopedRows,adminUsersCopy,adminUserValue} from '../../src/lib/admin/adminUsersCopy.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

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
 const previous=new URLSearchParams('table.admin-users.search=Alice&table.admin-users.filters=checked&page=1&admin_user='+current+'&admin_user_org='+other+'&admin_user_rule=deny&admin_user_rule_state=expired');
 const next=adminServerPageHref(route,previous,2);
 const url=new URL(next,'http://localhost');
 assert.equal(url.pathname,route);
 assert.equal(url.searchParams.get('table.admin-users.search'),'Alice');
 assert.equal(url.searchParams.get('table.admin-users.filters'),'checked');
 assert.equal(url.searchParams.has('admin_user'),false);
 assert.equal(url.searchParams.has('admin_user_org'),false);
 assert.equal(url.searchParams.has('admin_user_rule'),false);
 assert.equal(url.searchParams.has('admin_user_rule_state'),false);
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
 assert.match(workspace,/updateUsersWorkspace\(\{admin_user:row\?\.id\?\?"",\.\.\.adminUserDetailFilters\}\)/);
 assert.match(workspace,/const paginationSearch=.*:isOrganizations\?adminOrganizationPaginationSearch\(search\):isPrivacy\?privacyPaginationSearch:search/);
 assert.match(workspace,/adminServerPageHref\(sectionHref\(section\),paginationSearch,model\.page\+1\)/);
 assert.match(workspace,/isUsers&&userValues\.length>0&&!selectedUser/);
 assert.equal(adminUsersCopy.EN.unavailable,'User unavailable');
 assert.equal(adminUsersCopy.FR.unavailable,'Utilisateur indisponible');
});

test('the detail restores scoped organization and rule effect through refresh, and refuses ambiguous filters',()=>{
 const available=new Set([current]);
 const search=new URLSearchParams({admin_user:other,admin_user_org:current,admin_user_rule:'deny',admin_user_rule_state:'expired','table.admin-users.search':'Owner'});
 const read=(query:URLSearchParams)=>adminUserDetailFilterSelection(query,available);
 assert.deepEqual(read(search),{organization:current,effect:'deny',grantState:'expired',invalid:false});
 assert.deepEqual(read(new URLSearchParams(search.toString())),read(search));
 const wrongOrigin=new URLSearchParams({admin_user_org:other});
 assert.deepEqual(read(wrongOrigin),{organization:null,effect:null,grantState:null,invalid:true});
 const wrongEffect=new URLSearchParams({admin_user_rule:'grant'});
 assert.equal(read(wrongEffect).invalid,true);
 const duplicate=new URLSearchParams(search);
 duplicate.append('admin_user_rule','allow');
 assert.equal(read(duplicate).invalid,true);
 assert.equal(read(new URLSearchParams('admin_user_rule_state=expired&admin_user_rule_state=current')).invalid,true);
 assert.equal(read(new URLSearchParams('admin_user_rule_state=member')).invalid,true);
 const reset=new URLSearchParams(mergeWorkspaceQuery(search,adminUsersWorkspaceDefaults,adminUserDetailFilters));
 assert.equal(reset.get('admin_user'),other);
 assert.equal(reset.get('table.admin-users.search'),'Owner');
 assert.deepEqual(read(reset),{organization:null,effect:null,grantState:null,invalid:false});
 assert.equal(adminUsersCopy.FR.ruleEffect,'Effet de la règle');
 assert.equal(adminUsersCopy.EN.ruleEffect,'Rule effect');
 const detail=readFileSync('src/components/admin/AdminUserDetails.tsx','utf8');
 assert.match(detail,/context\.scope==='platform'&&organizations\.size>0/);
 assert.match(detail,/\(!filters\.effect\|\|grant\.effect===filters\.effect\)/);
 assert.match(detail,/\(!options\|\|accessSources\?\.rules===null\|\|\(accessSources\?\.truncated&&visibleGrants\.length===0\)\)\?<P6CoverageNotice title=\{copy\.noRuleSource\}/);
 assert.match(detail,/filters\.invalid&&<P6CoverageNotice/);
});

test('user consultation distinguishes MFA false and unknown, localizes roles and keeps raw status facet keys',()=>{
 assert.equal(adminUserValue('mfa',false,'EN'),'Not verified');
 assert.equal(adminUserValue('mfa',null,'EN'),'Not provided');
 assert.equal(adminUserValue('mfa',true,'FR'),'Vérifiée');
 assert.equal(adminUserValue('role','tenant_admin, admin, member','EN'),'Administrator, Member');
 assert.equal(adminUserValue('role','Sans appartenance','EN'),'No membership');
 assert.equal(adminUserValue('status','revoked','EN'),'Revoked');
 assert.equal(adminUserValue('last_activity','2026-11-14T10:15:00Z','EN'),'2026/11/14 · 10:15');
 const workspace=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 assert.match(workspace,/const userFacet=isUsers&&\['role','status','mfa'\]\.includes\(key\)/);
 assert.match(workspace,/value:stableValue\(row\),label:String\(displayValue\(key,row\)\)/);
});

test('the authorized detail only joins project names inside the grant tenant and retains deny separately',()=>{
 const memberships=[{organization_id:current},{organization_id:other}];
 assert.deepEqual(adminUserScopedRows(memberships,'tenant',current),[memberships[0]]);
 assert.deepEqual(adminUserScopedRows(memberships,'tenant',null),[]);
 assert.deepEqual(adminUserScopedRows(memberships,'platform',null),memberships);
 const workspace=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 const detail=readFileSync('src/components/admin/AdminUserDetails.tsx','utf8');
 assert.match(workspace,/isUsers&&<AdminUserDetails row=\{detail\} context=\{context\}/);
 assert.match(detail,/grant\.user_id===row\.id\)/);
 assert.match(detail,/adminUserGrantWindowState\(grant\)/);
 assert.match(detail,/copy\.grantStates\[windowState\]/);
 assert.match(detail,/project\.id===grant\.scope_id&&project\.organization_id===grant\.organization_id/);
 assert.match(detail,/effect==='allow'\?'success':effect==='deny'\?'danger':'neutral'/);
 assert.doesNotMatch(detail,/fetch\(|useQuery|runCommand/);
});
