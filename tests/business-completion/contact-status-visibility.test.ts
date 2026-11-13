import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {contactStatus} from '../../src/lib/business/thirdPartyPresentation.ts';

test('contact lifecycle is explicit and missing/unknown states never become active',()=>{
  assert.deepEqual(contactStatus({status:'ACTIVE'}),{label:'Actif',tone:'success',badgeColor:'active'});
  assert.deepEqual(contactStatus({status:'SUSPENDED'}),{label:'Suspendu',tone:'warning'});
  assert.deepEqual(contactStatus({status:'ARCHIVED'}),{label:'Archivé',tone:'neutral'});
  for(const status of [undefined,null,'','UNKNOWN','constructor'])assert.deepEqual(contactStatus({status}),{label:'Non renseigné',tone:'neutral'});
});

test('contact status is an independent table/export field and visible in cards and detail',()=>{
  const source=readFileSync(new URL('../../src/components/commerce/ThirdPartiesWorkspace.tsx',import.meta.url),'utf8');
  assert.match(source,/key:"status",label:"Statut",value:c=>contactStatus\(c\)\.label/);
  assert.match(source,/\["Statut",contactStatus\(selectedContact\)\.label\]/);
  assert.equal((source.match(/badges=\{<P6SemanticBadge \{\.\.\.contactStatus\(contact\)\}/g)??[]).length,2);
});
