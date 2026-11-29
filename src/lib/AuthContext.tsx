"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { useAccountThemePreference } from "@/lib/useThemePreference";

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
  useAccountThemePreference(rawUser?.user_metadata?.theme);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [memberships, setMemberships] = useState<OrganizationMembership[]>([]);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);

  const authRequest = useRef(0);
  const resetIdentity = useCallback(() => {
    setRawUser(null);
    setUser(null);
    setOrganization(null);
    setMemberships([]);
  }, []);

  const loadAuthState = useCallback(async () => {
    const request = ++authRequest.current;
    setIsLoadingAuth(true);
    let verified = false;

    try {
      const { data: { user: currentUser }, error } = await supabase.auth.getUser();
      if (request !== authRequest.current) return;
      if (error || !currentUser) {
        resetIdentity();
        return;
      }

      // A verified Auth identity can request the separate, server-authorized
      // tenant context. Profile and membership reads only enrich the shell.
      verified = true;
      setOrganization(null);
      setMemberships([]);
      setRawUser(currentUser);
      setUser(buildAuthUser(currentUser, null));
      setIsLoadingAuth(false);

      const [profileResult, membershipResult] = await Promise.allSettled([
        supabase.from("profiles").select("id, email, full_name, role").eq("id", currentUser.id).single(),
        supabase.from("organization_members")
          .select("organization_id,user_id,role,status,starts_at,ends_at,suspended_at,revoked_at")
          .eq("user_id", currentUser.id),
      ]);
      if (request !== authRequest.current) return;
      const profile = profileResult.status === "fulfilled" && !profileResult.value.error ? profileResult.value.data : null;
      const membershipRows = membershipResult.status === "fulfilled" && !membershipResult.value.error ? membershipResult.value.data : [];
      const now = Date.now();
      const safeMemberships = ((membershipRows ?? []) as OrganizationMembership[]).filter((membership) => {
        const status = (membership.status ?? "active").toLowerCase();
        return ["active", "actif", "enabled"].includes(status)
          && !membership.suspended_at
          && !membership.revoked_at
          && (!membership.starts_at || new Date(membership.starts_at).getTime() <= now)
          && (!membership.ends_at || new Date(membership.ends_at).getTime() > now);
      });
      setUser(buildAuthUser(currentUser, profile as ProfileRow | null));
      setMemberships(safeMemberships);
      setOrganization(null);
      if (!safeMemberships.length) return;
      const { data: orgRow, error: organizationError } = await supabase
        .from("organizations")
        .select("id, name, slug, type, owner_user_id")
        .eq("id", safeMemberships[0].organization_id)
        .single();
      if (request !== authRequest.current) return;
      if (!organizationError) setOrganization(orgRow as Organization | null);
    } catch {
      if (request === authRequest.current && !verified) resetIdentity();
    } finally {
      if (request === authRequest.current) setIsLoadingAuth(false);
    }
  }, [resetIdentity, supabase]);

  const refreshUser = useCallback(async () => {
    await loadAuthState();
  }, [loadAuthState]);

  useEffect(() => {
    let refreshTimer: number | undefined;
    const scheduleRefresh = () => {
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => { void loadAuthState(); }, 0);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      // Never await Supabase calls inside its auth-lock callback.
      if (event === "SIGNED_OUT") {
        authRequest.current++;
        if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
        resetIdentity();
        setIsLoadingAuth(false);
      } else {
        scheduleRefresh();
      }
    });
    scheduleRefresh();

    return () => {
      authRequest.current++;
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      subscription.unsubscribe();
    };
  }, [loadAuthState, resetIdentity, supabase]);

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
        authRequest.current++;
        resetIdentity();
        window.location.href = "/login";
      },

      refreshUser,
    }),
    [user, rawUser, organization, memberships, isLoadingAuth, supabase, refreshUser, resetIdentity]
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
