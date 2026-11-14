import { NextResponse } from 'next/server';
import { profileAliasDestination, profileAliasQueryKeys } from '@/lib/profile/profileWorkspaceSection';
import { getUiContext } from '@/lib/server/auth/uiContext';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}) {
 const url=new URL(request.url);
 const redirect=(path:string)=>new NextResponse(null,{status:307,headers:{...headers,Location:path}});
 const {orgId}=await params;
 try{
  const context=await getUiContext();
  if(!context)return redirect('/login');
  if(!context.tenants.some(tenant=>tenant.id===orgId||tenant.slug===orgId))return redirect('/access-denied?code=TENANT_DENIED');
  const query=Object.fromEntries(profileAliasQueryKeys.map(key=>{
   const values=url.searchParams.getAll(key);
   return [key,values.length===1?values[0]:values];
  }));
  return redirect(profileAliasDestination(query));
 }catch{
  return new NextResponse('Espace indisponible. Actualisez la page pour réessayer. / Profile unavailable. Refresh the page to retry.',
   {status:503,headers:{...headers,'Content-Type':'text/plain; charset=utf-8','Retry-After':'5'}});
 }
}
