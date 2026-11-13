"use client";

import { P6Button, P6EmptyState } from "@/components/p6/P6Primitives";

export function OrganizationContextUnavailable() {
  return (
    <main className="mx-auto max-w-xl p-6">
      <P6EmptyState
        title="Espace momentanément indisponible"
        description="Les accès à cette organisation n’ont pas pu être vérifiés. Réessayez pour reprendre votre navigation."
        action={<P6Button onClick={() => window.location.reload()}>Réessayer</P6Button>}
      />
    </main>
  );
}
