import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {qualityReferenceOptions} from '../../src/lib/business/taxonomies.ts';
import {businessErrors} from '../../src/lib/business/command.ts';
test('review template editor exposes the editable criterion expected by validation',()=>{
 const source=readFileSync(new URL('../../src/components/p6/P6BusinessConfiguration.tsx',import.meta.url),'utf8');
 assert.match(source,/value=\{c\.category\}/);
 assert.match(source,/category:e\.target\.value/);
 assert.match(source,/Attendu du critère/);assert.doesNotMatch(source,/Attendu \/ catégorie du critère/);
 assert.match(source,/Ajouter un critère/);assert.match(source,/Retirer le critère/);
 assert.match(source,/configuration\.canPublishTemplate/);
});
test('all five existing audit schema types use governed French labels',()=>{
 assert.deepEqual(qualityReferenceOptions('audit_type').map(option=>option.value),['avv','delivery','closure','internal','client']);
 assert.equal(qualityReferenceOptions('audit_type').find(option=>option.value==='internal')?.label,'Interne');
});
test('organisation and contact edit preserve a visibly archived current state',()=>{
 const source=readFileSync(new URL('../../src/components/p6/P6OrganizationContactForm.tsx',import.meta.url),'utf8');
 const copy=readFileSync(new URL('../../src/components/commerce/thirdPartyWorkspaceCopy.ts',import.meta.url),'utf8');
 assert.match(source,/Object\.entries\(copy\.form\.statuses\)/);
 assert.match(copy,/ARCHIVED:'Archivé'/);
 assert.match(copy,/ARCHIVED:'Archived'/);
});

test('a numbering race returns a precise French immutable-reference reason, not an unavailable-service error',()=>{
 assert.match(businessErrors.NUMBERING_ALREADY_STARTED,/numérotation.*figée/);
 assert.doesNotMatch(businessErrors.NUMBERING_ALREADY_STARTED,/NUMBERING_ALREADY_STARTED|indisponible/);
 const source=readFileSync(new URL('../../src/components/p6/P6BusinessConfiguration.tsx',import.meta.url),'utf8');
 assert.match(source,/<P6Drawer size="large" expandable/);
});
