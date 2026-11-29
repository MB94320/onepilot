"use client";

import { useRef, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

import { GoldenControlRow } from "@/components/golden/GoldenPage";
import { P6WorkflowSelector } from "@/components/p6/P6LocalSectionSelect";
import {useShellLanguage} from '@/lib/p6-ui/shellCopy';
import {getUserSettingsCopy} from './UserSettingsCopy';

type AccountTab = "profile"|"account"|"preferences"|"security"|"privacy";

export default function AccountSectionTabs({ orgId, actions, beforeNavigate }: Readonly<{ orgId: string; actions?: ReactNode; beforeNavigate?: () => Promise<boolean> }>) {
  const language=useShellLanguage(),copy=getUserSettingsCopy(language);
  const items=[{key:"profile",label:copy.tabs.profile},{key:"account",label:copy.tabs.account},{key:"preferences",label:copy.tabs.preferences},{key:"security",label:copy.tabs.security},{key:"privacy",label:copy.tabs.privacy}] as const;
  const selectorRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const router = useRouter();
  const value: AccountTab = pathname.endsWith("/account") ? "account"
    : pathname.endsWith("/account/privacy") ? "privacy"
    : pathname.endsWith("/preferences") ? "preferences"
      : pathname.endsWith("/security") ? "security" : "profile";
  const change = async (next: AccountTab) => {
    if (next === value) return;
    if (beforeNavigate && !await beforeNavigate()) {
      requestAnimationFrame(() => selectorRef.current?.querySelector('select')?.focus());
      return;
    }
    const path = next === "profile" ? "profil" : next === "privacy" ? "account/privacy" : next;
    router.push(`/${encodeURIComponent(orgId)}/${path}`);
  };
  return <GoldenControlRow left={<div ref={selectorRef}><P6WorkflowSelector compact items={items} value={value} onChange={next => { void change(next); }} label={copy.tabs.aria} /></div>} right={actions} />;
}
