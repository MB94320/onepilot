import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {ProjectObjectConsultationPanel} from "@/components/projects/ProjectObjectConsultationPanel";
import {fetchProjectObjectSummary} from "@/lib/projects/projectObjectConsultation";
import {getUiContext} from "@/lib/server/auth/uiContext";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";
import {createClient} from "@/lib/supabase/server";

export default async function ProjectObjectConsultationPage({params}:{params:Promise<{orgId:string;scope:string;id:string}>}){
 const {orgId,scope,id}=await params;
 const context=await getUiContext(orgId).catch(()=>undefined);
 if(context===null)redirect("/login");
 if(context===undefined)return <ProjectObjectConsultationPanel state="unavailable"/>;
 const tenant=context.tenants.find(row=>row.id===orgId||row.slug===orgId);
 if(!tenant||(await cookies()).has(ROLE_SIMULATION_COOKIE))return <ProjectObjectConsultationPanel state="denied"/>;
 const db=await createClient();
 const result=await fetchProjectObjectSummary(args=>db.rpc("p6_project_object_summary" as never,args as never),tenant.id,scope,id);
 return result.status===200
  ? <ProjectObjectConsultationPanel state="available" object={result.data}/>
  : <ProjectObjectConsultationPanel state={result.status===503?"unavailable":"denied"}/>;
}
