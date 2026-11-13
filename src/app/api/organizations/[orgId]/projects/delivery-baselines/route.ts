import {NextResponse} from 'next/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {projectDeliverySource,type DeliveryProjectSource} from '@/lib/projects/deliveryBaseline';

const headers={'Cache-Control':'private, no-store'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Same session client and per-project READ RPC as governance. No private
 * table query, elevated credentials or new authorization is introduced.
 */
export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){
 const ids=[...new Set(new URL(request.url).searchParams.getAll('project'))];
 if(!ids.length||ids.length>100||ids.some(id=>!uuid.test(id)))return NextResponse.json({message:'Périmètre de mesure invalide.'},{status:400,headers});
 try{
  const {orgId}=await params;
  const ctx=await getUiContext(orgId),tenant=ctx?.tenants.find(t=>t.id===orgId||t.slug===orgId);
  if(!ctx||!tenant||!ctx.allowedModules.includes('projects'))return NextResponse.json({message:'Mesures non accessibles pour ce périmètre.'},{status:403,headers});
  const db=await createClient();
  const sources:DeliveryProjectSource[]=[];
  for(let offset=0;offset<ids.length;offset+=4){
   sources.push(...await Promise.all(ids.slice(offset,offset+4).map(async projectId=>{
    const result=await db.rpc('p6_project_record_detail' as never,{p_tenant:tenant.id,p_project:projectId} as never);
    return projectDeliverySource(result.error?null:result.data,tenant.id,projectId);
   })));
  }
  return NextResponse.json({sources},{headers});
 }catch{return NextResponse.json({message:'Sources de mesure temporairement indisponibles.'},{status:503,headers});}
}
