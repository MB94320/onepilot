import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {OrderConsultationPanel} from '@/components/commerce/OrderConsultationPanel';
import {fetchOrderConsultation} from '@/lib/business/orderConsultation';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {ROLE_SIMULATION_COOKIE} from '@/lib/server/authorization/requireOrganizationAccess';
import {createClient} from '@/lib/supabase/server';

export default async function OrderConsultationPage({params}:{params:Promise<{orgId:string;id:string}>}){
 const {orgId,id}=await params;
 const context=await getUiContext(orgId).catch(()=>undefined);
 if(context===null)redirect('/login');
 if(context===undefined)return <OrderConsultationPanel state="unavailable"/>;
 const tenant=context.tenants.find(row=>row.id===orgId||row.slug===orgId);
 if(!tenant||(await cookies()).has(ROLE_SIMULATION_COOKIE))return <OrderConsultationPanel state="denied"/>;
 const db=await createClient();
 const result=await fetchOrderConsultation(args=>db.rpc('p6_order_detail' as never,args as never),tenant.id,id);
 return result.status===200
  ? <OrderConsultationPanel state="available" order={result.data}/>
  : <OrderConsultationPanel state={result.status===503?'unavailable':'denied'}/>;
}
