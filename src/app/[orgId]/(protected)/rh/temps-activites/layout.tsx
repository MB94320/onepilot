import ResourceDomainLayout from '@/components/hr/ResourceDomainLayout';
export default function Layout(props:{children:React.ReactNode;params:Promise<{orgId:string}>}) {
 return <ResourceDomainLayout {...props} exportSubmodule="temps & activités" refreshExportAuthority/>;
}
