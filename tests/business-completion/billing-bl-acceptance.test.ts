import test from 'node:test';
import assert from 'node:assert/strict';
import {billingBdfReference, billingBlReference, billingBlReferenceMaxLength, readBillingBlAttestation, readBillingBlAvailability, readBillingBlProofs} from '../../src/lib/finance/billingBlAcceptance.ts';

const reference = 'BL-2026-001';

test('le sélecteur n’accepte que les références BL définitives', () => {
  assert.equal(billingBlReference(' bl-2026-001 '), reference);
  assert.equal(billingBlReference('BFA-2026-001'), null);
  assert.equal(billingBlReference('BL-2026-000'), null);
});

test('la disponibilité sépare attente, dérive et solde accepté exact', () => {
  const valid = {reference, state: 'accepted', currency: 'EUR', acceptedOn: '2026-12-01',
    lines: [{lineNumber: 1, unit: 'day', remainingQuantity: '0.400000', remainingCents: 4000}]};
  assert.deepEqual(readBillingBlAvailability(valid, reference), {
    state: 'accepted', currency: 'EUR', acceptedOn: '2026-12-01', lines: valid.lines,
  });
  assert.deepEqual(readBillingBlAvailability({reference, state: 'evidence_changed', lines: []}, reference), {state: 'evidence_changed'});
  assert.throws(() => readBillingBlAvailability({...valid, state: 'awaiting_acceptance'}, reference), /SOURCE_INVALID/);
  assert.throws(() => readBillingBlAvailability({...valid, acceptedOn: '2026-11-31'}, reference), /SOURCE_INVALID/);
  assert.throws(() => readBillingBlAvailability({...valid, lines: [{...valid.lines[0], remainingQuantity: '-0.4'}]}, reference), /SOURCE_INVALID/);
  assert.throws(() => readBillingBlAvailability({...valid, lines: [{...valid.lines[0], remainingCents: -400}]}, reference), /SOURCE_INVALID/);
  assert.throws(() => readBillingBlAvailability(valid, 'BL-2026-002'), /SOURCE_INVALID/);
});

test('les preuves exigent deux UUID cohérents et une version sans doublon', () => {
  const proof = {documentId: '10000000-0000-0000-0000-000000000101',
    versionId: '10000000-0000-0000-0000-000000000111', code: 'GED-010', versionNumber: 2, title: 'Réception du BL'};
  assert.deepEqual(readBillingBlProofs({reference, proofs: [proof]}, reference), [proof]);
  assert.throws(() => readBillingBlProofs({reference, proofs: [proof, proof]}, reference), /SOURCE_INVALID/);
  assert.throws(() => readBillingBlProofs({reference, proofs: [{...proof, versionId: 'source.pdf'}]}, reference), /SOURCE_INVALID/);
});

test('un reçu doit confirmer la même date et le mode de constatation humaine', () => {
  const data = {reference, proofKind: 'client_document_attested', acceptedOn: '2026-12-01', recordedAt: '2026-12-01T22:00:00Z'};
  assert.deepEqual(readBillingBlAttestation(data, reference, '2026-12-01'), {acceptedOn: '2026-12-01'});
  assert.throws(() => readBillingBlAttestation({...data, proofKind: 'signature_verified'}, reference, '2026-12-01'), /SOURCE_INVALID/);
  assert.throws(() => readBillingBlAttestation(data, reference, '2026-12-02'), /SOURCE_INVALID/);
});

test('BL et BFA admettent 1000 et la borne entière sans accepter les alias à zéro initial', () => {
  assert.equal(billingBlReference(' bl-2026-1000 '), 'BL-2026-1000');
  assert.equal(billingBdfReference('BFA-2026-1000'), 'BFA-2026-1000');
  assert.equal(billingBlReference('BL-2026-2147483647')?.length, billingBlReferenceMaxLength);
  assert.equal(billingBdfReference('BFA-2026-2147483647'), 'BFA-2026-2147483647');
  assert.equal(billingBlReference('BL-2026-0999'), null);
  assert.equal(billingBdfReference('BFA-2026-2147483648'), null);
});
