"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import AuthBrandFrame from "./AuthBrandFrame";
import { goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { profileOrganizationLabel } from "@/components/profile/profileOrganizationCopy";

const fr = {
  title: "Choisir une organisation",
  subtitle: "Entrez dans l’un de vos espaces autorisés.",
  platform: "Continuer en vue plateforme",
  demo: "Ouvrir la Démonstration 360°",
  founder: "Founder",
  empty: "Aucune appartenance active n’est disponible pour ce compte.",
  provisioning: "L’activation de votre accès est incomplète. Contactez un administrateur P6ONE SaaS.",
  signOut: "Se déconnecter",
};
const en: typeof fr = {
  title: "Choose an organization",
  subtitle: "Open one of your authorized workspaces.",
  platform: "Continue to the platform view",
  demo: "Open the 360° demo",
  founder: "Founder",
  empty: "This account has no active membership.",
  provisioning: "Your access setup is incomplete. Contact a P6ONE SaaS administrator.",
  signOut: "Sign out",
};

export type OrganizationChoice = Readonly<{id: string; name: string; destination: string; role: string | null}>;

export default function OrganizationSelection({organizations, platformFounder, demoAvailable = false, lifecycleIssue}: Readonly<{
  organizations: readonly OrganizationChoice[];
  platformFounder: boolean;
  demoAvailable?: boolean;
  lifecycleIssue: string | null;
}>) {
  const language = useP6SelectorLanguage();
  const copy = language === "EN" ? en : fr;

  return <AuthBrandFrame title={copy.title} subtitle={copy.subtitle}>
    <section className="space-y-4" aria-label={copy.title}>
      {demoAvailable && <Link href="/demo" className={`${goldenPrimaryButtonClassName} w-full justify-center`}>
        {copy.demo}<ArrowRight aria-hidden className="h-4 w-4" />
      </Link>}
      {platformFounder && <Link href="/platform" className={goldenSecondaryButtonClassName}>
        {copy.platform}<ArrowRight aria-hidden className="h-4 w-4" />
      </Link>}
      {organizations.length === 0
        ? <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
          <p role="status">{lifecycleIssue ? copy.provisioning : copy.empty}</p>
          {lifecycleIssue && <code className="block break-all text-xs">{lifecycleIssue}</code>}
          <Link className={goldenSecondaryButtonClassName} href="/logout">{copy.signOut}</Link>
        </div>
        : <ul className="space-y-2">{organizations.map(organization => (
          <li key={organization.id}>
            <Link className={`${goldenSecondaryButtonClassName} h-auto w-full justify-between gap-3 py-3 text-left`} href={organization.destination}>
              <span className="min-w-0 break-words">{organization.name}</span>
              <span className="shrink-0 text-xs text-slate-600 dark:text-slate-300">
                {platformFounder ? copy.founder : profileOrganizationLabel("roles", organization.role ?? "", language)}
              </span>
            </Link>
          </li>
        ))}</ul>}
    </section>
  </AuthBrandFrame>;
}
