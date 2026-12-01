'use client';

import {useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {P6Button} from '@/components/p6/P6Primitives';
import {useP6ExportPolicy} from '@/components/p6/P6ExportPolicy';
import {useP6ExportScope} from '@/components/p6/useP6ExportScope';
import {authorizeP6Export} from '@/lib/p6-ui/exportAuthorization';
import {billingIssuedBlPdfConfig} from '@/lib/finance/billingIssuedBlPdf';
import {createClient} from '@/lib/supabase/client';
import type {BillingDraftReceipt} from '@/lib/finance/billingDraftRead';

const copy = {
  FR: {
    title: 'Émission du bon de livraison',
    issue: 'Préparer l’émission',
    confirm: 'Confirmer l’émission',
    cancel: 'Annuler',
    warning: 'Le numéro définitif sera attribué et le document ne pourra plus être modifié.',
    issued: 'Bon de livraison émis',
    restricted: 'Émission réservée aux acteurs Finance habilités.',
    failed: 'Émission non confirmée. Vérifiez le statut du brouillon avant de réessayer.',
    unavailable: 'Le statut de l’émission est indisponible.',
    download: 'Exporter le PDF émis', exporting: 'Préparation du PDF…',
    pdfFailed: 'Export du PDF émis refusé ou indisponible.',
  },
  EN: {
    title: 'Delivery note issuance',
    issue: 'Prepare issuance',
    confirm: 'Confirm issuance',
    cancel: 'Cancel',
    warning: 'The official number will be assigned and the document can no longer be edited.',
    issued: 'Delivery note issued',
    restricted: 'Issuance requires Finance approval permission.',
    failed: 'Issuance was not confirmed. Check the draft status before retrying.',
    unavailable: 'Issuance status is unavailable.',
    download: 'Export issued PDF', exporting: 'Preparing PDF…',
    pdfFailed: 'Issued PDF export was denied or unavailable.',
  },
};

function readIssueState(value: unknown): {canIssue: boolean; reference: string | null} | null {
  if (!value || typeof value !== 'object' || !('canIssue' in value) || typeof value.canIssue !== 'boolean') return null;
  if (!('reference' in value)) return {canIssue: value.canIssue, reference: null};
  return typeof value.reference === 'string' && /^BL-\d{4}-\d{3}$/.test(value.reference)
    ? {canIssue: false, reference: value.reference} : null;
}

const billingIssueKey = (organizationId: string, receipt: BillingDraftReceipt | null) =>
  ['finance-billing-bl-issue', organizationId, receipt?.id, receipt?.version];

export function useFinanceBillingIssueState(organizationId: string, receipt: BillingDraftReceipt | null) {
  return useQuery({
    queryKey: billingIssueKey(organizationId, receipt),
    enabled: Boolean(receipt),
    retry: false,
    queryFn: async ({signal}) => {
      if (!receipt) return null;
      const result = await createClient().rpc('p6one_billing_document_bl_issue_state' as never, {
        p_tenant: organizationId, p_id: receipt.id,
      } as never).abortSignal(signal);
      if (result.error?.code === 'PGRST202' || result.error?.code === '42883') return null;
      if (result.error) throw result.error;
      const state = readIssueState(result.data);
      if (!state) throw Error('BILLING_ISSUE_STATE_UNAVAILABLE');
      return state;
    },
  });
}

export default function FinanceBillingIssueAction({organizationId, receipt, language, disabled, status}: {
  organizationId: string; receipt: BillingDraftReceipt; language: 'FR' | 'EN'; disabled: boolean;
  status: ReturnType<typeof useFinanceBillingIssueState>;
}) {
  const labels = copy[language];
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const scope = {p_tenant: organizationId, p_id: receipt.id};
  const key = billingIssueKey(organizationId, receipt);
  const issue = useMutation({
    mutationFn: async () => {
      const result = await createClient().rpc('p6one_billing_document_issue_bl' as never, {
        ...scope, p_expected_version: receipt.version,
      } as never);
      const data: unknown = result.data;
      if (result.error || !data || typeof data !== 'object'
        || !('reference' in data) || !('id' in data) || !('version' in data)
        || data.id !== receipt.id || data.version !== receipt.version
        || typeof data.reference !== 'string' || !/^BL-\d{4}-\d{3}$/.test(data.reference)) {
        throw Error('BILLING_ISSUE_UNCONFIRMED');
      }
      return data.reference;
    },
    onSettled: async () => { await queryClient.invalidateQueries({queryKey: key}); },
    onSuccess: () => setConfirming(false),
  });

  if (status.isError) return <p role="status" className="text-sm">{labels.unavailable}</p>;
  if (!status.data) return null;
  const reference = status.data.reference ?? issue.data;
  if (reference) return <div className="space-y-2">
    <p role="status" className="text-sm font-semibold">{labels.issued} · {reference}</p>
    <IssuedPdf organizationId={organizationId} receipt={receipt} reference={reference} language={language} />
  </div>;
  if (!status.data.canIssue) return <p role="status" className="text-sm">{labels.restricted}</p>;
  return <section aria-label={labels.title} className="space-y-2 text-sm">
    {confirming ? <>
      <p>{labels.warning}</p>
      <div className="flex flex-wrap gap-2">
        <P6Button type="button" disabled={disabled || issue.isPending} onClick={() => issue.mutate()}>{labels.confirm}</P6Button>
        <P6Button type="button" disabled={issue.isPending} onClick={() => setConfirming(false)}>{labels.cancel}</P6Button>
      </div>
    </> : <P6Button type="button" disabled={disabled || issue.isPending} onClick={() => setConfirming(true)}>{labels.issue}</P6Button>}
    {issue.isError && <p role="alert">{labels.failed}</p>}
  </section>;
}

function IssuedPdf({organizationId, receipt, reference, language}: {
  organizationId: string; receipt: BillingDraftReceipt; reference: string; language: 'FR' | 'EN';
}) {
  const labels = copy[language];
  const exportPolicy = useP6ExportPolicy();
  const exportScope = useP6ExportScope(JSON.stringify([organizationId,receipt.id,receipt.version,reference]));
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(false);
  async function download() {
    const signal = exportScope.begin();
    if (!signal) return;
    setBusy(true);
    setError(false);
    try {
      await authorizeP6Export(exportPolicy);
      if (signal.aborted) return;
      const snapshot = await createClient().rpc('p6one_billing_document_bl_snapshot' as never, {
        p_tenant:organizationId, p_id:receipt.id,
      } as never).abortSignal(signal);
      if (snapshot.error) throw snapshot.error;
      if (signal.aborted) return;
      const config = billingIssuedBlPdfConfig(snapshot.data, organizationId, receipt, reference, language);
      const {downloadOnepilotPdf} = await import('@/lib/projects/onepilotPdf');
      if (!signal.aborted) await downloadOnepilotPdf(config, reference+'.pdf', signal);
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      exportScope.finish(signal);
      if (!signal.aborted) setBusy(false);
    }
  }
  return <div className="space-y-1">
    <P6Button type="button" disabled={busy || Boolean(exportPolicy && !exportPolicy.allowed)} onClick={download}>
      {busy ? labels.exporting : labels.download}
    </P6Button>
    {error && <p role="alert" className="text-sm">{labels.pdfFailed}</p>}
  </div>;
}
