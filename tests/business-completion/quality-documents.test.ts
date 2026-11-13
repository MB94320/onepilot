import { test } from 'node:test';
import assert from 'node:assert/strict';
import { documentStatusLabel, documentCategoryLabel, documentPhaseLabel, qualityDocumentProjection, qualityDocumentGaps } from '../../src/lib/business/documentReferences.ts';

const row = { id: 'doc-1', organization_id: 'a', module_key: 'quality', code: 'PRO-001', title: 'Procédure', status: 'approved', category: 'procedure', version: '1', owner_name: 'Qualité', is_mandatory: true, source_reference: 'CONFIDENTIEL', download_url: '/private/file' };
test('document projection preserves canonical identity and excludes other tenants, modules and archives', () => {
  const rows = qualityDocumentProjection([row, { ...row, organization_id: 'b' }, { ...row, module_key: 'commerce' }, { ...row, archived_at: '2026-01-01' }], 'a');
  assert.equal(rows.length, 1); assert.equal(rows[0].id, row.id);
  assert.equal(JSON.stringify(rows).includes('CONFIDENTIEL'), false);
  assert.equal(JSON.stringify(rows).includes('/private/file'), false);
});
test('approval does not conceal missing mandatory file, owner or version', () => {
  const [document] = qualityDocumentProjection([{ ...row, owner_name: null, version: null, download_url: null }], 'a');
  assert.deepEqual(qualityDocumentGaps(document), ['Responsable non renseigné', 'Version non renseignée', 'Fichier obligatoire non référencé']);
});
test('unknown document codes remain neutral French labels, never raw English or compliant', () => {
  assert.equal(documentStatusLabel('future_state'), 'Statut non référencé');
  assert.equal(documentStatusLabel(null), 'Non renseigné');
  assert.equal(documentCategoryLabel('future_category'), 'Catégorie non référencée');
  assert.equal(documentPhaseLabel('delivery'), 'Réalisation');
  const [document] = qualityDocumentProjection([{ ...row, status: 'future_state' }], 'a');
  assert.ok(qualityDocumentGaps(document).includes('Statut non référencé'));
});

test('recorded quality category and historical phase aliases have canonical French labels',()=>{
 assert.equal(documentCategoryLabel('quality'),'Qualité');
 assert.equal(documentPhaseLabel('AVV & Delivery'),'Avant-vente et réalisation');
 assert.equal(documentPhaseLabel('AVV et Delivery'),'Avant-vente et réalisation');
 assert.equal(documentPhaseLabel('future_phase'),'Phase non référencée');
});
