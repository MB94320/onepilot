"use client";

import { P6Button, P6CoverageNotice, P6PageHeader, P6PageShell } from "@/components/p6/P6Primitives";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";

const labels = {
  profile: { FR: "Mon profil", EN: "My profile" },
  project: { FR: "Projet", EN: "Project" },
} as const;

export function P6RouteReadFailure({ route, retry }: { route: keyof typeof labels; retry: () => void }) {
  const locale = useP6SelectorLanguage() === "EN" ? "EN" : "FR";
  const english = locale === "EN";
  return (
    <P6PageShell composition={{ header: <P6PageHeader title={labels[route][locale]} /> }}>
      <P6CoverageNotice
        title={english ? "Page temporarily unavailable" : "Page temporairement indisponible"}
        tone="danger"
        action={<P6Button onClick={retry}>{english ? "Retry" : "Réessayer"}</P6Button>}
      >
        {english ? "The page could not be loaded. Retry to read the latest data." : "Le chargement a échoué. Réessayez pour lire les données à jour."}
      </P6CoverageNotice>
    </P6PageShell>
  );
}
