"use client";

import AppShell from "@/components/layout/AppShell";
import { P6RouteReadFailure } from "@/components/p6/P6RouteReadFailure";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";

export default function ProfileError({ unstable_retry }: { unstable_retry: () => void }) {
  const english = useP6SelectorLanguage() === "EN";
  return (
    <AppShell title={english ? "Profile" : "Profil"}>
      <P6RouteReadFailure route="profile" retry={unstable_retry} />
    </AppShell>
  );
}
