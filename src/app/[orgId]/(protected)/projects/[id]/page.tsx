import ProjectDetailPage from "@/components/projects/ProjectDetailPage";
import { getGoldenCapabilities } from "@/lib/server/authorization/goldenCapabilities";

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ orgId: string; id: string }>;
}) {
  const { orgId } = await params;
  const capabilities = await getGoldenCapabilities(orgId);
  return <ProjectDetailPage params={params} {...capabilities} />;
}
