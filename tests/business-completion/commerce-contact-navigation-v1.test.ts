import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {commerceContactParty,commerceContactSelection,commercePartyOriginContact} from '../../src/lib/business/commerceContactNavigation.ts';
import {getThirdPartyWorkspaceCopy} from '../../src/components/commerce/thirdPartyWorkspaceCopy.ts';

const party={id:'11111111-1111-4111-8111-111111111111'};
const otherParty={id:'22222222-2222-4222-8222-222222222222'};
const contact={id:'33333333-3333-4333-8333-333333333333',externalOrganizationId:party.id};
const otherContact={id:'44444444-4444-4444-8444-444444444444',externalOrganizationId:otherParty.id};
const contacts=[contact,otherContact];

test('contact deep links stay exact after reload, and closed or ambiguous rows never fall back to another contact',()=>{
 const query=new URLSearchParams({entityView:'contacts',contactId:contact.id,'table.contacts.search':'Operations'});
 assert.equal(commerceContactSelection(new URLSearchParams(query.toString()),contacts).contact,contact);
 assert.deepEqual(commerceContactSelection(query,[otherContact]),{requested:true,contact:null});
 assert.deepEqual(commerceContactSelection(query,[contact,contact]),{requested:true,contact:null});
 query.append('contactId',contact.id);
 assert.deepEqual(commerceContactSelection(query,contacts),{requested:true,contact:null});
 assert.equal(commerceContactSelection(new URLSearchParams({contactId:'legacy:contact'}),contacts).contact,null);
});

test('return to contact is offered only for the same uniquely visible organization relationship',()=>{
 const origin=new URLSearchParams({contactOrigin:contact.id});
 assert.equal(commerceContactParty(contact,[party,otherParty]),party);
 assert.equal(commerceContactParty(contact,[otherParty]),null);
 assert.equal(commerceContactParty(contact,[party,party]),null);
 assert.equal(commercePartyOriginContact(origin,party,contacts),contact);
 assert.equal(commercePartyOriginContact(origin,otherParty,contacts),null);
 assert.equal(commercePartyOriginContact(origin,party,[otherContact]),null);
 origin.append('contactOrigin',otherContact.id);
 assert.equal(commercePartyOriginContact(origin,party,contacts),null);
});

test('the mounted directory uses fresh read results, retains workspace filters and localizes read and form actions',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/commerce/tiers/page.tsx','utf8');
 const page=readFileSync('src/components/commerce/ThirdPartiesWorkspace.tsx','utf8');
 const form=readFileSync('src/components/p6/P6OrganizationContactForm.tsx','utf8');
 assert.match(route,/<ThirdPartiesPage/);
 assert.match(page,/commerceContactSelection\(workspaceSearch,mode==='canonical'\?contacts:\[\]\)/);
 assert.match(page,/entityView:'organizations',partyId:selectedContactParty\.id,contactOrigin:selectedContact\.id,contactId:''/);
 assert.match(page,/entityView:'contacts',partyId:'',contactOrigin:'',contactId:originContact\.id/);
 assert.match(page,/footer=\{<>[\s\S]*?<P6Button onClick=\{returnContact\?\?onClose\}>\{returnContact\?copy\.contactBack:copy\.back\}/);
 assert.match(page,/const canWrite=mode==='canonical'&&Boolean\(capabilities\.data\?\.canWrite\)&&!capabilities\.error/);
 assert.match(form,/organizationId:fields\.organizationId\|\|null/);
 assert.match(form,/P6BusinessForm dirty=\{dirty\} valid=\{valid\}/);
 assert.match(form,/surface\.auditReason/);
 assert.match(form,/p6CountryLabel\(country,language\)/);
 const fr=getThirdPartyWorkspaceCopy(false),en=getThirdPartyWorkspaceCopy(true);
 assert.deepEqual(Object.keys(fr),Object.keys(en));
 assert.equal(fr.openOrganization,'Ouvrir l’organisation');
 assert.equal(en.contactBack,'Back to contact');
 assert.equal(en.form.editContact,'Edit contact');
 assert.deepEqual(Object.keys(fr.form.statuses),Object.keys(en.form.statuses));
});
