import OperationalModulePage from "@/components/platform/OperationalModulePage";
import {QualityDeliverablesExportPolicy} from '@/components/quality/QualityDeliverablesExportPolicy';
export default async function DeliverablesPage({params}:{params:Promise<{orgId:string}>}){
 const {orgId}=await params;
 return <QualityDeliverablesExportPolicy orgId={orgId}><OperationalModulePage params={Promise.resolve({orgId})} mode="deliverables" /></QualityDeliverablesExportPolicy>;
}
