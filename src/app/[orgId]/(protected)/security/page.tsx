import UserSettingsPage from "@/components/profile/UserSettingsPage";

export default function SecurityPage({ params }: Readonly<{ params: Promise<{ orgId: string }> }>) {
  return <UserSettingsPage params={params} mode="security" />;
}
