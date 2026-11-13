"use client";

import { use, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock3, FileArchive, FileLock2, PencilLine, Search, ShieldCheck, Trash2 } from "lucide-react";

import { PersonCell, SecondaryLabelCell, StatusCell } from "@/components/golden/GoldenCells";
import {
  GoldenBlock,
  GoldenDrawer,
  GoldenFilterBlock,
  GoldenFormSection,
  GoldenHeader,
  GoldenKpi,
  goldenInputClassName,
  goldenPrimaryButtonClassName,
  goldenSecondaryButtonClassName,
} from "@/components/golden/GoldenPage";
import { GoldenTable, type GoldenColumn } from "@/components/golden/GoldenTable";
import AccountSectionTabs from "@/components/profile/AccountSectionTabs";
import PageHelp from "@/components/ui/PageHelp";
import { useAuth } from "@/lib/AuthContext";
import { createClient } from "@/lib/supabase/client";

const labels: Record<string, string> = { export: "Exporter mes données", rectification: "Demander une rectification", erasure: "Demander une suppression", anonymization: "Demander une anonymisation" };
const icons = { export: FileArchive, rectification: PencilLine, erasure: Trash2, anonymization: FileLock2 } as const;
type PrivacyRequest = { id: string; request_type: string; status: string; reason: string; created_at: string; updated_at: string; handled_at: string | null };
type RetentionPolicy = { data_category: string; legal_basis: string; retention_months: number; action_after_expiry: string; status: string; scope_label: string };
const formatDate = (value: string | null) => value ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "—";

export default function AccountPrivacyPage({ params }: Readonly<{ params: Promise<{ orgId: string }> }>) {
  const { orgId } = use(params);
  const { rawUser } = useAuth();
  const queryClient = useQueryClient();
  const [requestType, setRequestType] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const query = useQuery({
    queryKey: ["account-privacy", orgId, rawUser?.id], enabled: Boolean(rawUser?.id),
    queryFn: async () => {
      const client = createClient();
      const organizationRequest = client.from("organizations").select("id,name,slug");
      const organization = /^[0-9a-f-]{36}$/i.test(orgId) ? await organizationRequest.eq("id", orgId).single() : await organizationRequest.eq("slug", orgId).single();
      if (organization.error) throw organization.error;
      const [requests, policies] = await Promise.all([
        client.from("account_privacy_requests").select("id,request_type,status,reason,created_at,updated_at,handled_at").eq("organization_id", organization.data.id).eq("user_id", rawUser!.id).order("created_at", { ascending: false }),
        client.rpc("list_my_applicable_retention_policies"),
      ]);
      if (requests.error) throw requests.error;
      return { organization: organization.data, requests: (requests.data || []) as PrivacyRequest[], policies: policies.error ? [] : (policies.data || []) as RetentionPolicy[], policiesError: policies.error?.message || null };
    },
  });
  const requests = useMemo(() => query.data?.requests || [], [query.data?.requests]);
  const visible = requests.filter((request) => (!search || `${labels[request.request_type] || request.request_type} ${request.reason}`.toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr"))) && (!status || request.status === status));
  const submit = async () => {
    if (!requestType || !query.data?.organization.id) return;
    setPending(true); setFeedback(null);
    const result = await createClient().rpc("submit_account_privacy_request", { p_organization_id: query.data.organization.id, p_request_type: requestType, p_reason: reason.trim() });
    setPending(false);
    if (result.error) { setFeedback({ tone: "error", message: result.error.message }); return; }
    await queryClient.invalidateQueries({ queryKey: ["account-privacy", orgId, rawUser?.id] });
    setRequestType(null); setReason(""); setFeedback({ tone: "success", message: "Demande enregistrée et auditée. Aucune suppression automatique n’a été exécutée." });
  };
  const columns: GoldenColumn<PrivacyRequest>[] = [
    { key: "request", label: "Demande", value: (row) => labels[row.request_type] || row.request_type, render: (row) => <PersonCell value={labels[row.request_type] || row.request_type} /> },
    { key: "status", label: "Statut", value: (row) => row.status, render: (row) => <StatusCell value={row.status} /> },
    { key: "created", label: "Créée le", value: (row) => formatDate(row.created_at) },
    { key: "updated", label: "Dernière mise à jour", value: (row) => formatDate(row.updated_at), render: (row) => <SecondaryLabelCell value={formatDate(row.updated_at)} /> },
    { key: "handled", label: "Traitée le", value: (row) => formatDate(row.handled_at) },
  ];
  const policies = query.data?.policies || [];
  const help = { objective: "Exercer les droits de confidentialité sans suppression automatique destructive.", audience: ["Utilisateur du compte", "Founder et responsables autorisés pour le traitement"], whenToUse: ["Exporter ses données", "Demander une rectification, suppression ou anonymisation", "Comprendre la conservation applicable"], requiredInputs: ["Motif explicite"], whyItMatters: "Chaque demande est tracée et doit être traitée selon une politique de conservation.", howToRead: ["Soumise signifie enregistrée, pas exécutée automatiquement", "En revue signifie qu’un responsable vérifie les obligations légales", "Approuvée ne déclenche aucune purge automatique", "Terminée indique une décision et un résultat tracés"], recommendedActions: ["Suivre le statut dans l’historique", "Consulter la base légale et la durée de conservation"], commonMistakes: ["Confondre demande et suppression immédiate", "Supposer qu’une anonymisation contourne les obligations de conservation"], practicalExample: "Une demande d’export est enregistrée et auditée avant traitement.", glossary: { SUBMITTED: "Demande déposée.", UNDER_REVIEW: "Analyse humaine en cours.", APPROVED: "Action autorisée mais pas automatiquement exécutée.", REJECTED: "Demande refusée avec justification.", COMPLETED: "Traitement terminé et tracé.", CANCELLED: "Demande retirée ou annulée." } } as const;

  return <div className="space-y-4">
    <GoldenHeader title="Confidentialité" subtitle="Demandes RGPD, traçabilité et conservation sans suppression automatique." helpAction={<> {<PageHelp title="Confidentialité" content={help} />} </>}  />
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><GoldenKpi icon={FileArchive} label="Demandes" value={requests.length} description="Historique du compte." tone="indigo" /><GoldenKpi icon={Clock3} label="En cours" value={requests.filter((request) => ["submitted", "in_review", "approved"].includes(request.status)).length} description="À traiter ou en traitement." tone="amber" /><GoldenKpi icon={CheckCircle2} label="Terminées" value={requests.filter((request) => request.status === "completed").length} description="Clôturées avec traçabilité." tone="emerald" /><GoldenKpi icon={ShieldCheck} label="Suppression automatique" value="Désactivée" description="Validation humaine obligatoire." tone="rose" /></section>
    <GoldenFilterBlock resultCount={visible.length} totalCount={requests.length} active={Boolean(search || status)} onReset={() => { setSearch(""); setStatus(""); }} subtitle="Recherche et statut appliqués à l’historique réel."><label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" /><input aria-label="Rechercher une demande de confidentialité" className={`${goldenInputClassName} pl-10`} placeholder="Type de demande ou motif…" value={search} onChange={(event) => setSearch(event.target.value)} /></label><select aria-label="Statut de la demande" className={goldenInputClassName} value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Tous les statuts</option>{[...new Set(requests.map((request) => request.status))].map((value) => <option key={value}>{value}</option>)}</select></GoldenFilterBlock>
    <AccountSectionTabs orgId={orgId} />
    {feedback && <p role={feedback.tone === "error" ? "alert" : "status"} className={`rounded-xl border p-3 text-xs font-bold ${feedback.tone === "error" ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/35 dark:text-rose-200" : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200"}`}>{feedback.message}</p>}
    <GoldenBlock icon={FileLock2} title="Exercer un droit" subtitle="La demande est enregistrée et auditée ; aucune mutation destructive n’est automatique." semantic="information"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Object.entries(labels).map(([key, label]) => { const Icon = icons[key as keyof typeof icons]; return <button key={key} type="button" onClick={() => { setRequestType(key); setFeedback(null); }} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-xs font-black text-slate-800 shadow-sm hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"><Icon className="h-4 w-4 text-indigo-500" />{label}</button>; })}</div></GoldenBlock>
    <GoldenBlock icon={Clock3} title="Historique des demandes" subtitle="Registre du compte visible dans le périmètre RLS de la session." semantic="operational" counter={visible.length}>{query.isLoading ? <p className="text-sm text-slate-500">Chargement…</p> : query.error ? <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">Les demandes ne peuvent pas être chargées.</p> : <GoldenTable rows={visible} columns={columns} label="Demandes de confidentialité" emptyMessage="Aucune demande de confidentialité enregistrée." />}</GoldenBlock>
    <GoldenBlock icon={ShieldCheck} title="Politique de conservation" subtitle="Catégorie, base légale, durée et action de fin de conservation ; aucune purge automatique." counter={policies.length}>
      {query.data?.policiesError ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-100">La source des politiques de conservation est indisponible : {query.data.policiesError}</p> : policies.length ? <div className="grid gap-3 md:grid-cols-2">{policies.map((policy) => <article key={`${policy.scope_label}:${policy.data_category}`} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"><div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-black text-slate-950 dark:text-white">{policy.data_category}</h3><p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">Périmètre : {policy.scope_label}</p></div><StatusCell value={policy.status} label="Active" /></div><dl className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300"><div><dt className="font-bold">Base légale</dt><dd>{policy.legal_basis}</dd></div><div><dt className="font-bold">Durée</dt><dd>{policy.retention_months} mois</dd></div><div><dt className="font-bold">Après échéance</dt><dd>{policy.action_after_expiry === "review" ? "Revue humaine" : policy.action_after_expiry === "archive" ? "Archivage contrôlé" : "Candidat à validation humaine"}</dd></div></dl></article>)}</div> : <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">Aucune politique active ne s’applique à vos données. Aucune suppression automatique n’est exécutée.</p>}
    </GoldenBlock>
    {requestType && <GoldenDrawer title={labels[requestType]} subtitle="Demande non destructive et auditée" onClose={() => { setRequestType(null); setReason(""); setFeedback(null); }} footer={<div className="flex justify-end gap-2"><button type="button" className={goldenSecondaryButtonClassName} onClick={() => setRequestType(null)}>Annuler</button><button type="button" className={goldenPrimaryButtonClassName} disabled={pending || reason.trim().length < 8} onClick={submit}>{pending ? "Enregistrement…" : "Enregistrer la demande"}</button></div>}><GoldenFormSection title="Motif" description="Expliquez la demande ; elle sera examinée avant toute action."><label className="md:col-span-2"><span className="text-xs font-bold">Motif (8 caractères minimum)</span><textarea className={`${goldenInputClassName} mt-1 min-h-28 py-3`} value={reason} onChange={(event) => setReason(event.target.value)} /></label></GoldenFormSection>{feedback?.tone === "error" && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800 dark:border-rose-900 dark:bg-rose-950/35 dark:text-rose-200">{feedback.message}</p>}</GoldenDrawer>}
  </div>;
}
