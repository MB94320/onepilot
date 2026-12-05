'use client';

import {useEffect, useRef, useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import Link from 'next/link';
import {P6Button} from '@/components/p6/P6Primitives';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {formatP6DateTime} from '@/lib/p6-ui/formatters';
import {documentCataloguePath} from '@/lib/business/documentReferences';
import {
  assertBillingBlEvidencePdf, billingBlEvidenceFingerprint, billingBlEvidenceRequestStorage, findBillingBlEvidenceRequest,
  billingBlEvidenceRequestKey, forgetBillingBlEvidenceRequest, readBillingBlEvidenceReservation, readBillingBlEvidenceReviews, rememberBillingBlEvidenceRequest,
  type BillingBlEvidenceClientRequest,
} from '@/lib/finance/billingBlEvidenceIntake';
import {createClient} from '@/lib/supabase/client';

const labels = {
  FR: {
    title: 'Déposer une preuve PDF', file: 'PDF de réception (10 Mo maximum)', submit: 'Déposer dans la GED',
    sending: 'Dépôt en cours…', pending: 'Pièce déposée. Approbation GED en attente.', open: 'Ouvrir la fiche GED',
    invalid: 'Sélectionnez un fichier PDF valide de 10 Mo maximum.',
    denied: 'Vous ne disposez pas des droits nécessaires pour ce dépôt.',
    failed: 'Dépôt non confirmé. Réessayez avec le même fichier.',
    expired: 'La réservation a expiré. Sélectionnez de nouveau le PDF.',
    numbering: 'La numérotation GED est indisponible pour ce dépôt.',
    numberingLimit: 'Toutes les références GED de cet exercice ont été attribuées.',
  },
  EN: {
    title: 'Upload PDF evidence', file: 'Receipt PDF (up to 10 MB)', submit: 'Upload to Documents',
    sending: 'Uploading…', pending: 'File uploaded. Document approval is pending.', open: 'Open document record',
    invalid: 'Select a valid PDF of up to 10 MB.',
    denied: 'You do not have permission to upload this evidence.',
    failed: 'Upload not confirmed. Retry with the same file.',
    expired: 'The reservation expired. Select the PDF again.',
    numbering: 'Document numbering is unavailable for this upload.',
    numberingLimit: 'All document references for this year have been assigned.',
  },
};

type IntakeProps = {organizationId: string; reference: string; userId: string; language: 'FR' | 'EN'};

export function FinanceBillingBlEvidenceIntake(props: IntakeProps) {
  return <ScopedEvidenceIntake key={billingBlEvidenceRequestKey(props)} {...props}/>;
}

function ScopedEvidenceIntake({organizationId, reference, userId, language}: IntakeProps) {
  const copy = labels[language];
  const queryClient = useQueryClient();
  const clientRequest = useRef<BillingBlEvidenceClientRequest | null>(null);
  const requestScope = {userId, organizationId, reference};
  const submitting = useRef(false);
  const [file, setFile] = useState<File | null>(null);
  const [selectKey, setSelectKey] = useState(0);
  const key = ['finance-bl-evidence-diagnostic', userId, organizationId, reference] as const;
  const scope = {p_tenant: organizationId, p_reference: reference};
  const diagnostic = useQuery({queryKey: key, retry: false, gcTime: 0, queryFn: async ({signal}) => {
    const result = await createClient().rpc('p6one_billing_document_bl_evidence_diagnostic' as never, scope as never).abortSignal(signal);
    if (result.error) return null;
    const value = result.data as {reference?: string; status?: string} | null;
    return value?.reference === reference ? value.status : null;
  }});
  const upload = useMutation({retry: false, mutationFn: async (selected: File) => {
    await assertBillingBlEvidencePdf(selected);
    const client = createClient();
    const storage = billingBlEvidenceRequestStorage();
    const fingerprint = await billingBlEvidenceFingerprint(selected);
    let request = findBillingBlEvidenceRequest(storage, requestScope, fingerprint, clientRequest.current);
    const p_request = request.id;
    clientRequest.current = request;
    // Keep the application request ID even if the first RPC response is lost.
    rememberBillingBlEvidenceRequest(storage, requestScope, request);
    const reserve = async () => {
      const result = await client.rpc('p6one_billing_document_prepare_bl_evidence_intake' as never, {...scope, p_request} as never);
      if (result.error) throw result.error;
      const reservation = readBillingBlEvidenceReservation(result.data, organizationId);
      if (reservation.expiresAt !== null) {
        request = {...request, expiresAt: reservation.expiresAt};
        clientRequest.current = request;
        rememberBillingBlEvidenceRequest(storage, requestScope, request);
      }
      return reservation;
    };
    const reservation = await reserve();
    if (reservation.status === 'uploaded_unverified') return reservation.documentId;

    const result = await client.storage.from(reservation.bucket).upload(reservation.path, selected, {
      upsert: false, contentType: 'application/pdf',
    });
    const checked = await reserve();
    if (checked.status !== 'uploaded_unverified') throw result.error ?? Error('BILLING_BL_EVIDENCE_UPLOAD_UNCONFIRMED');
    return checked.documentId;
  }, onSuccess: async () => {
    setFile(null);
    await queryClient.invalidateQueries({queryKey: key, exact: true});
  }});

  if (!upload.data && diagnostic.data !== 'document_unavailable' && diagnostic.data !== 'review_required') return null;
  const error = upload.error;
  const code = error && 'code' in error ? error.code : null;
  const message = error?.message === 'BILLING_BL_EVIDENCE_PDF_INVALID' ? copy.invalid
    : error?.message === 'NUMBERING_BACKEND_NOT_READY' ? copy.numbering
    : error?.message === 'NUMBERING_LIMIT_REACHED' ? copy.numberingLimit
    : code === '42501' ? copy.denied : code === 'PT409' ? copy.expired : copy.failed;

  return <section className="space-y-2 text-sm" aria-label={copy.title}>
    {upload.data ? <div className="flex flex-wrap items-center gap-2">
      <p role="status">{copy.pending}</p>
      <Link href={documentCataloguePath(organizationId, upload.data)} prefetch={false}>{copy.open}</Link>
    </div> : <>
      <label className="block">
        {copy.file}
        <input key={selectKey} type="file" accept=".pdf,application/pdf" className="block max-w-full" disabled={upload.isPending}
          onChange={event => {
            clientRequest.current = null;
            upload.reset();
            setFile(event.target.files?.[0] ?? null);
          }}/>
      </label>
      <P6Button type="button" disabled={!file || upload.isPending} onClick={async () => {
        if (!file || submitting.current) return;
        submitting.current = true;
        try {
          await upload.mutateAsync(file);
        } catch (failure) {
          if (failure && typeof failure === 'object' && 'code' in failure && failure.code === 'PT409') {
            if (clientRequest.current) {
              forgetBillingBlEvidenceRequest(billingBlEvidenceRequestStorage(), requestScope, clientRequest.current.id);
            }
            clientRequest.current = null;
            setFile(null);
            setSelectKey(key => key + 1);
          }
        } finally {
          submitting.current = false;
        }
      }}>{upload.isPending ? copy.sending : copy.submit}</P6Button>
      {error && <p role="alert">{message}</p>}
    </>}
  </section>;
}

type BillingBlEvidenceReview = ReturnType<typeof readBillingBlEvidenceReviews>[number];

export function FinanceBillingBlEvidenceReview({organizationId, reference, userId, language, showEmpty = false}: {
  organizationId: string; reference: string; userId: string; language: 'FR' | 'EN'; showEmpty?: boolean;
}) {
  const english = language === 'EN';
  const client = useQueryClient();
  const key = ['finance-bl-evidence-reviews', userId, organizationId, reference] as const;
  const scope = {p_tenant: organizationId, p_reference: reference};
  const [opened, setOpened] = useState(false);
  const [checked, setChecked] = useState(false);
  const reviews = useQuery({queryKey: key, retry: false, gcTime: 0, queryFn: async ({signal}) => {
    const result = await createClient().rpc('p6one_billing_document_bl_evidence_reviews' as never, scope as never).abortSignal(signal);
    if (result.error?.code === '42501' || result.error?.code === 'PGRST202' || result.error?.code === '42883') return [];
    if (result.error) throw result.error;
    return readBillingBlEvidenceReviews(result.data, organizationId, reference);
  }});
  const preview = useMutation({mutationFn: async (review: BillingBlEvidenceReview) => {
    const {data, error} = await createClient().storage.from(review.bucket).download(review.path);
    if (error || !data) throw error ?? Error('BILLING_BL_EVIDENCE_REVIEW_FILE_UNAVAILABLE');
    await assertBillingBlEvidencePdf(data);
    return {review, url: URL.createObjectURL(data)};
  }});
  useEffect(() => {
    const url = preview.data?.url;
    return () => {if (url) URL.revokeObjectURL(url);};
  }, [preview.data?.url]);
  const approve = useMutation({mutationFn: async (review: BillingBlEvidenceReview) => {
    const result = await createClient().rpc('p6one_billing_document_approve_bl_evidence' as never, {
      ...scope, p_document: review.documentId, p_version: review.versionId, p_object: review.objectId, p_uploaded_at: review.uploadedAt,
    } as never);
    if (result.error) throw result.error;
    const receipt = result.data as {reference?: unknown; status?: unknown; documentId?: unknown; versionId?: unknown; objectId?: unknown} | null;
    if (receipt?.reference !== reference || receipt.status !== 'approved' || receipt.documentId !== review.documentId
      || receipt.versionId !== review.versionId || receipt.objectId !== review.objectId) {
      throw Error('BILLING_BL_EVIDENCE_REVIEW_UNCONFIRMED');
    }
  }, onSuccess: async () => {
    preview.reset();
    setOpened(false);
    setChecked(false);
    await Promise.all([
      client.invalidateQueries({queryKey: key, exact: true}),
      client.invalidateQueries({queryKey: ['finance-bl-proofs', userId, organizationId, reference], exact: true}),
      client.invalidateQueries({queryKey: ['finance-bl-evidence-diagnostic', userId, organizationId, reference], exact: true}),
    ]);
  }});
  if (!showEmpty && !reviews.data?.length && !reviews.isError && !approve.isSuccess) return null;
  const title = english ? 'Review receipt evidence' : 'Examiner la preuve de réception';
  return <section aria-label={title} className="space-y-2 text-sm">
    <p className="font-semibold">{title}</p>
    {reviews.isError && <p role="status">{english ? 'Evidence review is unavailable.' : 'La revue de la preuve est indisponible.'}</p>}
    {showEmpty && reviews.isPending && <p role="status">{english ? 'Checking review access…' : 'Vérification de l’accès à la revue…'}</p>}
    {showEmpty && reviews.data?.length === 0 && !approve.isSuccess && <p role="status">
      {english ? 'No pending evidence is available for this reference.' : 'Aucune preuve en attente accessible pour cette référence.'}
    </p>}
    {!!reviews.data?.length && <ul className="space-y-1">
      {reviews.data.map(review => <li key={review.objectId} className="flex flex-wrap items-center gap-2">
        <time dateTime={review.uploadedAt}>{formatP6DateTime(review.uploadedAt, {locale: english ? 'en' : 'fr'})}</time>
        <P6Button variant="secondary" type="button" disabled={preview.isPending || approve.isPending} onClick={() => {
          approve.reset();
          preview.reset();
          setOpened(false);
          setChecked(false);
          preview.mutate(review);
        }}>{english ? 'Load private PDF' : 'Charger le PDF privé'}</P6Button>
      </li>)}
    </ul>}
    {preview.data && <div className="flex flex-wrap items-center gap-2">
      <a href={preview.data.url} target="_blank" rel="noopener noreferrer" className={goldenSecondaryButtonClassName} onClick={() => setOpened(true)}>
        {english ? 'Open the PDF for review' : 'Ouvrir le PDF pour vérification'}
      </a>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={checked} disabled={!opened || approve.isPending} onChange={event => setChecked(event.target.checked)} />
        {english ? 'I verified this PDF.' : 'J’ai vérifié ce PDF.'}
      </label>
      <P6Button type="button" disabled={!checked || approve.isPending} onClick={() => {
        if (checked && preview.data && !approve.isPending) approve.mutate(preview.data.review);
      }}>{english ? 'Approve the evidence' : 'Approuver la preuve'}</P6Button>
    </div>}
    {(preview.isError || approve.isError) && <p role="alert">
      {english ? 'Review could not be confirmed. Reload the evidence before retrying.' : 'La revue n’a pas été confirmée. Rechargez la preuve avant de réessayer.'}
    </p>}
    {approve.isSuccess && <p role="status">{english ? 'Evidence approved.' : 'Preuve approuvée.'}</p>}
  </section>;
}
