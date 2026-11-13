// src/components/auth/AuthGuard.tsx
"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoadingAuth && !isAuthenticated && pathname !== "/login") {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [isAuthenticated, isLoadingAuth, pathname, router]);

  if (isLoadingAuth) return <div className="p-8">Authentification en cours...</div>;

  // Barrière UX uniquement. Proxy, gardes serveur et RLS portent la sécurité.
  if (!isAuthenticated && pathname !== "/login") return null;

  return <>{children}</>;
}
