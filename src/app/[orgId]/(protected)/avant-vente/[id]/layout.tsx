import { P6CommerceDetailGuard } from "@/components/p6/P6CommerceDetailGuard";
import { PILOT_ROUTE_POLICIES } from "@/lib/server/authorization/pilotRoutes";

export default async function PresaleDetailSecurityLayout({ children, params }: { children: React.ReactNode; params: Promise<{ orgId: string; id: string }> }) {
  const { orgId, id } = await params;
  return <P6CommerceDetailGuard request={{ orgId, ...PILOT_ROUTE_POLICIES.presaleDetail, resource: { type: "presale_offer", id } }}>{children}</P6CommerceDetailGuard>;
}
