import { P6CommerceDetailGuard } from "@/components/p6/P6CommerceDetailGuard";
import { PILOT_ROUTE_POLICIES } from "@/lib/server/authorization/pilotRoutes";

export default async function OrderDetailSecurityLayout({ children, params }: { children: React.ReactNode; params: Promise<{ orgId: string; id: string }> }) {
  const { orgId, id } = await params;
  return <P6CommerceDetailGuard request={{ orgId, ...PILOT_ROUTE_POLICIES.orderDetail, resource: { type: "order", id } }}>{children}</P6CommerceDetailGuard>;
}
