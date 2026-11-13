import { redirect } from "next/navigation";

export default async function LegacyClientsRedirect({ params }: Readonly<{ params: Promise<{ orgId: string }> }>) {
  const { orgId } = await params;
  redirect(`/${encodeURIComponent(orgId)}/commerce/tiers?role=client`);
}
