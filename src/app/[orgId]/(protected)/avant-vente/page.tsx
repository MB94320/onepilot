import { CommerceDocumentWorkspace } from '@/components/commerce/CommerceDocumentWorkspace';

export default async function OffersPage({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  return <CommerceDocumentWorkspace orgId={orgId} document={{type:'quote'}} />;
}
