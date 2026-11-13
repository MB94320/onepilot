import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getProfileOrganizationCopy, profileOrganizationGrants, profileOrganizationLabel, profileOrganizationQueryDefaults, readProfileOrganization } from '../../src/components/profile/profileOrganizationCopy.ts';
import { mergeWorkspaceQuery } from '../../src/lib/p6-ui/workspaceQuery.ts';

const a='10000000-0000-4000-8000-000000000001';
const b='20000000-0000-4000-8000-000000000002';
const membership={id:a,name:'Alpha',role:'member',status:'active',domains:['projects'],scopes:['project']};
const grants=[
 {id:'grant-1',organization_id:a,module_key:'projects',scope_key:'project',effect:'allow'},
 {id:'grant-2',organization_id:a,module_key:'projects',scope_key:'project',effect:'deny'},
 {id:'grant-3',organization_id:b,module_key:'resources',scope_key:'tenant',effect:'deny'},
];

test('Profile restores only a loaded membership and preserves section and table filters on open and close',()=>{
 const original=new URLSearchParams('profile_section=organizations&table.profile-organizations.search=Alpha');
 const open=new URLSearchParams(mergeWorkspaceQuery(original,profileOrganizationQueryDefaults,{profile_organization:a}));
 const reload=new URLSearchParams(open.toString());
 assert.equal(readProfileOrganization([membership],reload.getAll('profile_organization')),membership);
 assert.equal(readProfileOrganization([{...membership,role:'owner'}],reload.getAll('profile_organization'))?.role,'owner');
 for(const values of [[b],[a,a],['../profile'],[]])assert.equal(readProfileOrganization([membership],values),null);
 const close=new URLSearchParams(mergeWorkspaceQuery(reload,profileOrganizationQueryDefaults,{profile_organization:''}));
 assert.equal(close.has('profile_organization'),false);
 assert.equal(close.get('profile_section'),'organizations');
 assert.equal(close.get('table.profile-organizations.search'),'Alpha');
});

test('scoped rules are limited to the selected organization and retain both recorded effects',()=>{
 const snapshot={grants,unavailable:[]};
 assert.deepEqual(profileOrganizationGrants(snapshot,a),{state:'ready',rows:[grants[0],grants[1]]});
 assert.deepEqual(profileOrganizationGrants({grants:[grants[2]],unavailable:[]},a),{state:'empty',rows:[]});
 assert.deepEqual(profileOrganizationGrants({grants,unavailable:['Accès ciblés']},a),{state:'unavailable',rows:[]});
 assert.equal(profileOrganizationLabel('effects','allow','FR'),'Autorisation');
 assert.equal(profileOrganizationLabel('effects','deny','EN'),'Deny');
 assert.equal(profileOrganizationLabel('effects','toString','EN'),'Not provided');
 assert.equal(profileOrganizationLabel('statuses','revoked','EN'),'Revoked');
 assert.equal(profileOrganizationLabel('roles','tenant_owner','FR'),'Propriétaire');
 assert.deepEqual(Object.keys(getProfileOrganizationCopy('FR').help),Object.keys(getProfileOrganizationCopy('EN').help));
});

test('the active Profile route mounts a localized membership table, scoped detail and unavailable states',()=>{
 const route=readFileSync('src/app/profile/page.tsx','utf8');
 const workspace=readFileSync('src/components/profile/ProfileWorkspace.tsx','utf8');
 assert.match(route,/await readSelfProfile\(\)[\s\S]*<ProfileWorkspace model=\{model\}/);
 assert.match(workspace,/section==='organizations'&&<ProfileOrganizations model=\{model\}/);
 assert.match(workspace,/readProfileOrganization\(model\.organizations,selection\)/);
 assert.match(workspace,/selectedId=\{selected\?\.id\} onSelect=\{row=>setSelected\(row\.id\)\}/);
 assert.match(workspace,/profileOrganizationGrants\(model,selected\.id\)/);
 assert.match(workspace,/grants\.state==='unavailable'\?<P6CoverageNotice[\s\S]*grants\.state==='empty'\?<P6EmptyState/);
 assert.match(workspace,/label=\{profileOrganizationLabel\('effects',grant\.effect,language\)\} semanticValue=\{grant\.effect\}/);
});
