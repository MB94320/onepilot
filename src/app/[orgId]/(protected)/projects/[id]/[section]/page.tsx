import { notFound } from "next/navigation";

import ProjectDetailPage, { type ProjectDetailTab } from "@/components/projects/ProjectDetailPage";
import ProjectPilotagePage from "@/components/projects/ProjectPilotagePage";
import ProjectManagementPage from "@/components/projects/ProjectManagementPage";
import { getGoldenCapabilities } from "@/lib/server/authorization/goldenCapabilities";

const sectionTabs: Readonly<Record<string, ProjectDetailTab>> = {
  overview: "cockpit",
  detail: "cockpit",
  architecture: "architecture",
  resources: "team",
  planning: "planning",
  finance: "finance",
  quality: "quality",
  risks: "quality",
  actions: "quality",
  deliverables: "quality",
  access: "access",
  sharing: "access",
  "access-sharing": "access",
};

export default async function ProjectSectionPage({ params }: Readonly<{ params: Promise<{ orgId: string; id: string; section: string }> }>) {
  const resolved = await params;
  if(resolved.section==='actions'){
    const capabilities=await getGoldenCapabilities(resolved.orgId);
    return <ProjectManagementPage params={Promise.resolve({orgId:resolved.orgId})} mode="actions" initialProjectId={resolved.id} {...capabilities}/>;
  }
  if (resolved.section === "reports" || resolved.section === "objectives") return <ProjectPilotagePage params={Promise.resolve({ orgId: resolved.orgId, id: resolved.id })} mode={resolved.section} />;
  const initialTab = sectionTabs[resolved.section];
  if (!initialTab) notFound();
  const capabilities = await getGoldenCapabilities(resolved.orgId);
  return <ProjectDetailPage key={resolved.section} params={Promise.resolve({ orgId: resolved.orgId, id: resolved.id })} initialTab={initialTab} {...capabilities} />;
}
