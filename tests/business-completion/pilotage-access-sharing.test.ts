import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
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
  assert.match(route,/requireOrganizationAccess\(\{ orgId, \.\.\.PILOT_ROUTE_POLICIES\.accessRegistry/);
  assert.match(route,/<P6ModuleDenied orgId=\{orgId\} reason=/);
  assert.doesNotMatch(route,/select-organization/);
  assert.match(page,/organizationId&&canAdmin&&!delegated\?.*\/admin\/utilisateurs/);
  assert.match(route,/p6_pilotage_access_registry_delegated/);
  assert.match(route,/assurance\.data\.currentLevel !== "aal2"/);
  assert.match(route,/delegated\.error \|\| typeof delegated\.data !== "boolean"/);
  assert.match(route,/<PlatformAccessPage params=\{params\} delegated/);
  assert.match(page,/\.eq\("module_key","pilotage"\)\.contains\("submodule_keys",\["accès & partage"\]\)/);
  assert.match(page,/\.eq\("organization_id",organizationId\)/);
  assert.match(page,/if\(canReadResources\)\{[\s\S]*?\.eq\("organization_id",organizationId\)\.in\("id",employeeIds\.slice/);
  assert.match(page,/canCopy=\{false\} canExport=\{false\}/);
  assert.match(page,/access_view:"pilotage",access_state:"soon",access_search:""/);
  assert.match(page,/\.count===rows\.length/);
  assert.doesNotMatch(page,/\.(insert|update|delete|upsert)\(|formOpen|useMutation/);
});
