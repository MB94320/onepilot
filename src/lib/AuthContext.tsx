"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

type AuthUser = {
  id: string;
  email: string;
  full_name: string;
  role: string;
};

type ProfileRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: string | null;
};

type Organization = {
  id: string;
  name: string;
  slug: string | null;
  type: string;
  owner_user_id: string | null;
};

type OrganizationMembership = {
  organization_id: string;
  user_id: string;
  role: string;
  status?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  suspended_at?: string | null;
  revoked_at?: string | null;
};

type AuthContextValue = {
  user: AuthUser | null;
  rawUser: User | null;
  organization: Organization | null;
  memberships: OrganizationMembership[];
  isAuthenticated: boolean;
  isLoadingAuth: boolean;
  login: (email: string, password: string) => Promise<{ error: string | null }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function buildAuthUser(rawUser: User, profile: ProfileRow | null): AuthUser {
  return {
    id: rawUser.id,
    email: profile?.email ?? rawUser.email ?? "",
    full_name:
      rawUser.user_metadata?.display_name ??
      rawUser.user_metadata?.full_name ??
      profile?.full_name ??
      rawUser.email?.split("@")[0] ??
      "Utilisateur",
    role: profile?.role ?? "user",
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [rawUser, setRawUser] = useState<User | null>(null);
  const accountTheme=rawUser?.user_metadata?.theme;
  useEffect(()=>{
    if(!["light","dark","system"].includes(accountTheme))return;
    const media=window.matchMedia("(prefers-color-scheme: dark)");
    const apply=()=>document.documentElement.classList.toggle("dark",accountTheme==="dark"||(accountTheme==="system"&&media.matches));
    apply();try{localStorage.setItem("onepilot.theme",accountTheme);}catch{/* Local fallback unavailable. */}
    window.dispatchEvent(new Event("p6-theme-preference"));
    media.addEventListener("change",apply);return ()=>media.removeEventListener("change",apply);
  },[accountTheme]);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [memberships, setMemberships] = useState<OrganizationMembership[]>([]);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);

  const loadAuthState = useCallback(async () => {
    setIsLoadingAuth(true);

    const {
      data: { user: currentUser },
    } = await supabase.auth.getUser();

    if (!currentUser) {
      setRawUser(null);
      setUser(null);
      setOrganization(null);
      setMemberships([]);
      setIsLoadingAuth(false);
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, email, full_name, role")
      .eq("id", currentUser.id)
      .single();

    const { data: membershipRows } = await supabase
      .from("organization_members")
      .select("organization_id,user_id,role,status,starts_at,ends_at,suspended_at,revoked_at")
      .eq("user_id", currentUser.id);

    const now = Date.now();
    const safeMemberships = ((membershipRows ?? []) as OrganizationMembership[]).filter((membership) => {
      const status = (membership.status ?? "active").toLowerCase();
      return ["active", "actif", "enabled"].includes(status)
        && !membership.suspended_at
        && !membership.revoked_at
        && (!membership.starts_at || new Date(membership.starts_at).getTime() <= now)
        && (!membership.ends_at || new Date(membership.ends_at).getTime() > now);
    });

    let activeOrganization: Organization | null = null;

    if (safeMemberships.length > 0) {
      const firstOrganizationId = safeMemberships[0].organization_id;

      const { data: orgRow } = await supabase
        .from("organizations")
        .select("id, name, slug, type, owner_user_id")
        .eq("id", firstOrganizationId)
        .single();

      activeOrganization = (orgRow as Organization | null) ?? null;
    }

    setRawUser(currentUser);
    setUser(buildAuthUser(currentUser, (profile as ProfileRow | null) ?? null));
    setMemberships(safeMemberships);
    setOrganization(activeOrganization);
    setIsLoadingAuth(false);
  }, [supabase]);

  const refreshUser = useCallback(async () => {
    await loadAuthState();
  }, [loadAuthState]);

  useEffect(() => {
    const initialization = window.setTimeout(() => { void loadAuthState(); }, 0);

    let refreshTimer: number | undefined;
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      // Never await Supabase calls inside its auth-lock callback.
      if (refreshTimer) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => { void loadAuthState(); }, 0);
    });

    return () => {
      window.clearTimeout(initialization);
      if (refreshTimer) window.clearTimeout(refreshTimer);
      subscription.unsubscribe();
    };
  }, [loadAuthState, supabase]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      rawUser,
      organization,
      memberships,
      isAuthenticated: !!rawUser,
      isLoadingAuth,

      login: async (email, password) => {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        return { error: error?.message ?? null };
      },

      logout: async () => {
        await supabase.auth.signOut({ scope: "local" });
        setRawUser(null);
        setUser(null);
        setOrganization(null);
        setMemberships([]);
        window.location.href = "/login";
      },

      refreshUser,
    }),
    [user, rawUser, organization, memberships, isLoadingAuth, supabase, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }

  return context;
}

/** Route-scoped presentation override; no change to registry/membership authority. */
export function AuthOrganizationScope({ organization, children }: { organization: Organization | null; children: React.ReactNode }) {
  const auth = useAuth();
  const scoped = useMemo(() => ({ ...auth, organization }), [auth, organization]);
  return <AuthContext.Provider value={scoped}>{children}</AuthContext.Provider>;
}
