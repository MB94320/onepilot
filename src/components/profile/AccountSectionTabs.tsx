"use client";

import type { ReactNode } from "react";
import { CreditCard, FileLock2, LockKeyhole, Settings2, UserRound } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

import { GoldenControlRow, GoldenTabs } from "@/components/golden/GoldenPage";
import {useShellLanguage} from '@/lib/p6-ui/shellCopy';
import {getUserSettingsCopy} from './UserSettingsCopy';

type AccountTab = "profile"|"account"|"preferences"|"security"|"privacy";

export default function AccountSectionTabs({ orgId, actions, beforeNavigate }: Readonly<{ orgId: string; actions?: ReactNode; beforeNavigate?: () => Promise<boolean> }>) {
  const language=useShellLanguage(),copy=getUserSettingsCopy(language);
  const items=[{key:"profile",label:copy.tabs.profile,icon:UserRound},{key:"account",label:copy.tabs.account,icon:CreditCard},{key:"preferences",label:copy.tabs.preferences,icon:Settings2},{key:"security",label:copy.tabs.security,icon:LockKeyhole},{key:"privacy",label:copy.tabs.privacy,icon:FileLock2}] as const;
  const pathname = usePathname();
  const router = useRouter();
  const value: AccountTab = pathname.endsWith("/account") ? "account"
    : pathname.endsWith("/account/privacy") ? "privacy"
    : pathname.endsWith("/preferences") ? "preferences"
      : pathname.endsWith("/security") ? "security" : "profile";
  const change = async (next: AccountTab) => {
    if (next === value || (beforeNavigate && !await beforeNavigate())) return;
    const path = next === "profile" ? "profil" : next === "privacy" ? "account/privacy" : next;
    router.push(`/${encodeURIComponent(orgId)}/${path}`);
  };
  return <GoldenControlRow left={<GoldenTabs items={items} value={value} onChange={next => { void change(next); }} ariaLabel={copy.tabs.aria} />} right={actions} />;
}
