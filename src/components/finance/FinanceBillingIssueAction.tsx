'use client';

import {useRef, useState} from 'react';
import {useIsMutating, useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {P6Button} from '@/components/p6/P6Primitives';
import {useAuth} from '@/lib/AuthContext';
import {FinanceBillingBlAvailabilityLookup, FinanceBillingBlReceipt} from './FinanceBillingBlReceipt';
import {useP6ExportPolicy} from '@/components/p6/P6ExportPolicy';
import {useP6ExportScope} from '@/components/p6/useP6ExportScope';
import {authorizeP6Export, exportDeniedMessage} from '@/lib/p6-ui/exportAuthorization';
import {billingIssuedBdfPdfConfig, billingIssuedBlPdfConfig} from '@/lib/finance/billingIssuedBlPdf';
import {billingRegisterQueryKey} from '@/lib/finance/billingDocumentRegister';
import {billingBdfReference, billingBlReference, type BillingBdfAllocation} from '@/lib/finance/billingBlAcceptance';
import type {BillingDocumentLineDraft} from '@/lib/finance/billingDocumentDraft';
import {createClient} from '@/lib/supabase/client';
import type {BillingDraftKind, BillingDraftReceipt} from '@/lib/finance/billingDraftRead';

const copy = {
  FR: {
    title: 'Émission du bon de livraison',
    bdfTitle: 'Émission du bon de facturation sur BL acceptés',
    bdfIssued: 'Bon de facturation émis',
    advance:'Préparer un BdF d’acompte', advanceHelp:'Le BdF d’acompte se fonde sur la commande publiée et la période de prestation future.',
    requestLine: 'Ligne BdF', selectAllocation: 'Choisir une ligne de BL accepté',
    replaceAllocation: 'Changer la ligne BL', clearAllocation: 'Retirer l’allocation',
    bdfPrompt: 'Associez chaque ligne enregistrée à une ligne de BL acceptée. L’émission débite le solde de chaque ligne source.',
    bdfBalance: 'Le solde accepté est insuffisant. Actualisez le solde et ajustez les lignes du BdF.',
    bdfMismatch: 'Une ligne ne correspond pas au client, à la devise ou aux conditions de la ligne BL.',
    bdfEvidence: 'Une preuve d’acceptation BL est manquante ou a changé.',
    issue: 'Préparer l’émission',
    confirm: 'Confirmer l’émission',
    cancel: 'Annuler',
    warning: 'Le numéro définitif sera attribué et le document ne pourra plus être modifié.',
    issued: 'Bon de livraison émis',
    restricted: 'Émission réservée aux acteurs Finance habilités.',
    failed: 'Émission non confirmée. Vérifiez le statut du brouillon avant de réessayer.',
    unavailable: 'Le statut de l’émission est indisponible.',
    reread: 'Relire le statut d’émission',
    download: 'Télécharger le PDF officiel', exporting: 'Préparation du PDF…',
    pdfDenied: 'Le PDF officiel nécessite une autorisation de téléchargement du document.',
    pdfFailed: 'Le PDF officiel est indisponible. Réessayez.',
  },
  EN: {
    title: 'Delivery note issuance',
    bdfTitle: 'Issue the billing request against accepted delivery notes',
    bdfIssued: 'Billing request issued',
    advance:'Prepare a deposit request', advanceHelp:'The deposit request is based on the published order and the future service period.',
    requestLine: 'Request line', selectAllocation: 'Choose an accepted delivery line',
    replaceAllocation: 'Change the delivery line', clearAllocation: 'Remove allocation',
    bdfPrompt: 'Link each saved line to an accepted delivery line. Issuance consumes the balance of each source line.',
    bdfBalance: 'The accepted balance is insufficient. Refresh the balance and adjust the billing request.',
    bdfMismatch: 'A line differs from its source customer, currency or delivery terms.',
    bdfEvidence: 'A delivery acceptance document is missing or has changed.',
    issue: 'Prepare issuance',
    confirm: 'Confirm issuance',
    cancel: 'Cancel',
    warning: 'The official number will be assigned and the document can no longer be edited.',
    issued: 'Delivery note issued',
    restricted: 'Issuance requires Finance approval permission.',
    failed: 'Issuance was not confirmed. Check the draft status before retrying.',
    unavailable: 'Issuance status is unavailable.',
    reread: 'Check issuance status again',
    download: 'Download official PDF', exporting: 'Preparing PDF…',
    pdfDenied: 'Downloading the official PDF requires document download permission.',
    pdfFailed: 'The official PDF is unavailable. Try again.',
  },
};

function readIssueState(value: unknown, kind: BillingDraftKind): {canIssue: boolean; reference: string | null; canIssueAdvance?: boolean} | null {
  if (!value || typeof value !== 'object' || !('canIssue' in value) || typeof value.canIssue !== 'boolean') return null;
  if (!('reference' in value)) return {canIssue: value.canIssue, reference: null,
    canIssueAdvance: 'canIssueAdvance' in value && value.canIssueAdvance===true};
  return typeof value.reference === 'string' && validReference(value.reference, kind)
    ? {canIssue: false, reference: value.reference} : null;
}

function validReference(value: string, kind: BillingDraftKind) {
  return kind === 'bdf' ? billingBdfReference(value) === value : billingBlReference(value) === value;
}

const billingIssueKey = (organizationId: string, kind: BillingDraftKind, receipt: BillingDraftReceipt | null, userId?: string) =>
  ['finance-billing-issue', userId, organizationId, kind, receipt?.id, receipt?.version];

export function useFinanceBillingIssueState(organizationId: string, kind: BillingDraftKind, receipt: BillingDraftReceipt | null) {
  const {rawUser} = useAuth();
  const queryKey = billingIssueKey(organizationId, kind, receipt, rawUser?.id);
  const isIssuing = useIsMutating({mutationKey: queryKey, exact: true}) > 0;
  const state = useQuery({
    queryKey,
    enabled: Boolean(receipt && rawUser?.id),
    gcTime: 0,
    retry: false,
    queryFn: async ({signal}) => {
      if (!receipt) return null;
      const stateRpc = kind === 'bdf' ? 'p6one_billing_document_bdf_issue_state' : 'p6one_billing_document_bl_issue_state';
      const result = await createClient().rpc(stateRpc as never, {
        p_tenant: organizationId, p_id: receipt.id,
      } as never).abortSignal(signal);
      if (result.error?.code === 'PGRST202' || result.error?.code === '42883') return null;
      if (result.error) throw result.error;
      const state = readIssueState(result.data, kind);
      if (!state) throw Error('BILLING_ISSUE_STATE_UNAVAILABLE');
      return state;
    },
  });
  return {data:state.data,isError:state.isError,isFetching:state.isFetching,refetch:state.refetch,isIssuing};
}

export default function FinanceBillingIssueAction({organizationId, receipt, language, disabled, status, kind, lines, currency}: {
  organizationId: string; receipt: BillingDraftReceipt; language: 'FR' | 'EN'; disabled: boolean;
  kind: BillingDraftKind; lines: readonly BillingDocumentLineDraft[]; currency: string;
  status: ReturnType<typeof useFinanceBillingIssueState>;
}) {
  const labels = copy[language];
  const queryClient = useQueryClient();
  const {rawUser} = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [advance,setAdvance]=useState(false);
  const submitting = useRef(false);
  const [picks, setPicks] = useState<Record<number, BillingBdfAllocation | null>>({});
  const [choosingLine, setChoosingLine] = useState<number | null>(null);
  const isBdf = kind === 'bdf';
  const allocations = lines.map((_, index) => picks[index] ?? null);
  const advanceAvailable=isBdf&&status.data?.canIssueAdvance===true&&lines.length>0&&lines.every(line=>line.orderId&&line.orderLineId);
  const complete = !isBdf || (advance?advanceAvailable:allocations.length > 0 && allocations.every(Boolean));
  const scope = {p_tenant: organizationId, p_id: receipt.id};
  const key = billingIssueKey(organizationId, kind, receipt, rawUser?.id);
  const issue = useMutation({
    mutationKey: key,
    retry: false,
    onMutate: () => queryClient.cancelQueries({queryKey: key, exact: true}),
    mutationFn: async () => {
      if (!complete) throw Error('BDF_ALLOCATION_LINE_COVERAGE_REQUIRED');
      const issueRpc = isBdf ? 'p6one_billing_document_issue_bdf' : 'p6one_billing_document_issue_bl';
      const result = await createClient().rpc(issueRpc as never, {
        ...scope, p_expected_version: receipt.version, ...(isBdf ? {p_allocations: advance?[]:allocations} : {}),
      } as never);
      if (result.error) throw result.error;
      const data: unknown = result.data;
      if (!data || typeof data !== 'object'
        || !('reference' in data) || !('id' in data) || !('version' in data)
        || data.id !== receipt.id || data.version !== receipt.version
        || typeof data.reference !== 'string' || !validReference(data.reference, kind)) {
        throw Error('BILLING_ISSUE_UNCONFIRMED');
      }
      return data.reference;
    },
    onSuccess: async reference => {
      await queryClient.cancelQueries({queryKey: key, exact: true});
      // The command already returned the exact, immutable issuance receipt.
      // Share it with the editor before doing any follow-up reads.
      queryClient.setQueryData(key, {canIssue: false, reference});
      setConfirming(false);
    },
    onSettled: async (_reference, error) => {
      await Promise.all([
        error ? queryClient.invalidateQueries({queryKey: key, exact: true}) : undefined,
        queryClient.invalidateQueries({queryKey: billingRegisterQueryKey(rawUser?.id, organizationId, kind)}),
        isBdf ? queryClient.invalidateQueries({queryKey: ['finance-bl-availability', rawUser?.id, organizationId]}) : undefined,
      ]);
    },
  });
  const blocked = disabled || status.isFetching || status.isIssuing || issue.isPending || !rawUser?.id;
  async function confirmIssue() {
    if (blocked || !complete || submitting.current || status.data?.canIssue !== true) return;
    submitting.current = true;
    try {
      await issue.mutateAsync();
    } catch {
      // The mutation error and reconciled status are rendered together below.
    } finally {
      submitting.current = false;
    }
  }

  if (status.isError || status.data === null) return <div className="space-y-2 text-sm">
    <p role="status">{labels.unavailable}</p>
    <P6Button type="button" disabled={status.isFetching} onClick={() => void status.refetch()}>{labels.reread}</P6Button>
  </div>;
  if (!status.data) return null;
  const reference = status.data.reference ?? issue.data;
  if (reference) return <div className="space-y-2">
    <p role="status" className="text-sm font-semibold">{isBdf ? labels.bdfIssued : labels.issued} · {reference}</p>
    <FinanceIssuedBillingPdf organizationId={organizationId} receipt={receipt} reference={reference} language={language} kind={kind} />
    {!isBdf && <FinanceBillingBlReceipt organizationId={organizationId} reference={reference} language={language} />}
  </div>;
  if (!status.data.canIssue) return <p role="status" className="text-sm">{labels.restricted}</p>;
  const reason = issue.error?.message;
  let error = labels.failed as string;
  if (reason === 'BDF_EXCEEDS_BL_AVAILABILITY' || reason === 'BDF_FINAL_LINE_ROUNDING_DIFFERENCE') error = labels.bdfBalance;
  if (reason === 'BDF_LINE_CONTRACT_MISMATCH') error = labels.bdfMismatch;
  if (reason === 'BDF_ACCEPTED_BL_REQUIRED' || reason === 'BL_NOT_FOUND') error = labels.bdfEvidence;
  return <section aria-label={isBdf ? labels.bdfTitle : labels.title} className="space-y-2 text-sm">
    {confirming ? <>
      <p>{labels.warning}</p>
      {advance&&<p>{labels.advanceHelp}</p>}
      {isBdf && !advance && <fieldset className="space-y-2" disabled={blocked} aria-label={labels.bdfTitle}>
        <p>{labels.bdfPrompt}</p>
        <ol className="space-y-2">{lines.map((line, index) => {
          const pick = picks[index];
          return <li key={index} className="space-y-2 rounded-md border border-slate-200 p-2 dark:border-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p><strong>{labels.requestLine} {index + 1}</strong> · {line.description}
                {pick && <span className="block text-xs" role="status">{pick.blReference} · #{pick.blLineNumber}</span>}
              </p>
              <div className="flex flex-wrap gap-2">
                <P6Button type="button" aria-expanded={choosingLine === index}
                  onClick={() => setChoosingLine(current => current === index ? null : index)}>
                  {choosingLine === index ? labels.cancel : pick ? labels.replaceAllocation : labels.selectAllocation}
                </P6Button>
                {pick && <P6Button type="button" onClick={() => setPicks(current => ({...current, [index]: null}))}>
                  {labels.clearAllocation}
                </P6Button>}
              </div>
            </div>
            {choosingLine === index && <FinanceBillingBlAvailabilityLookup organizationId={organizationId} language={language}
              allocation={{currency, unit: line.unit, onSelect: allocation => {
                if (blocked) return;
                setPicks(current => ({...current, [index]: allocation}));
                setChoosingLine(null);
              }}} />}
          </li>;
        })}</ol>
      </fieldset>}
      <div className="flex flex-wrap gap-2">
        <P6Button type="button" disabled={blocked || !complete} onClick={() => void confirmIssue()}>{labels.confirm}</P6Button>
        <P6Button type="button" disabled={issue.isPending} onClick={() => setConfirming(false)}>{labels.cancel}</P6Button>
      </div>
    </> : <div className="flex flex-wrap gap-2">
      <P6Button type="button" disabled={blocked} onClick={()=>{setAdvance(false);setConfirming(true);}}>
        {isBdf ? labels.bdfTitle : labels.issue}
      </P6Button>
      {advanceAvailable&&<P6Button type="button" variant="secondary" disabled={blocked} onClick={()=>{setAdvance(true);setConfirming(true);}}>
        {labels.advance}
      </P6Button>}
    </div>}
    {issue.isError && <p role="alert">{error}</p>}
  </section>;
}

export function FinanceIssuedBillingPdf({organizationId, receipt, reference, language, kind}: {
  organizationId: string; receipt: BillingDraftReceipt; reference: string; language: 'FR' | 'EN'; kind: BillingDraftKind;
}) {
  const labels = copy[language];
  const exportPolicy = useP6ExportPolicy();
  const {rawUser} = useAuth();
  const exactBlExport = useQuery({
    queryKey: ['finance-issued-bl-export', rawUser?.id, organizationId, receipt.id, receipt.version, reference],
    enabled: kind === 'bl' && Boolean(rawUser?.id),
    retry: false,
    gcTime: 0,
    queryFn: async ({signal}) => {
      const result = await createClient().rpc('p6one_finance_bl_export_authorized' as never, {
        p_tenant: organizationId, p_id: receipt.id,
      } as never).abortSignal(signal);
      if (result.error?.code === 'PGRST202') return 'legacy' as const;
      if (result.error) throw result.error;
      return result.data === true ? 'allowed' as const : 'denied' as const;
    },
  });
  const legacy = kind === 'bdf' || exactBlExport.data === 'legacy';
  const canDownload = legacy ? exportPolicy?.allowed !== false : exactBlExport.data === 'allowed';
  const exportScope = useP6ExportScope(JSON.stringify([organizationId,receipt.id,receipt.version,reference]));
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<'denied' | 'unavailable' | null>(null);
  const denied = legacy ? exportPolicy?.allowed === false : exactBlExport.data === 'denied';
  async function download() {
    if (!canDownload) return;
    const signal = exportScope.begin();
    if (!signal) return;
    setBusy(true);
    setError(null);
    try {
      if (legacy) await authorizeP6Export(exportPolicy);
      if (signal.aborted) return;
      const snapshotRpc = kind === 'bdf' ? 'p6one_billing_document_bdf_snapshot' : 'p6one_billing_document_bl_snapshot';
      const snapshot = await createClient().rpc(snapshotRpc as never, {
        p_tenant:organizationId, p_id:receipt.id,
      } as never).abortSignal(signal);
      if (snapshot.error) throw snapshot.error;
      if (signal.aborted) return;
      const makePdf = kind === 'bdf' ? billingIssuedBdfPdfConfig : billingIssuedBlPdfConfig;
      const config = makePdf(snapshot.data, organizationId, receipt, reference, language);
      const {downloadOnepilotPdf} = await import('@/lib/projects/onepilotPdf');
      if (!signal.aborted) await downloadOnepilotPdf(config, reference, signal);
    } catch (failure) {
      const deniedByServer = failure && typeof failure === 'object' && 'code' in failure && failure.code === '42501';
      const deniedByPolicy = failure instanceof Error && failure.message === exportDeniedMessage;
      if (!signal.aborted) setError(deniedByServer || deniedByPolicy ? 'denied' : 'unavailable');
    } finally {
      exportScope.finish(signal);
      if (!signal.aborted) setBusy(false);
    }
  }
  return <div className="space-y-1">
    <P6Button type="button" disabled={busy || !canDownload} onClick={download}>
      {busy ? labels.exporting : labels.download}
    </P6Button>
    {(denied || error === 'denied') && <p role="status" className="text-sm">{labels.pdfDenied}</p>}
    {(error === 'unavailable' || exactBlExport.isError) && <p role="alert" className="text-sm">{labels.pdfFailed}</p>}
  </div>;
}
