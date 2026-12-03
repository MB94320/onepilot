'use client';

import {useRef, useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import Link from 'next/link';
import {P6Button} from '@/components/p6/P6Primitives';
import {documentCataloguePath} from '@/lib/business/documentReferences';
import {assertBillingBlEvidencePdf, readBillingBlEvidenceReservation} from '@/lib/finance/billingBlEvidenceIntake';
import {createClient} from '@/lib/supabase/client';

const labels = {
  FR: {
    title: 'Déposer une preuve PDF', file: 'PDF de réception (10 Mo maximum)', submit: 'Déposer dans la GED',
    sending: 'Dépôt en cours…', pending: 'Pièce déposée. Approbation GED en attente.', open: 'Ouvrir la fiche GED',
    invalid: 'Sélectionnez un fichier PDF valide de 10 Mo maximum.',
    denied: 'Vous ne disposez pas des droits nécessaires pour ce dépôt.',
    failed: 'Dépôt non confirmé. Réessayez avec le même fichier.',
    expired: 'La réservation a expiré. Sélectionnez de nouveau le PDF.',
  },
  EN: {
    title: 'Upload PDF evidence', file: 'Receipt PDF (up to 10 MB)', submit: 'Upload to Documents',
    sending: 'Uploading…', pending: 'File uploaded. Document approval is pending.', open: 'Open document record',
    invalid: 'Select a valid PDF of up to 10 MB.',
    denied: 'You do not have permission to upload this evidence.',
    failed: 'Upload not confirmed. Retry with the same file.',
    expired: 'The reservation expired. Select the PDF again.',
  },
};

export function FinanceBillingBlEvidenceIntake({organizationId, reference, userId, language}: {
  organizationId: string; reference: string; userId: string; language: 'FR' | 'EN';
}) {
  const copy = labels[language];
  const queryClient = useQueryClient();
  const clientRequest = useRef<string | null>(null);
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
    const p_request = clientRequest.current ??= crypto.randomUUID();
    const reserve = async () => {
      const result = await client.rpc('p6one_billing_document_prepare_bl_evidence_intake' as never, {...scope, p_request} as never);
      if (result.error) throw result.error;
      return readBillingBlEvidenceReservation(result.data, organizationId);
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
