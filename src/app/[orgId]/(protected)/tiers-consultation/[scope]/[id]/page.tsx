import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {ThirdPartyConsultationPanel} from '@/components/commerce/ThirdPartyConsultationPanel';
import {fetchThirdPartyConsultation} from '@/lib/business/thirdPartyConsultation';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {ROLE_SIMULATION_COOKIE} from '@/lib/server/authorization/requireOrganizationAccess';
import {createClient} from '@/lib/supabase/server';

export default async function ThirdPartyConsultationPage({params}:{params:Promise<{orgId:string;scope:string;id:string}>}){
 const {orgId,scope,id}=await params;
 const context=await getUiContext(orgId).catch(()=>undefined);
 if(context===null)redirect('/login');
 if(context===undefined)return <ThirdPartyConsultationPanel state="unavailable"/>;
 const tenant=context.tenants.find(row=>row.id===orgId||row.slug===orgId);
 if(!tenant||(await cookies()).has(ROLE_SIMULATION_COOKIE))return <ThirdPartyConsultationPanel state="denied"/>;
 const db=await createClient();
 const result=await fetchThirdPartyConsultation(args=>db.rpc('p6_commerce_party_summary' as never,args as never),tenant.id,scope,id);
 return result.status===200
  ? <ThirdPartyConsultationPanel state="available" party={result.data}/>
  : <ThirdPartyConsultationPanel state={result.status===503?'unavailable':'denied'}/>;
}
