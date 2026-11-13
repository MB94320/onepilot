/** Same Host/Origin contract used by the existing Admin command handler. */
export function sameOriginBusinessRequest(request:Request):boolean {
 const origin=request.headers.get('origin');
 try {
  const parsed=new URL(origin??'');
  return parsed.origin===origin&&['http:','https:'].includes(parsed.protocol)&&parsed.host===(request.headers.get('host')??new URL(request.url).host)&&request.headers.get('sec-fetch-site')!=='cross-site';
 }catch{return false;}
}
