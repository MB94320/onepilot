"use client";

import { useQuery } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";

export const accountAvatarQueryKey = (user: User | null) => [
  "own-account-avatar",
  user?.id,
  typeof user?.user_metadata?.avatar_path === "string" ? user.user_metadata.avatar_path : null,
] as const;

export function useAccountAvatar(user: User | null) {
  const fallbackUrl = typeof user?.user_metadata?.avatar_url === "string"
    ? user.user_metadata.avatar_url
    : null;

  const query = useQuery({
    queryKey: accountAvatarQueryKey(user),
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const response = await fetch("/api/account/avatar", { cache: "no-store" });
      if (!response.ok) return { url: fallbackUrl };
      return response.json() as Promise<{ url: string | null }>;
    },
  });

  return { ...query, avatarUrl: query.data?.url || fallbackUrl };
}
