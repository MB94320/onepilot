import {NextResponse} from 'next/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {businessErrors} from '@/lib/business/command';
import {ImportTemplateRegistry} from '@/lib/business/importTemplates';
import {readImportFile} from '@/lib/business/importReader';
import {prepareImportConfirmation} from '@/lib/business/importConfirmation';
const headers={'Cache-Control':'private, no-store'},limit=2*1024*1024+65536;
async function boundedForm(request:Request){
 if(Number(request.headers.get('content-length')??0)>limit||!request.body)throw Error('IMPORT_SIZE_EXCEEDED');
 const reader=request.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>limit){await reader.cancel();throw Error('IMPORT_SIZE_EXCEEDED');}chunks.push(part.value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return new Request(request.url,{method:'POST',headers:request.headers,body:bytes}).formData();
}
export async function POST(request:Request,{params}:{params:Promise<{orgId:string}>}){
 try{
  if(!sameOriginBusinessRequest(request))return NextResponse.json({message:'Origine de la demande non autorisée.'},{status:403,headers});
  const {orgId}=await params,ctx=await getUiContext(orgId),tenant=ctx?.tenants.find(t=>t.id===orgId||t.slug===orgId);
  if(!ctx||!tenant)throw Error('TENANT_DENIED');if(!ctx.allowedModules.includes('commerce'))throw Error('ENTITLEMENT_DENIED');
  const form=await boundedForm(request);if([...form.keys()].some(k=>!['file','templateKey','mapping','phase','reason','requestId'].includes(k)))throw Error('IMPORT_INVALID');
  const file=form.get('file'),key=String(form.get('templateKey')??''),template=ImportTemplateRegistry.find(t=>t.key===key),phase=String(form.get('phase')??'');
  if(!(file instanceof File)||!template||!['validate','confirm'].includes(phase))throw Error('IMPORT_INVALID');
  const mapping=JSON.parse(String(form.get('mapping')??'{}'));if(!mapping||Array.isArray(mapping)||typeof mapping!=='object'||Object.values(mapping).some(v=>typeof v!=='string'))throw Error('IMPORT_INVALID');
  const parsed=await readImportFile(new Uint8Array(await file.arrayBuffer()),file.name,template),{payload}=prepareImportConfirmation(parsed,key,mapping,file.name,tenant.id),db=await createClient();
  if(phase==='validate'){const checked=await db.rpc('p6_import_validate' as never,{p_tenant:tenant.id,p_payload:payload} as never);if(checked.error)throw Error(checked.error.message);return NextResponse.json({ok:true,validation:checked.data,sourceHash:parsed.sourceHash},{headers});}
  const reason=String(form.get('reason')??'').trim(),requestId=String(form.get('requestId')??'');if(!reason||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))throw Error('IMPORT_INVALID');
  const result=await db.rpc('p6_business_command' as never,{p_tenant:tenant.id,p_operation:'CONFIRM_IMPORT',p_request:requestId,p_target:null,p_payload:payload,p_reason:reason} as never);if(result.error)throw Error(result.error.message);
  return NextResponse.json({ok:true,result:result.data},{headers});
 }catch(e){const message=e instanceof Error?e.message:'',code=Object.keys(businessErrors).find(k=>message.includes(k));return NextResponse.json({error:code??'IMPORT_INVALID',message:code?businessErrors[code]:'Import non confirmé. Vérifiez le fichier et les correspondances ; aucune écriture n’a été validée.'},{status:code&&['TENANT_DENIED','ROLE_DENIED','GRANT_DENIED','ENTITLEMENT_DENIED'].includes(code)?403:400,headers});}
}
