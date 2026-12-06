import assert from 'node:assert/strict';
import {test} from 'node:test';
import {financeClientFilterValue,financeClientsForProjects,financeProjectClientReference} from '../../src/lib/finance/financeClientScope.ts';

const tenant='10000000-0000-0000-0000-000000000001';
const otherTenant='10000000-0000-0000-0000-000000000002';
const current='10000000-0000-0000-0000-000000000011';
const delivered='10000000-0000-0000-0000-000000000012';
const legacy='10000000-0000-0000-0000-000000000013';
const project={id:'p',organization_id:tenant,client_id:legacy,source_snapshot:{third_party_id:delivered}};
const client=(id=delivered,organization_id=tenant)=>({id,organization_id,legal_name:'Client canonique',status:'ACTIVE',roles:['client']});
const old={id:legacy,organization_id:tenant,name:'Client historique'};

test('prefers the explicit Commerce link, then handover provenance, then the legacy relation',()=>{
 assert.equal(financeProjectClientReference({...project,client_organization_id:current},tenant)?.key,'commerce:'+current);
 assert.equal(financeProjectClientReference(project,tenant)?.key,'commerce:'+delivered);
 assert.equal(financeProjectClientReference({...project,source_snapshot:null},tenant)?.key,'historique:'+legacy);
 assert.equal(financeProjectClientReference({...project,client_organization_id:'bad'},tenant),null);
 assert.equal(financeProjectClientReference(project,otherTenant),null);
});

test('exposes only visible, same-tenant clients and no substitute label for an invisible canonical tier',()=>{
 assert.equal(financeClientsForProjects(tenant,[project],[client()],[old]).get('p')?.label,'Client canonique');
 assert.equal(financeClientsForProjects(tenant,[project],[],[old]).size,0);
 assert.equal(financeClientsForProjects(tenant,[project],[client(delivered,otherTenant)],[old]).size,0);
 assert.equal(financeClientsForProjects(tenant,[project],[{...client(),status:'ARCHIVED'}],[old]).size,0);
 assert.equal(financeClientsForProjects(tenant,[project],[{...client(),roles:['supplier']}],[old]).size,0);
 assert.equal(financeClientsForProjects(tenant,[{...project,source_snapshot:null}],[],[old]).get('p')?.label,'Client historique');
 assert.equal(financeClientsForProjects(tenant,[{...project,organization_id:otherTenant}],[client()],[old]).size,0);
});

test('old UUID URLs resolve only when a visible namespace remains unambiguous',()=>{
 const key='commerce:'+delivered;
 assert.equal(financeClientFilterValue(delivered,[key]),key);
 assert.equal(financeClientFilterValue(delivered,[]),delivered);
 assert.equal(financeClientFilterValue(delivered,[key,'historique:'+delivered]),delivered);
 assert.equal(financeClientFilterValue('commerce:'+legacy,[key]),'commerce:'+legacy);
});
