"use client";

import { use, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, BriefcaseBusiness, Building2, Camera, Clock3, Mail, Pencil, Phone, Search, ShieldCheck, Trash2, UserRound } from "lucide-react";

import AccountSectionTabs from "@/components/profile/AccountSectionTabs";
import AccountAvatar from "@/components/profile/AccountAvatar";
import {
  GoldenBlock,
  GoldenFormSection,
  GoldenFilterBlock,
  GoldenHeader,
  GoldenKpi,
  goldenInputClassName,
  goldenSecondaryButtonClassName,
} from "@/components/golden/GoldenPage";
import { GoldenFormActions } from "@/components/golden/GoldenForms";
import PageHelp from "@/components/ui/PageHelp";
import { useAuth } from "@/lib/AuthContext";
import { useAccountAvatar } from "@/lib/auth/useAccountAvatar";
import { createClient } from "@/lib/supabase/client";

type AccountForm = { firstName: string; lastName: string; displayName: string; phone: string };
const emptyForm: AccountForm = { firstName: "", lastName: "", displayName: "", phone: "" };

export default function ProfileFoundationPage({ params }: Readonly<{ params: Promise<{ orgId: string }> }>) {
  const { orgId } = use(params);
  const { user, rawUser, organization, memberships, refreshUser, isLoadingAuth } = useAuth();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<AccountForm>(emptyForm);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [profileSearch, setProfileSearch] = useState("");
  const [organizationFilter, setOrganizationFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [securityFilter, setSecurityFilter] = useState("");
  const avatarInput = useRef<HTMLInputElement>(null);
  const metadata = rawUser?.user_metadata ?? {};
  const firstName = typeof metadata.first_name === "string" ? metadata.first_name : "";
  const lastName = typeof metadata.last_name === "string" ? metadata.last_name : "";
  const displayName = typeof metadata.display_name === "string"
    ? metadata.display_name
    : typeof metadata.full_name === "string"
      ? metadata.full_name
      : user?.full_name || "Utilisateur";
  const phone = typeof metadata.phone === "string" ? metadata.phone : "";
  const language = typeof metadata.language === "string" ? metadata.language : "Non renseigné";
  const timezone = typeof metadata.timezone === "string" ? metadata.timezone : "Non renseigné";
  const accountType = typeof metadata.user_type === "string"
    ? metadata.user_type
    : typeof rawUser?.app_metadata?.user_type === "string" ? rawUser.app_metadata.user_type : "Non renseigné";
  const membership = memberships.find((item) => item.organization_id === organization?.id);

  const avatarQuery = useAccountAvatar(rawUser);

  const security = useQuery({
    queryKey: ["own-account-security-summary", rawUser?.id],
    enabled: Boolean(rawUser?.id),
    queryFn: async () => {
      const supabase = createClient();
      const [superadmin, factors, assurance] = await Promise.all([
        supabase.rpc("is_platform_superadmin"),
        supabase.auth.mfa.listFactors(),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      ]);
      return {
        platformSuperadmin: !superadmin.error && superadmin.data === true,
        verifiedFactors: factors.data?.all?.filter((factor) => factor.status === "verified").length ?? 0,
        aal: assurance.data?.currentLevel?.toUpperCase() || "Non disponible",
      };
    },
  });

  const hr = useQuery({
    queryKey: ["own-hr-extension", orgId, rawUser?.id],
    enabled: Boolean(rawUser?.id),
    queryFn: async () => {
      const supabase = createClient();
      const organizationRequest = supabase.from("organizations").select("id");
      const organization = /^[0-9a-f-]{36}$/i.test(orgId)
        ? await organizationRequest.eq("id", orgId).maybeSingle()
        : await organizationRequest.eq("slug", orgId).maybeSingle();
      if (organization.error || !organization.data || !rawUser) return null;
      const result = await supabase.from("hr_employee_overview")
        .select("id,full_name,job_name,job_free_text,function_name,function_free_text,department_name,department_free_text,manager_name,professional_email,professional_phone")
        .eq("organization_id", organization.data.id).eq("user_id", rawUser.id).maybeSingle();
      return result.error ? null : result.data;
    },
  });

  const startEdit = () => {
    setForm({ firstName, lastName, displayName, phone });
    setError("");
    setNotice("");
    setEditing(true);
  };

  const save = async () => {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/account/profile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!response.ok) throw new Error("Le profil n’a pas pu être enregistré.");
      await refreshUser();
      setEditing(false);
      setNotice("Profil du compte mis à jour.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Le profil n’a pas pu être enregistré.");
    } finally {
      setSaving(false);
    }
  };

  const uploadAvatar = async (file: File) => {
    setAvatarBusy(true); setError(""); setNotice("");
    try {
      const body = new FormData(); body.set("avatar", file);
      const response = await fetch("/api/account/avatar", { method: "POST", body });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error === "AVATAR_STORAGE_UNAVAILABLE" ? "Le stockage avatar sécurisé n’est pas encore activé." : "La photo n’a pas pu être enregistrée.");
      await refreshUser(); await avatarQuery.refetch(); setNotice("Photo de profil mise à jour.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "La photo n’a pas pu être enregistrée."); }
    finally { setAvatarBusy(false); if (avatarInput.current) avatarInput.current.value = ""; }
  };

  const removeAvatar = async () => {
    setAvatarBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/account/avatar", { method: "DELETE" });
      if (!response.ok) throw new Error("La photo n’a pas pu être supprimée.");
      await refreshUser(); await avatarQuery.refetch(); setNotice("Photo de profil supprimée.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "La photo n’a pas pu être supprimée."); }
    finally { setAvatarBusy(false); }
  };

  if (isLoadingAuth) {
    return <p role="status" className="text-sm text-slate-500 dark:text-slate-400">Chargement du profil…</p>;
  }

  const help = {
    objective: "Modifier l’identité du compte sans imposer une fiche RH.",
    audience: ["Utilisateur authentifié"],
    whenToUse: ["Pour corriger le nom affiché", "Pour vérifier l’e-mail de connexion"],
    requiredInputs: ["Session Auth valide"],
    whyItMatters: "L’identité Auth et la fiche collaborateur RH sont distinctes.",
    howToRead: ["Le compte vient de Supabase Auth", "La fiche RH reste facultative"],
    recommendedActions: ["Renseigner un nom d’affichage clair"],
    commonMistakes: ["Créer une fausse fiche RH", "Confondre profil et autorisation"],
    practicalExample: "Un Founder sans fiche salarié peut enregistrer son nom.",
  } as const;

  const avatarUrl = avatarQuery.avatarUrl;
  const hrRow = hr.data as Record<string, unknown> | null | undefined;
  const securityLabel = security.data?.aal === "AAL2" && security.data.verifiedFactors > 0 ? "MFA actif · AAL2" : "Sécurité à vérifier";
  const normalizedSearch = profileSearch.trim().toLocaleLowerCase("fr");
  const profileMatches = (!normalizedSearch || [displayName, rawUser?.email, firstName, lastName, phone, organization?.name, membership?.role, accountType, language, timezone, securityLabel].some((value) => String(value || "").toLocaleLowerCase("fr").includes(normalizedSearch)))
    && (!organizationFilter || organizationFilter === organization?.name)
    && (!roleFilter || roleFilter === membership?.role)
    && (!securityFilter || securityFilter === securityLabel);
  const profileFiltersActive = Boolean(profileSearch || organizationFilter || roleFilter || securityFilter);

  return <div className="space-y-4">
    <GoldenHeader
      title="Mon profil"
      subtitle="Identité du compte et extension professionnelle clairement séparées."
      helpAction={<> {<PageHelp title="Profil du compte" content={help} />} </>} 
    />
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <GoldenKpi icon={BadgeCheck} label="Statut compte" value={rawUser?.email_confirmed_at ? "Actif" : "À vérifier"} description="État réel de l’identité Auth." tone="emerald" />
      <GoldenKpi icon={Building2} label="Rôle organisation" value={membership?.role || "Non renseigné"} description={organization?.name || "Organisation indisponible"} tone="indigo" />
      <GoldenKpi icon={ShieldCheck} label="MFA" value={security.data ? `${security.data.verifiedFactors} vérifié` : "Chargement…"} description={security.data?.aal || "Niveau de session"} tone="amber" />
      <GoldenKpi icon={Clock3} label="Dernière activité" value={rawUser?.last_sign_in_at ? new Date(rawUser.last_sign_in_at).toLocaleDateString("fr-FR") : "Non disponible"} description="Dernière connexion Auth disponible." tone="rose" />
    </section>
    <GoldenFilterBlock resultCount={profileMatches ? 1 : 0} totalCount={1} active={profileFiltersActive} onReset={() => { setProfileSearch(""); setOrganizationFilter(""); setRoleFilter(""); setSecurityFilter(""); }} subtitle="Retrouver une information du compte et contrôler son périmètre réel.">
      <label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" /><input aria-label="Rechercher dans le profil" className={`${goldenInputClassName} pl-10`} placeholder="Nom, e-mail, rôle, sécurité…" value={profileSearch} onChange={(event) => setProfileSearch(event.target.value)} /></label>
      <label className="space-y-1"><span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Organisation active</span><select aria-label="Organisation active" className={goldenInputClassName} value={organizationFilter} onChange={(event) => setOrganizationFilter(event.target.value)}><option value="">Toutes</option>{organization?.name && <option>{organization.name}</option>}</select></label>
      <label className="space-y-1"><span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Rôle organisation</span><select aria-label="Rôle organisation" className={goldenInputClassName} value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}><option value="">Tous</option>{membership?.role && <option>{membership.role}</option>}</select></label>
      <label className="space-y-1"><span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Statut sécurité</span><select aria-label="Statut sécurité" className={goldenInputClassName} value={securityFilter} onChange={(event) => setSecurityFilter(event.target.value)}><option value="">Tous</option><option>{securityLabel}</option></select></label>
    </GoldenFilterBlock>
    {profileMatches ? <><AccountSectionTabs orgId={orgId} />
    <section className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <GoldenBlock semantic="information" icon={UserRound} title="Compte">
        <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl bg-indigo-100 text-2xl font-black text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200">
          <AccountAvatar avatarUrl={avatarUrl} fullName={displayName} size={80} className="flex h-full w-full items-center justify-center" />
        </div>
        <h2 className="mt-4 text-lg font-black text-slate-950 dark:text-white">{displayName}</h2>
        <p className="mt-1 break-all text-sm text-slate-500 dark:text-slate-400">{rawUser?.email || "E-mail non disponible"}</p>
        <div className="mt-4 flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
          <BadgeCheck className="h-4 w-4" />
          Profil de compte indépendant de RH
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {security.data?.platformSuperadmin && <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-black text-violet-800 dark:bg-violet-950 dark:text-violet-200"><ShieldCheck className="h-3.5 w-3.5" />Platform Superadmin</span>}
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-black text-sky-800 dark:bg-sky-950 dark:text-sky-200"><Building2 className="h-3.5 w-3.5" />Rôle organisation : {membership?.role || "Non renseigné"}</span>
        </div>
        <input ref={avatarInput} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadAvatar(file); }} />
        <div className="mt-4 flex flex-col gap-2">
          <button type="button" disabled={avatarBusy} onClick={() => avatarInput.current?.click()} className={`${goldenSecondaryButtonClassName} w-full disabled:cursor-not-allowed disabled:opacity-60`}><Camera className="h-4 w-4" />{avatarBusy ? "Traitement…" : avatarUrl ? "Remplacer la photo" : "Ajouter une photo"}</button>
          {avatarUrl && <button type="button" disabled={avatarBusy} onClick={() => void removeAvatar()} className={`${goldenSecondaryButtonClassName} w-full text-rose-700 dark:text-rose-300`}><Trash2 className="h-4 w-4" />Retirer</button>}
        </div>
        <p className="mt-2 text-[11px] leading-4 text-slate-500 dark:text-slate-400">PNG, JPEG ou WebP, 5 Mo maximum. Le fichier reste privé et limité à votre identité.</p>
      </GoldenBlock>

      <GoldenBlock
        semantic="operational"
        icon={UserRound}
        title="Identité du compte"
        subtitle="Enregistrement réel dans les métadonnées de votre identité Supabase Auth."
        right={!editing ? <button type="button" onClick={startEdit} className={goldenSecondaryButtonClassName}><Pencil className="h-4 w-4" />Modifier</button> : undefined}
      >
        {editing ? <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="space-y-4">
          <GoldenFormSection title="Informations personnelles">
            <label className="space-y-1.5"><span className="text-xs font-black text-slate-700 dark:text-slate-200">Prénom</span><input value={form.firstName} onChange={(event) => setForm((current) => ({ ...current, firstName: event.target.value }))} className={goldenInputClassName} /></label>
            <label className="space-y-1.5"><span className="text-xs font-black text-slate-700 dark:text-slate-200">Nom</span><input value={form.lastName} onChange={(event) => setForm((current) => ({ ...current, lastName: event.target.value }))} className={goldenInputClassName} /></label>
            <label className="space-y-1.5 md:col-span-2"><span className="text-xs font-black text-slate-700 dark:text-slate-200">Nom d’affichage</span><input required value={form.displayName} onChange={(event) => setForm((current) => ({ ...current, displayName: event.target.value }))} className={goldenInputClassName} /></label>
            <label className="space-y-1.5 md:col-span-2"><span className="flex items-center gap-2 text-xs font-black text-slate-700 dark:text-slate-200"><Phone className="h-4 w-4" />Téléphone de contact</span><input value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} className={goldenInputClassName} inputMode="tel" autoComplete="tel" /></label>
          </GoldenFormSection>
          {error && <p role="alert" className="text-xs font-bold text-rose-700 dark:text-rose-300">{error}</p>}
          <GoldenFormActions onCancel={() => setEditing(false)} onSave={() => void save()} saving={saving} disabled={!form.displayName.trim()} />
        </form> : <dl className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><dt className="text-xs font-bold text-slate-500">Prénom</dt><dd className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{firstName || "Non renseigné"}</dd></div>
          <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><dt className="text-xs font-bold text-slate-500">Nom</dt><dd className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{lastName || "Non renseigné"}</dd></div>
          <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><dt className="flex items-center gap-2 text-xs font-bold text-slate-500"><Mail className="h-4 w-4" />E-mail de connexion</dt><dd className="mt-2 break-all text-sm font-semibold text-slate-900 dark:text-white">{rawUser?.email || "Non disponible"}</dd></div>
          <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><dt className="text-xs font-bold text-slate-500">Nom d’affichage</dt><dd className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{displayName}</dd></div>
          <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><dt className="flex items-center gap-2 text-xs font-bold text-slate-500"><Phone className="h-4 w-4" />Téléphone de contact</dt><dd className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{phone || "Non renseigné"}</dd></div>
        </dl>}
        {notice && <p role="status" className="mt-3 text-xs font-bold text-emerald-700 dark:text-emerald-300">{notice}</p>}
      </GoldenBlock>
    </section>

    <GoldenBlock icon={ShieldCheck} title="Compte & autorisations" subtitle="Identité réelle, rôle d’organisation et privilège plateforme restent distincts.">
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Organisation active", organization?.name || "Non disponible"],
          ["Rôle organisation", membership?.role || "Non renseigné"],
          ["Privilège plateforme", security.data?.platformSuperadmin ? "Platform Superadmin" : "Aucun"],
          ["Statut du compte", rawUser?.email_confirmed_at ? "Actif · e-mail vérifié" : "À vérifier"],
          ["MFA", security.data ? `${security.data.verifiedFactors} facteur(s) vérifié(s) · ${security.data.aal}` : "Chargement…"],
          ["Type de compte", accountType],
          ["Langue", language],
          ["Fuseau horaire", timezone],
        ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><dt className="text-xs font-bold text-slate-500">{label}</dt><dd className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{value}</dd></div>)}
      </dl>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="flex items-center gap-2 text-xs font-bold text-slate-500"><Clock3 className="h-4 w-4" />Création du compte</p><p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{rawUser?.created_at ? new Date(rawUser.created_at).toLocaleString("fr-FR") : "Non disponible"}</p></div>
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="flex items-center gap-2 text-xs font-bold text-slate-500"><Clock3 className="h-4 w-4" />Dernière connexion</p><p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{rawUser?.last_sign_in_at ? new Date(rawUser.last_sign_in_at).toLocaleString("fr-FR") : "Non disponible"}</p></div>
      </div>
    </GoldenBlock>

    <GoldenBlock icon={BriefcaseBusiness} title="Extension RH" subtitle="Informations professionnelles facultatives, jamais requises pour modifier le compte.">
      {hrRow ? <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Fonction", hrRow.function_name || hrRow.function_free_text],
          ["Métier", hrRow.job_name || hrRow.job_free_text],
          ["Département", hrRow.department_name || hrRow.department_free_text],
          ["Manager", hrRow.manager_name],
        ].map(([label, value]) => <div key={String(label)} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><dt className="text-xs font-bold text-slate-500">{String(label)}</dt><dd className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{value ? String(value) : "Non renseigné"}</dd></div>)}
      </dl> : <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">Aucune extension RH rattachée. Le profil du compte reste entièrement modifiable.</p>}
    </GoldenBlock>
    </> : <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Aucune information du compte ne correspond à ce périmètre.</div>}
  </div>;
}
