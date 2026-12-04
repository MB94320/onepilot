import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {adminOrganizationPaginationSearch, adminOrganizationSelection, adminOrganizationsCopy, adminOrganizationType, adminOrganizationValue, adminOrganizationsWorkspaceDefaults} from '../../src/components/admin/adminOrganizationsWorkspace.ts';
import {requireAdminSection, resolveAdminContext} from '../../src/lib/admin/adminContext.ts';
import {adminServerPageHref} from '../../src/lib/admin/adminUsersWorkspace.ts';
import {readAdminModel} from '../../src/lib/server/admin/readModelCore.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const organization = {id: 'a1111111-1111-4111-8111-111111111111', name: 'Example organization', slug: 'example-org', type: 'company', created_at: '2026-11-14T12:34:56Z'};
const read = (path: string) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');

test('the platform register accepts the protected administrative projection within the requested lot', async () => {
  const calls: unknown[] = [];
  const platform = resolveAdminContext({scope: 'platform', founder: true, actorId: 'synthetic-admin', tenant: null, membership: null, entitled: true, entitlements: []});
  const tenant = resolveAdminContext({scope: 'tenant', founder: true, actorId: 'synthetic-admin', tenant: {id: organization.id, name: organization.name, reference: organization.slug}, membership: null, entitled: true, entitlements: []});
  const db = {
    async rpc(name: string, args: unknown) {
      calls.push([name,args]);
      return {data: {scope:'platform',offset:50,limit:50,total:51,rows:[organization]}, error:null};
    },
    from() { throw new Error('Membership RLS must never supply the platform registry'); },
  } as unknown as Parameters<typeof readAdminModel>[0];

  await assert.rejects(readAdminModel(db, tenant, 'organizations'), /ROLE_DENIED/);
  assert.throws(() => requireAdminSection(tenant, 'organizations'), /ROLE_DENIED/);
  assert.deepEqual(calls, []);
  const model = await readAdminModel(db, platform, requireAdminSection(platform, 'organizations'), 1);
  assert.equal(model.unavailable, null);
  assert.deepEqual(calls, [['p6_admin_platform_organization_registry',{p_offset:50,p_field:null,p_query:null}]]);
  assert.equal(model.total, 51);
  assert.equal(model.limited, true);
  assert.deepEqual(model.rows, [{...organization, organization: organization.name}]);
});

test('F5 restores the exact organization and close or server pagination preserves table filters', () => {
  const path = '/platform/admin/organizations';
  const initial = new URLSearchParams('page=2&table.admin-organizations.sort=name&table.admin-organizations.search=example');
  const openUrl = new URL(path + '?' + mergeWorkspaceQuery(initial, adminOrganizationsWorkspaceDefaults, {admin_organization: organization.id}), 'http://localhost');
  const reloaded = new URL(openUrl.href);
  assert.equal(adminOrganizationSelection([organization], reloaded.searchParams.getAll('admin_organization')), organization);
  assert.equal(adminOrganizationSelection([organization], [organization.id.toUpperCase()]), organization);
  assert.equal(adminOrganizationSelection([], [organization.id]), null);
  assert.equal(adminOrganizationSelection([organization], ['example-org']), null);
  assert.equal(adminOrganizationSelection([organization], [organization.id, organization.id]), null);
  assert.equal(adminOrganizationSelection([organization, {...organization}], [organization.id]), null);
  assert.equal(mergeWorkspaceQuery(openUrl.searchParams, adminOrganizationsWorkspaceDefaults, {admin_organization: ''}), initial.toString());
  const next = new URL(adminServerPageHref(path, adminOrganizationPaginationSearch(openUrl.searchParams), 3), 'http://localhost');
  assert.equal(next.searchParams.get('page'), '3');
  assert.equal(next.searchParams.get('table.admin-organizations.sort'), 'name');
  assert.equal(next.searchParams.get('table.admin-organizations.search'), 'example');
  assert.equal(next.searchParams.has('admin_organization'), false);
});

test('the mounted register uses localized presentation and displays source errors separately from missing records', () => {
  const page = read('src/app/platform/admin/[section]/page.tsx');
  const route = read('src/components/admin/AdminRoute.tsx');
  const workspace = read('src/components/admin/AdminWorkspace.tsx');
  assert.match(page, /<AdminRoute scope="platform" section=\{section\}/);
  assert.match(route, /authorizedSection=requireAdminSection\(context,section\)/);
  assert.match(workspace, /isOrganizations=section==='organizations'&&context.scope==='platform'/);
  assert.match(workspace, /isOrganizations&&!model.unavailable\?adminOrganizationSelection\(model.rows,organizationValues\)/);
  assert.match(workspace, /onSelect=\{setDetail\}/);
  assert.match(workspace, /updateOrganizationsWorkspace\(\{admin_organization:row\?\.id\?\?""\}\)/);
  assert.match(workspace, /isOrganizations&&organizationValues.length>0&&!selectedOrganization&&<P6CoverageNotice/);
  assert.match(workspace, /isOrganizations\?organizationCopy.sourceUnavailable/);
  assert.match(workspace, /selectedOrganization&&<P6Drawer[\s\S]*<P6PropertyGrid[\s\S]*organizationCopy.back/);
  assert.equal(adminOrganizationType('company'), 'company');
  assert.equal(adminOrganizationValue('type', 'company', 'FR'), 'Entreprise');
  assert.equal(adminOrganizationValue('type', 'company', 'EN'), 'Company');
  assert.equal(adminOrganizationValue('type', 'unexpected', 'EN'), 'Unknown type');
  assert.equal(adminOrganizationValue('created_at', organization.created_at, 'FR'), '14/11/2026');
  assert.equal(adminOrganizationValue('created_at', organization.created_at, 'EN'), '2026/11/14');
  assert.equal(adminOrganizationValue('slug', null, 'EN'), 'Not provided');
  assert.equal(adminOrganizationsCopy('EN').back, 'Back to the register');
});
