import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {adminAlertSourceParameter, adminSecurityCopy, adminSecurityFacet, adminSecurityPaginationSearch, adminSecuritySelection, adminSecurityValue, adminSecurityWorkspaceDefaults} from '../../src/components/admin/adminSecurityWorkspace.ts';
import {adminServerPage, adminServerPageHref} from '../../src/lib/admin/adminUsersWorkspace.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const row = {id: 'a1111111-1111-4111-8111-111111111111', organization_id: 'tenant-a'};
const read = (path: string) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');

test('an Admin security record reopens from one exact URL value in the authorized page', () => {
  const path = '/tenant-a/admin/securite';
  const initial = new URLSearchParams('page=2&table.admin-security.search=One&table.admin-security.sort=mfa');
  const open = new URLSearchParams(mergeWorkspaceQuery(initial, adminSecurityWorkspaceDefaults, {admin_security_user: row.id}));
  const reload = new URL(path + '?' + open, 'http://localhost');
  assert.equal(adminSecuritySelection([row], reload.searchParams.getAll('admin_security_user'), 'tenant-a'), row);
  assert.equal(adminSecuritySelection([row], [row.id.toUpperCase()], null), row);
  assert.equal(adminSecuritySelection([row], [row.id], 'tenant-b'), null);
  assert.equal(adminSecuritySelection([{id: row.id}], [row.id], 'tenant-a'), null);
  assert.equal(adminSecuritySelection([], [row.id], 'tenant-a'), null);
  assert.equal(adminSecuritySelection([row, row], [row.id], 'tenant-a'), null);
  assert.equal(adminSecuritySelection([row], [row.id, row.id], 'tenant-a'), null);
  assert.equal(adminSecuritySelection([row], ['not-an-id'], 'tenant-a'), null);
  assert.equal(mergeWorkspaceQuery(open, adminSecurityWorkspaceDefaults, {admin_security_user: ''}), initial.toString());

  const next = new URL(adminServerPageHref(path, adminSecurityPaginationSearch(open), 3), 'http://localhost');
  assert.equal(next.pathname, path);
  assert.equal(adminServerPage(next.searchParams.get('page') ?? undefined), 3);
  assert.equal(next.searchParams.get('table.admin-security.search'), 'One');
  assert.equal(next.searchParams.get('table.admin-security.sort'), 'mfa');
  assert.equal(next.searchParams.has('admin_security_user'), false);
  open.set(adminAlertSourceParameter, 'account='+row.id+'&page=2');
  assert.equal(adminSecurityPaginationSearch(open).has(adminAlertSourceParameter),false);
  assert.equal(adminServerPage(['1', '2']), 0);
});

test('the security register distinguishes non-verified and unknown MFA with stable filters and localized display', () => {
  assert.deepEqual([true, false, null, 'true'].map(value => adminSecurityFacet('mfa', value)), ['verified', 'unverified', 'unknown', 'unknown']);
  assert.deepEqual([true, false, null].map(value => adminSecurityValue('mfa', value, 'FR')), ['Vérifiée', 'Non vérifiée', 'Non renseigné']);
  assert.deepEqual([true, false, null].map(value => adminSecurityValue('mfa', value, 'EN')), ['Verified', 'Not verified', 'Not provided']);
  assert.equal(adminSecurityValue('role', 'owner, admin', 'EN'), 'Owner, Administrator');
  assert.equal(adminSecurityValue('status', 'suspended', 'FR'), 'Suspendu');
  assert.equal(adminSecurityValue('last_activity', '2026-11-14T12:34:56Z', 'EN'), '2026/11/14 · 12:34');
  assert.equal(adminSecurityValue('last_activity', '2026-11-14T12:34:56Z', 'FR'), '14/11/2026 · 12:34');
  assert.match(adminSecurityCopy('EN').help.relations, /session’s assurance level/);
});

test('both Admin security scopes mount authorized reads and bind the URL detail to the localized register', () => {
  const workspace = read('src/components/admin/AdminWorkspace.tsx');
  const tenant = read('src/app/[orgId]/(protected)/admin/securite/page.tsx');
  const platform = read('src/app/platform/admin/[section]/page.tsx');
  const route = read('src/components/admin/AdminRoute.tsx');
  const readModel = read('src/lib/server/admin/readModelCore.ts');
  assert.match(tenant, /<AdminRoute scope="tenant" reference=\{orgId\} section="security" page=\{adminServerPage\(page\)\}/);
  assert.match(platform, /<AdminRoute scope="platform" section=\{section\}/);
  assert.match(route, /authorizedSection=requireAdminSection\(context,section\)/);
  assert.match(readModel, /"p6_admin_sessions" : "p6_admin_people"[\s\S]*p_tenant:context.activeTenantId,p_offset:page\*pageSize/);
  assert.match(workspace, /context.scope==="tenant"&&key==="security"\?"securite"/);
  assert.match(workspace, /isSecurity&&!model.unavailable\?adminSecuritySelection\(model.rows,securityValues,context.activeTenantId\)/);
  assert.match(workspace, /updateSecurityWorkspace\(\{admin_security_user:row\?\.id\?\?"",\[adminAlertSourceParameter\]:''\}\)/);
  assert.match(workspace, /isSecurity&&securityValues.length>0&&!selectedSecurity&&<P6CoverageNotice/);
  assert.match(workspace, /selectedSecurity&&<P6Drawer[\s\S]*<P6PropertyGrid[\s\S]*securityCopy.back/);
});
