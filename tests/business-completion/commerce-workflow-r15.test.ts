import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getCommerceOpportunityDrawerCopy} from '../../src/components/commerce/commerceOpportunityDrawerCopy.ts';
import {getP6CommerceCockpitCopy} from '../../src/lib/p6-ui/commerceCockpitCopy.ts';

const drawer=readFileSync('src/components/commerce/CommerceOpportunityDrawer.tsx','utf8');
const cockpit=readFileSync('src/components/p6/P6CommerceCockpit.tsx','utf8');
const route=readFileSync('src/app/api/organizations/[orgId]/business/route.ts','utf8');

test('active opportunity drawer binds every visible workflow label to a typed FR/EN dictionary',()=>{
 const fr=getCommerceOpportunityDrawerCopy('FR'),en=getCommerceOpportunityDrawerCopy('EN');
 assert.deepEqual(Object.keys(en),Object.keys(fr));
 for(const value of Object.values(en))assert.ok(value&&!/[éèàù]/i.test(value),value);
 for(const key of ['title','loading','unavailable','unavailableDetail','retry','reference','description','missing','relatedActions','returnCockpit','openOrganization','openAvv','openProject'] as const)assert.match(drawer,new RegExp(`copy\\.${key}`));
 assert.match(drawer,/<nav aria-label=\{copy\.relatedActions\}/);
 assert.doesNotMatch(drawer,/english\?/);
});

test('Commerce alert register defaults to affected opportunities and its active filter toggles safely',()=>{
  assert.match(cockpit,/commerceAlertRows\(model\.rows,organizationNames,issue\)/);
 assert.match(cockpit,/issue===alert\.key\?'':alert\.key/);
  assert.match(cockpit,/issue===alert\.key\?copy\.clearAlert:alert\.actionLabel/);
  assert.match(cockpit,/actionLabel:copy\.reviewMissingDates/);
 assert.match(cockpit,/copy\.alertRegister/);
  assert.match(cockpit,/emptyDescription=\{truncated\|\|historical\?copy\.alertNoneReturned:copy\.noAlertsDetail\}/);
  assert.doesNotMatch(cockpit,/emptyDescription=\{truncated\?copy\.alertNoneReturned/);
 const fr=getP6CommerceCockpitCopy('FR'),en=getP6CommerceCockpitCopy('EN');
 assert.equal(fr.alertRegister,'Opportunités avec points à qualifier');
 assert.equal(en.alertRegister,'Opportunities with items to qualify');
});

test('opportunity detail remains a fresh tenant-scoped READ and linked project has its own guard',()=>{
 assert.match(route,/p_module_key:'commerce',p_permission_key:'READ'/);
 assert.match(route,/from\('commercial_opportunities'\)[\s\S]*?\.eq\('organization_id',tenant\.id\)\.eq\('id',opportunityDetailId\)/);
 assert.match(route,/requireOrganizationAccess\(\{orgId:tenant\.id,[\s\S]*?PILOT_ROUTE_POLICIES\.projectDetail/);
 assert.doesNotMatch(drawer,/method:\s*['"]POST|service_role|supabase\.auth\.admin/);
});
