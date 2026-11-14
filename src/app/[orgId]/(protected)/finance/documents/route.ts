import {type NextRequest} from 'next/server';
import {financeDocumentLibraryHref} from '@/lib/finance/documentNavigation';
import {getUiContext} from '@/lib/server/auth/uiContext';

function redirectTo(location: string) {
 return new Response(null, {status:307, headers:{Location:location,'Cache-Control':'no-store'}});
}

export async function GET(request: NextRequest, {params}: {params: Promise<{orgId:string}>}) {
 const {orgId}=await params;
 let context: Awaited<ReturnType<typeof getUiContext>>;
 try {
  context=await getUiContext(orgId);
 } catch (error) {
  if(error instanceof Error && error.message==='TENANT_DENIED') return redirectTo('/access-denied?code=TENANT_DENIED');
  return Response.json({error:'FINANCE_DOCUMENT_ACCESS_UNAVAILABLE'}, {status:503, headers:{'Cache-Control':'no-store'}});
 }
 if(!context) return redirectTo('/login');
 if(!context.tenants.some(({id,slug})=>id===orgId||slug===orgId)) return redirectTo('/access-denied?code=TENANT_DENIED');
 if(!context.allowedModules.includes('finance')) return redirectTo('/access-denied?code=MODULE_DENIED');
 return redirectTo(financeDocumentLibraryHref(orgId,request.nextUrl.searchParams));
}
