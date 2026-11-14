import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {contactStatus,thirdPartyStatusKey} from '../../src/lib/business/thirdPartyPresentation.ts';

test('contact lifecycle is explicit and missing/unknown states never become active',()=>{
  assert.deepEqual(contactStatus({status:'ACTIVE'}),{label:'Actif',tone:'success',badgeColor:'active'});
  assert.deepEqual(contactStatus({status:'SUSPENDED'}),{label:'Suspendu',tone:'warning'});
  assert.deepEqual(contactStatus({status:'ARCHIVED'}),{label:'Archivé',tone:'neutral'});
  for(const status of [undefined,null,'','UNKNOWN','constructor'])assert.deepEqual(contactStatus({status}),{label:'Non renseigné',tone:'neutral'});
  assert.deepEqual(contactStatus({status:'ACTIVE'},true),{label:'Active',tone:'success',badgeColor:'active'});
  assert.equal(thirdPartyStatusKey('ACTIVE'),'active');
  assert.equal(thirdPartyStatusKey('IN_REVIEW'),'in_review');
  assert.equal(thirdPartyStatusKey('REVOKED'),'revoked');
  assert.equal(contactStatus({status:'IN_REVIEW'},true).label,'In review');
  assert.equal(contactStatus({status:'REVOKED'},true).label,'Revoked');
  assert.equal(thirdPartyStatusKey('constructor'),'unknown');
});

test('contact status is an independent table/export field and visible in cards and detail',()=>{
  const source=readFileSync(new URL('../../src/components/commerce/ThirdPartiesWorkspace.tsx',import.meta.url),'utf8');
  assert.match(source,/key:'status',label:copy\.status,value:contactStatusFilter,displayValue:c=>contactStatus\(c,english\)\.label/);
  assert.match(source,/const contactStatusFilter=.*=>contactStatus\(contact\)\.label/);
  assert.match(source,/value:c=>c\.relationship,displayValue:relationship/);
  assert.match(source,/label:copy\.status,value:<P6SemanticBadge \{\.\.\.contactStatus\(selectedContact,english\)\}/);
  assert.equal((source.match(/badges=\{<P6SemanticBadge \{\.\.\.contactStatus\(contact,english\)\}/g)??[]).length,2);
});
