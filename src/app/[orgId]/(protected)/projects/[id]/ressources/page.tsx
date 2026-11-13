import {ProjectResourceProjectionPage} from '@/components/projects/ProjectResourceProjectionPage';
export default async function Page({params}:{params:Promise<{orgId:string;id:string}>}){const {orgId,id}=await params;return <ProjectResourceProjectionPage organizationId={orgId} projectId={id}/>;}
