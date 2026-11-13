import ResourceDomainLayout from '@/components/hr/ResourceDomainLayout';
import {ResourceRecruitmentPage} from '@/components/hr/ResourceRecruitmentPage';
export default function Page(props:{params:Promise<{orgId:string}>}){
 return <ResourceDomainLayout params={props.params} confidential exportSubmodule="recrutement"><ResourceRecruitmentPage {...props}/></ResourceDomainLayout>;
}
