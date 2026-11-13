import ResourceDomainLayout from '@/components/hr/ResourceDomainLayout';

export default async function HrValidationSecurityLayout({ children, params }: { children: React.ReactNode; params: Promise<{ orgId: string }> }) {
  return <ResourceDomainLayout params={params} exportSubmodule="absences & congés">{children}</ResourceDomainLayout>;
}
