import P6HomeWorkspace from "@/components/p6/P6HomeWorkspace";

export default function DashboardPage({ params }: { params: Promise<{ orgId: string }> }) {
  return <P6HomeWorkspace params={params} />;
}
