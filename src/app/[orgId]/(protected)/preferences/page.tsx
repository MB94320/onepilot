import UserSettingsPage from "@/components/profile/UserSettingsPage";

export default function PreferencesPage({ params }: Readonly<{ params: Promise<{ orgId: string }> }>) {
  return <UserSettingsPage params={params} mode="preferences" />;
}
