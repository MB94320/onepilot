import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {adminPrivacyCommandError,adminPrivacyCopy,adminPrivacyPaginationSearch,adminPrivacySelection,adminPrivacyValue,adminPrivacyWorkspaceDefaults} from '../../src/components/admin/adminPrivacyWorkspace.ts';
import {adminServerPageHref} from '../../src/lib/admin/adminUsersWorkspace.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const read=(path:string)=>readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');
const tenantId='a1111111-1111-4111-8111-111111111111';
const request={id:'c1111111-1111-4111-8111-111111111111',organization_id:tenantId};

test('Admin privacy reloads the exact current-page request, rejects ambiguity, and preserves scope on close',()=>{
 const initial=new URLSearchParams('page=2&table.admin-privacy.sort=created_at&table.admin-privacy.search=rectification');
 const open=new URLSearchParams(mergeWorkspaceQuery(initial,adminPrivacyWorkspaceDefaults,{admin_privacy:request.id}));
 assert.equal(adminPrivacySelection([request],open.getAll('admin_privacy'),tenantId),request);
 assert.equal(adminPrivacySelection([request],[request.id.toUpperCase()],null),request);
 assert.equal(adminPrivacySelection([request],[request.id],'other-tenant'),null);
 assert.equal(adminPrivacySelection([{id:request.id}],[request.id],tenantId),null);
 assert.equal(adminPrivacySelection([request,{...request}],[request.id],tenantId),null);
 assert.equal(adminPrivacySelection([request],[request.id,request.id],tenantId),null);
 assert.equal(adminPrivacySelection([],open.getAll('admin_privacy'),tenantId),null);
 assert.equal(adminPrivacySelection([request],['42'],tenantId),null);
 assert.equal(mergeWorkspaceQuery(open,adminPrivacyWorkspaceDefaults,{admin_privacy:''}),initial.toString());
 const page3=new URL(adminServerPageHref('/asteria/admin/privacy',adminPrivacyPaginationSearch(open),3),'http://localhost');
 assert.equal(page3.searchParams.get('page'),'3');
 assert.equal(page3.searchParams.get('table.admin-privacy.sort'),'created_at');
 assert.equal(page3.searchParams.has('admin_privacy'),false);
});

test('Admin privacy types, statuses, dates and safe cancellation errors are localized',()=>{
 assert.equal(adminPrivacyValue('request_type','erasure','EN'),'Erasure');
 assert.equal(adminPrivacyValue('status','in_review','FR'),'En revue');
 assert.equal(adminPrivacyValue('status','in_review','EN'),'Under review');
 assert.equal(adminPrivacyValue('status','constructor','EN'),'Not provided');
 assert.equal(adminPrivacyValue('organization','NEXA','EN'),'NEXA');
 assert.equal(adminPrivacyValue('created_at','2026-03-30T10:15:00Z','FR'),'30/03/2026 · 10:15');
 assert.equal(adminPrivacyValue('created_at','2026-03-30T10:15:00Z','EN'),'2026/03/30 · 10:15');
 assert.equal(adminPrivacyCopy('FR').back,'Revenir au registre');
 assert.equal(adminPrivacyCopy('EN').scope,'Search, filters and exports apply to the loaded page.');
 assert.match(adminPrivacyCommandError('CONFLICT','EN'),/no longer submitted/);
 assert.match(adminPrivacyCommandError('ROLE_DENIED','FR'),/pas autorisée/);
 assert.doesNotMatch(adminPrivacyCommandError('SQL_DIAGNOSTIC','EN'),/SQL_DIAGNOSTIC/);
});

test('the mounted tenant and platform privacy routes keep canonical data, authorization and cancellation',()=>{
 const workspace=read('src/components/admin/AdminWorkspace.tsx');
 const route=read('src/components/admin/AdminRoute.tsx');
 const tenant=read('src/app/[orgId]/(protected)/admin/[section]/page.tsx');
 const platform=read('src/app/platform/admin/[section]/page.tsx');
 const commands=read('src/components/admin/AdminProductActions.tsx');
 const model=read('src/lib/server/admin/readModelCore.ts');
 assert.match(tenant,/<AdminRoute scope="tenant" reference=\{orgId\} section=\{section\}/);
 assert.match(platform,/<AdminRoute scope="platform" section=\{section\}/);
 assert.match(route,/authorizedSection=requireAdminSection\(context,section\);/);
 assert.match(model,/privacy:\{table:"account_privacy_requests",select:"id,organization_id,user_id,request_type,status,created_at"\}/);
 assert.match(workspace,/isPrivacy&&!model.unavailable\?adminPrivacySelection\(model.rows,privacyValues,context.activeTenantId\)/);
 assert.match(workspace,/updatePrivacyWorkspace\(\{admin_privacy:row\?\.id\?\?""\}\)/);
 assert.match(workspace,/privacyValues.length>0&&!selectedPrivacy&&<P6CoverageNotice/);
 assert.match(workspace,/isPrivacy\?\[\.\.\.entries,\['id',privacyCopy.reference\]\]/);
 assert.match(workspace,/const headerHelp=.*isPrivacy\?privacyCopy.help:/);
 assert.match(workspace,/help=\{\{\.\.\.headerHelp,page:/);
 assert.match(commands,/const canCancel=String\(row.status\)==="submitted";/);
 assert.match(commands,/if\(!canCancel\|\|!reasonValid\(reason\)\|\|loading\)return;/);
 assert.match(commands,/runCommand\(context,\{action:"cancel_privacy_request",targetId:row.id,tenantId:String\(row.organization_id\),reason,payload:\{\}\}\)/);
});
