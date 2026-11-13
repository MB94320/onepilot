import AccountSubscriptionPage from "@/components/profile/AccountSubscriptionPage";

export default function AccountPage({ params }: Readonly<{ params: Promise<{ orgId: string }> }>) {
  return <AccountSubscriptionPage params={params} />;
}
