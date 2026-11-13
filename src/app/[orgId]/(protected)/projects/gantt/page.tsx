import ProjectManagementPage from "@/components/projects/ProjectManagementPage";
import { getGoldenCapabilities } from "@/lib/server/authorization/goldenCapabilities";

export default async function ProjectGanttPage({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = await params;
  const capabilities = await getGoldenCapabilities(orgId);
  return <ProjectManagementPage params={params} mode="gantt" {...capabilities} />;
}
