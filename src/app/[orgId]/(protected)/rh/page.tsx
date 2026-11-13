import ResourceDomainLayout from "@/components/hr/ResourceDomainLayout";
import HrOverviewPage from "@/components/hr/HrOverviewPage";
/** Scope the index export decision here, never on the parent layout inherited
 * by other RH workspaces or aliases. READ alone remains insufficient. */
export default function Page(props:{params:Promise<{orgId:string}>}){
 return <ResourceDomainLayout params={props.params} exportSubmodule="synthese"><HrOverviewPage {...props}/></ResourceDomainLayout>;
}
