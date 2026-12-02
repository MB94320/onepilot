import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {businessNavigationRouteVisible, PILOTAGE_ACCESS_REGISTRY_PATH, visibleBusinessNavigation} from '../../src/lib/business/navigation.ts';
import {getPlatformAccessCopy,platformAccessExpiry,platformAccessState} from '../../src/components/access/platformAccessEditorCopy.ts';

test('historical access states distinguish archived, scheduled, suspended and expired grants',()=>{
  const now=Date.parse('2026-11-13T12:00:00Z');
  const grant={status:'active',archived_at:null,starts_at:'2026-11-01T12:00:00Z',ends_at:'2026-12-13T12:00:00Z'};
  assert.equal(platformAccessState(grant,now),'active');
  assert.equal(platformAccessExpiry(grant.ends_at,now),'soon');
  assert.equal(platformAccessExpiry('2026-12-13T12:00:01Z',now),'later');
  assert.equal(platformAccessExpiry('2026-11-13T12:00:00Z',now),'expired');
  assert.equal(platformAccessState({...grant,ends_at:'2026-11-13T11:00:00Z'},now),'expired');
  assert.equal(platformAccessState({...grant,status:'suspended'},now),'suspended');
  assert.equal(platformAccessState({...grant,starts_at:'2026-12-01T12:00:00Z'},now),'scheduled');
  assert.equal(platformAccessState({...grant,archived_at:'2026-11-01T12:00:00Z'},now),'archived');
  assert.equal(platformAccessState({...grant,ends_at:'unknown'},now),'unknown');
  assert.equal(platformAccessExpiry(null,now),'unspecified');
});

test('historical access route mounts a bilingual register and preserves the audited administration boundary',()=>{
  const en=getPlatformAccessCopy('EN');
  const fr=getPlatformAccessCopy('FR');
  assert.equal(en.page.title,'Access and sharing');
  assert.equal(en.register.deny,'Deny');
  assert.equal(en.register.expired,'Expired');
  assert.deepEqual(Object.keys(en.register),Object.keys(fr.register));
  const route=readFileSync('src/app/[orgId]/(protected)/(pilotage-access-registry)/pilotage/acces-partage/page.tsx','utf8');
  const page=readFileSync('src/components/access/PlatformAccessPage.tsx','utf8');
  assert.match(route,/<PlatformAccessPage params=\{params\}/);
  const guard=readFileSync('src/lib/server/authorization/pilotageRegistryAccess.ts','utf8');
  assert.match(route,/pilotageRegistryAccess\(\{/);
  assert.match(guard,/requireOrganizationAccess\(\{ orgId: organizationId, \.\.\.PILOT_ROUTE_POLICIES\.accessRegistry/);
  assert.match(route,/<P6ModuleDenied orgId=\{orgId\} reason=/);
  assert.doesNotMatch(route,/select-organization/);
  assert.match(page,/organizationId&&canAdmin&&!delegated\?.*\/admin\/utilisateurs/);
  assert.match(guard,/p6_pilotage_access_registry_delegated/);
  assert.match(guard,/assurance\.data\.currentLevel !== "aal2"/);
  assert.match(guard,/delegated\.error \|\| typeof delegated\.data !== "boolean"/);
  assert.match(route,/<PlatformAccessPage params=\{params\} delegated/);
  assert.match(page,/\.eq\("module_key","pilotage"\)\.contains\("submodule_keys",\["accès & partage"\]\)/);
  assert.match(page,/\.eq\("organization_id",organizationId\)/);
  assert.match(page,/if\(canReadResources\)\{[\s\S]*?\.eq\("organization_id",organizationId\)\.in\("id",employeeIds\.slice/);
  assert.match(page,/canCopy=\{false\} canExport=\{false\}/);
  assert.match(page,/access_view:"pilotage",access_state:"soon",access_search:""/);
  assert.match(page,/\.count===rows\.length/);
  assert.doesNotMatch(page,/\.(insert|update|delete|upsert)\(|formOpen|useMutation/);
});

test('delegated navigation opens only Accès & partage without parent READ',()=>{
  const modules=['documents'];
  const navigation=visibleBusinessNavigation(modules,true);
  assert.deepEqual(navigation.map(entry=>[entry.key,entry.href]),[
    ['pilotage',PILOTAGE_ACCESS_REGISTRY_PATH],['documents','/documents'],
  ]);
  assert.deepEqual(modules,['documents']);
  for(const path of ['/pilotage','/pilotage/rapports','/pilotage/objectifs']) {
    assert.equal(businessNavigationRouteVisible(path,'pilotage',modules,true),false);
  }
  assert.equal(businessNavigationRouteVisible(PILOTAGE_ACCESS_REGISTRY_PATH,'pilotage',modules,true),true);
  assert.equal(businessNavigationRouteVisible(PILOTAGE_ACCESS_REGISTRY_PATH,'pilotage',['pilotage'],false),false);
  assert.equal(visibleBusinessNavigation(modules).some(entry=>entry.key==='pilotage'),false);
  assert.equal(visibleBusinessNavigation(['pilotage'],true).find(entry=>entry.key==='pilotage')?.href,'/pilotage');
});

test('navigation and direct access use the same tenant-scoped server authority',()=>{
  const context=readFileSync('src/app/api/ui-context/route.ts','utf8');
  const sidebar=readFileSync('src/components/layout/Sidebar.tsx','utf8');
  const local=readFileSync('src/components/layout/BusinessLocalNav.tsx','utf8');
  const topbar=readFileSync('src/components/layout/Topbar.tsx','utf8');
  assert.match(context,/await pilotageRegistryAccess\(\{\s+organizationId: tenant\.id/);
  assert.match(context,/canAccessPilotageRegistry: registryAccess === "standard" \|\| registryAccess === "delegated"/);
  assert.match(sidebar,/visibleBusinessNavigation\(context\.allowedModules,!simulation\?\.active&&context\.canAccessPilotageRegistry\)/);
  assert.match(local,/businessNavigationRouteVisible\(link\.href,'pilotage',ctx\.allowedModules,canAccessPilotageRegistry\)/);
  assert.match(topbar,/businessNavigationRouteVisible\(chapter\.href/);
});
