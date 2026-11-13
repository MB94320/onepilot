import AccountPrivacyPage from "@/components/profile/AccountPrivacyPage";

export default function Page({ params }: Readonly<{ params: Promise<{ orgId: string }> }>) {
  return <AccountPrivacyPage params={params} />;
}
