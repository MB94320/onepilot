import QualityDocumentsWorkspace from "@/components/quality/QualityDocumentsWorkspace";
export default function QualityDocumentsPage({ params }: { params: Promise<{ orgId: string }> }) { return <QualityDocumentsWorkspace params={params} />; }
