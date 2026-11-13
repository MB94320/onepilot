import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {commerceCockpitHref,commerceOpportunityHref} from '../../src/lib/business/commerceContinuity.ts';
import {getCommerceOpportunityDrawerCopy} from '../../src/components/commerce/commerceOpportunityDrawerCopy.ts';

const id='7464f718-ace7-4090-93f0-8a5abd97699f';
const drawer=readFileSync('src/components/commerce/CommerceOpportunityDrawer.tsx','utf8');
const cockpit=readFileSync('src/components/p6/P6CommerceCockpit.tsx','utf8');

test('opportunity drawer localizes missing description without replacing stored content',()=>{
 assert.equal(getCommerceOpportunityDrawerCopy('EN').missing,'Not provided');
 assert.equal(getCommerceOpportunityDrawerCopy('FR').missing,'Non renseigné');
 assert.match(drawer,/data\.description\?\.trim\(\)\?data\.description:copy\.missing/);
 assert.match(drawer,/>\{copy\.openOrganization\}<\/Link>/);
 assert.doesNotMatch(drawer,/Return to organization/);
});

test('cockpit opportunity links carry only validated return context and restore its filters',()=>{
 const context={view:'alerts',search:'Atlas & NEXA',issue:'missingDate'};
 const href=commerceOpportunityHref('nexa-conseil',id,context);
 assert.equal(href,`/nexa-conseil/commerce/workflow?opportunityId=${id}&cockpitView=alerts&cockpitSearch=Atlas+%26+NEXA&cockpitIssue=missingDate`);
 assert.equal(commerceCockpitHref('nexa-conseil',context),'/nexa-conseil/commerce?view=alerts&search=Atlas+%26+NEXA&issue=missingDate');
 assert.match(cockpit,/commerceOpportunityHref\(orgId,row\.id,\{view:tab,search,issue\}\)/);
 assert.match(drawer,/>\{copy\.returnCockpit\}<\/Link>/);
});

test('return contract rejects arbitrary paths, unknown views, issues and control characters',()=>{
 assert.equal(commerceCockpitHref('NEXA',{view:'https://evil.test',search:'ok\nno',issue:'admin'}),'/NEXA/commerce');
 assert.equal(commerceOpportunityHref('NEXA',id,{view:'summary',search:'client'}),`/NEXA/commerce/workflow?opportunityId=${id}&cockpitView=summary&cockpitSearch=client`);
 assert.equal(commerceOpportunityHref('NEXA','legacy-id',{view:'summary'}),null);
});
