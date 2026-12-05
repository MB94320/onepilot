'use client';

import {useState} from 'react';
import Link from 'next/link';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {goldenInputClassName, goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6Button} from '@/components/p6/P6Primitives';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {useAuth} from '@/lib/AuthContext';
import {FinanceBillingBlEvidenceIntake, FinanceBillingBlEvidenceReview} from './FinanceBillingBlEvidenceIntake';
import {documentCataloguePath} from '@/lib/business/documentReferences';
import {billingBlReference, billingBlReferenceMaxLength, readBillingBlAttestation, readBillingBlAvailability, readBillingBlProofs, type BillingBdfAllocation} from '@/lib/finance/billingBlAcceptance';
import {formatBillingDraftCents} from '@/lib/finance/billingDraftPdf';
import {billingDocumentUnits, type BillingDocumentUnit} from '@/lib/finance/billingDocumentDraft';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {createClient} from '@/lib/supabase/client';

type Language = 'FR' | 'EN';
type Scope = {organizationId: string; language: Language};
type AllocationChoice = {
  currency: string;
  unit: BillingDocumentUnit;
  onSelect: (allocation: BillingBdfAllocation) => void;
};

const copy = {
  FR: {
    title: 'Réception du BL et solde facturable', billable: 'Solde facturable par ligne',
    receipt: 'Attestation de réception', pending: 'Attente d’une preuve d’acceptation client.',
    blocked: 'La preuve GED a changé. Le solde est bloqué pour contrôle.',
    denied: 'Ce BL est inaccessible dans votre périmètre Finance.',
    unavailable: 'Le solde facturable est indisponible.',
    unsupported: 'Le calcul du solde sur BL accepté est indisponible sur cet environnement.',
    loading: 'Lecture du BL…', retry: 'Réessayer', receivedOn: 'Acceptation constatée le',
    line: 'Ligne BL', unit: 'Unité', qty: 'Quantité restante', amount: 'Solde HT',
    units: ['Heure', 'Jour', 'Unité', 'Forfait', '%'],
    reference: 'Référence du BL', lookup: 'Consulter le solde', open: 'Ouvrir le BL émis', oldReference: 'Référence BL introuvable.',
    selectLine: 'Choisir cette ligne', currencyMismatch: 'Devise différente du BdF.',
    unitMismatch: 'Unité différente de la ligne BdF.', consumed: 'Quantité restante épuisée.',
    proof: 'Preuve PDF et version GED', select: 'Choisir une preuve', view: 'Consulter la preuve dans la GED',
    noProof: 'Aucun PDF privé approuvé et rattaché à ce BL n’est visible dans la GED.',
    proofRestricted: 'L’attestation exige les droits d’approbation Finance et de lecture GED.',
    proofUnavailable: 'La liste des preuves admissibles est indisponible.',
    openGed: 'Ouvrir la GED', version: 'Version',
    signer: 'Signataire côté client', date: 'Date d’acceptation',
    reviewed: 'J’ai vérifié que cette pièce atteste l’acceptation client de ce BL.',
    attest: 'Enregistrer la constatation', recording: 'Enregistrement…',
    refused: 'Attestation refusée ou indisponible. Vérifiez la preuve et la date.',
    changed: 'Ce BL a déjà fait l’objet d’une attestation différente.',
  },
  EN: {
    title: 'Delivery note receipt and billable balance', billable: 'Remaining billable lines',
    receipt: 'Receipt attestation', pending: 'Awaiting evidence of customer acceptance.',
    blocked: 'The document evidence changed. The balance is held for review.',
    denied: 'This delivery note is outside your Finance scope.',
    unavailable: 'The billable balance is unavailable.',
    unsupported: 'Accepted delivery note balances are unavailable in this environment.',
    loading: 'Loading delivery note…', retry: 'Retry', receivedOn: 'Acceptance recorded for',
    line: 'Delivery line', unit: 'Unit', qty: 'Remaining quantity', amount: 'Balance excl. tax',
    units: ['Hour', 'Day', 'Unit', 'Fixed price', '%'],
    reference: 'Delivery note reference', lookup: 'Check balance', open: 'Open issued delivery note', oldReference: 'Delivery note not found.',
    selectLine: 'Choose this line', currencyMismatch: 'Currency differs from the billing request.',
    unitMismatch: 'Unit differs from the billing request line.', consumed: 'No quantity remains on this line.',
    proof: 'PDF evidence and document version', select: 'Choose evidence', view: 'Open the evidence catalogue entry',
    noProof: 'No approved private PDF linked to this delivery note is visible in the document catalogue.',
    proofRestricted: 'Attestation requires Finance approval and document read permissions.',
    proofUnavailable: 'The list of eligible evidence is unavailable.',
    openGed: 'Open Documents', version: 'Version',
    signer: 'Customer signatory', date: 'Date of acceptance',
    reviewed: 'I verified that this document records customer acceptance of this delivery note.',
    attest: 'Record attestation', recording: 'Saving…',
    refused: 'Attestation refused or unavailable. Check the evidence and date.',
    changed: 'A different attestation already exists for this delivery note.',
  },
} as const;

const missingFunction = (error: {code: string} | null) => error?.code === 'PGRST202' || error?.code === '42883';
const errorCode = (error: unknown) => error && typeof error === 'object' && 'code' in error ? error.code : null;

function useBlAvailability(organizationId: string, reference: string | null) {
  const {rawUser} = useAuth();
  const key = ['finance-bl-availability', rawUser?.id, organizationId, reference];
  const query = useQuery({queryKey: key, enabled: Boolean(reference && rawUser?.id), retry: false, gcTime: 0,
    queryFn: async ({signal}) => {
      if (!reference) return null;
      const result = await createClient().rpc('p6one_billing_document_bl_availability' as never, {
        p_tenant: organizationId, p_reference: reference,
      } as never).abortSignal(signal);
      if (missingFunction(result.error)) return null;
      if (result.error) throw result.error;
      return readBillingBlAvailability(result.data, reference);
    },
  });
  return {query, key, userId: rawUser?.id};
}

export function FinanceBillingBlAvailabilityLookup({organizationId, language, allocation, canRecord = false}: Scope & {
  allocation?: AllocationChoice; canRecord?: boolean;
}) {
  const labels = copy[language];
  const [typed, setTyped] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const reference = billingBlReference(typed);
  return <section className="space-y-2" aria-label={canRecord ? labels.title : labels.billable}>
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-sm">{labels.reference}
        <input className={goldenInputClassName} placeholder="BL-2026-001" value={typed} maxLength={billingBlReferenceMaxLength}
          onChange={event => {setTyped(event.target.value); setSelected(null);}}
          onKeyDown={event => {if (event.key === 'Enter') {event.preventDefault(); if (reference) setSelected(reference);}}} />
      </label>
      <P6Button type="button" disabled={!reference} onClick={() => setSelected(reference)}>{canRecord ? labels.open : labels.lookup}</P6Button>
    </div>
    {selected && <BlAvailability key={selected} organizationId={organizationId} reference={selected} language={language} allocation={allocation} canRecord={canRecord} />}
  </section>;
}

export function FinanceBillingBlReceipt({organizationId, language, reference}: Scope & {reference: string}) {
  return <BlAvailability key={reference} organizationId={organizationId} language={language} reference={reference} canRecord />;
}

function BlAvailability({organizationId, language, reference, canRecord = false, allocation}: Scope & {
  reference: string; canRecord?: boolean; allocation?: AllocationChoice;
}) {
  const labels = copy[language];
  const {query, key, userId} = useBlAvailability(organizationId, reference);
  if (!userId) return null;
  if (query.isPending) return <p role="status" className="text-sm">{labels.loading}</p>;
  if (query.isError) {
    const code = errorCode(query.error);
    if (canRecord && code === '42501') {
      return <FinanceBillingBlEvidenceReview key={JSON.stringify([organizationId,userId,reference])} organizationId={organizationId}
        reference={reference} language={language} userId={userId} showEmpty/>;
    }
    return <p role="status" className="text-sm">{code === '42501' ? labels.denied : code === 'P0002' ? labels.oldReference : labels.unavailable}
      {code !== '42501' && code !== 'P0002' && <P6Button type="button" onClick={() => void query.refetch()}>{labels.retry}</P6Button>}
    </p>;
  }
  const state = query.data;
  if (!state) return canRecord ? null : <p role="status" className="text-sm">{labels.unsupported}</p>;
  return <section aria-label={labels.title} className="space-y-2">
    {state.state === 'awaiting_acceptance' && <>
      <p role="status" className="text-sm">{labels.pending}</p>
      {canRecord && <><BlAttestation organizationId={organizationId} reference={reference} language={language} availabilityKey={key} userId={userId} /><FinanceBillingBlEvidenceIntake key={JSON.stringify([organizationId, userId, reference])} organizationId={organizationId} reference={reference} language={language} userId={userId} />
        <FinanceBillingBlEvidenceReview key={JSON.stringify([organizationId,userId,reference])} organizationId={organizationId} reference={reference} language={language} userId={userId} />
      </>}
    </>}
    {state.state === 'evidence_changed' && <p role="status" className="text-sm">{labels.blocked}</p>}
    {state.state === 'accepted' && <>
      <p role="status" className="text-sm">{labels.receivedOn} {formatP6Date(state.acceptedOn, {locale: language === 'FR' ? 'fr' : 'en'})}</p>
      <P6DataTable label={labels.billable} rows={state.lines.map(line => ({...line, id: String(line.lineNumber)}))}
        initialDensity="compact" canCopy={false} canExport={false} heightMode="content"
        actions={allocation ? row => {
          const reason = state.currency !== allocation.currency ? labels.currencyMismatch
            : row.unit !== allocation.unit ? labels.unitMismatch
            : !/[1-9]/.test(row.remainingQuantity) ? labels.consumed : undefined;
          return <P6Button type="button" disabled={Boolean(reason) || query.isFetching} disabledReason={reason}
            onClick={() => allocation.onSelect({blReference: reference, blLineNumber: row.lineNumber})}>
            {labels.selectLine}
          </P6Button>;
        } : undefined}
        columns={[
          {key: 'line', label: labels.line, value: row => row.lineNumber},
          {key: 'unit', label: labels.unit, value: row => labels.units[billingDocumentUnits.indexOf(row.unit)]},
          {key: 'quantity', label: labels.qty, value: row => row.remainingQuantity, render: row => language === 'FR' ? row.remainingQuantity.replace('.', ',') : row.remainingQuantity},
          {key: 'amount', label: labels.amount, value: row => row.remainingCents, render: row => formatBillingDraftCents(row.remainingCents, state.currency, language)},
        ]}/>
    </>}
  </section>;
}

function BlAttestation({organizationId, language, reference, availabilityKey, userId}: Scope & {
  reference: string; availabilityKey: readonly unknown[]; userId: string;
}) {
  const labels = copy[language];
  const queryClient = useQueryClient();
  const [version, setVersion] = useState('');
  const [signer, setSigner] = useState('');
  const [acceptedOn, setAcceptedOn] = useState('');
  const [checked, setChecked] = useState(false);
  const proofs = useQuery({queryKey: ['finance-bl-proofs', userId, organizationId, reference], retry: false, gcTime: 0,
    queryFn: async ({signal}) => {
      const result = await createClient().rpc('p6one_billing_document_bl_acceptance_proofs' as never, {
        p_tenant: organizationId, p_reference: reference,
      } as never).abortSignal(signal);
      if (missingFunction(result.error)) return null;
      if (result.error) throw result.error;
      return readBillingBlProofs(result.data, reference);
    },
  });
  const selected = proofs.data?.find(proof => proof.versionId === version);
  const attest = useMutation({
    mutationFn: async () => {
      if (!selected || !acceptedOn || !signer.trim() || !checked) throw Error('BILLING_BL_ATTESTATION_INCOMPLETE');
      const result = await createClient().rpc('p6one_billing_document_attest_bl_acceptance' as never, {
        p_tenant: organizationId, p_reference: reference, p_document: selected.documentId, p_version: selected.versionId,
        p_accepted_on: acceptedOn, p_customer_signer: signer.trim(),
      } as never);
      if (result.error) throw result.error;
      return readBillingBlAttestation(result.data, reference, acceptedOn);
    },
    onSettled: async () => {await queryClient.invalidateQueries({queryKey: availabilityKey, exact: true});},
  });
  if (proofs.isPending) return null;
  if (proofs.isError) return <p role="status" className="text-sm">{errorCode(proofs.error) === '42501' ? labels.proofRestricted : labels.proofUnavailable}</p>;
  if (!proofs.data) return <p role="status" className="text-sm">{labels.proofUnavailable}</p>;
  const gedHref = documentCataloguePath(organizationId, selected?.documentId);
  if (proofs.data.length === 0) return <div className="flex flex-wrap items-center gap-2 text-sm">
    <p role="status">{labels.noProof}</p>
    <Link href={gedHref} className={goldenSecondaryButtonClassName} prefetch={false}>{labels.openGed}</Link>
  </div>;
  const maxDay = new Date().toISOString().slice(0, 10);
  return <fieldset aria-label={labels.receipt} disabled={attest.isPending} className="space-y-3">
    <div className="grid gap-2 text-sm sm:grid-cols-3">
      <label>{labels.proof}
        <select className={goldenInputClassName} value={version} onChange={event => {setVersion(event.target.value); setChecked(false);}}>
          <option value="">{labels.select}</option>
          {proofs.data.map(proof => <option key={proof.versionId} value={proof.versionId}>
            {proof.code} · {proof.title} · {labels.version} {proof.versionNumber}
          </option>)}
        </select>
      </label>
      <label>{labels.signer}
        <input className={goldenInputClassName} value={signer} maxLength={160} onChange={event => setSigner(event.target.value)} />
      </label>
      <label>{labels.date}
        <input className={goldenInputClassName} type="date" max={maxDay} value={acceptedOn} onChange={event => setAcceptedOn(event.target.value)} />
      </label>
    </div>
    {selected && <Link href={gedHref} className={goldenSecondaryButtonClassName} prefetch={false}>{labels.view}</Link>}
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} disabled={!selected} onChange={event => setChecked(event.target.checked)} />
      {labels.reviewed}
    </label>
    <P6Button type="button" disabled={!selected || !signer.trim() || !acceptedOn || acceptedOn > maxDay || !checked || attest.isPending}
      onClick={() => attest.mutate()}>{attest.isPending ? labels.recording : labels.attest}</P6Button>
    {attest.isError && <p role="alert" className="text-sm">{errorCode(attest.error) === 'PT409' ? labels.changed : labels.refused}</p>}
  </fieldset>;
}
