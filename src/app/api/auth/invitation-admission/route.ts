import {createClient} from "@supabase/supabase-js";
import {handleInvitationAdmission,invitationAdmissionPath,invitationAdmissionUnavailable} from "@/lib/auth/invitationAdmission";
import {ovhDemoInvitationAdmissionOrigin} from "@/lib/auth/ovhDemoDeployment";

const reserveRpc="p6_admin_invitation_pre_auth_demo_reserve";
const reconcileRpc="p6_admin_invitation_pre_auth_demo_reconcile";
export const runtime="nodejs";

export function HEAD(request:Request){
 const origin=ovhDemoInvitationAdmissionOrigin(process.env,request.headers.get("host"));
 const path=new URL(request.url);
 const permitted=origin!==null&&path.pathname===invitationAdmissionPath&&!path.search&&!path.hash&&
  request.headers.get("sec-fetch-site")==="same-origin";
 return new Response(null,{status:permitted?204:404,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
}

export async function POST(request:Request){
 const origin=ovhDemoInvitationAdmissionOrigin(process.env,request.headers.get("host"));
 const credential=process.env.P6ONE_DEMO_INVITATION_AUTH_ADMIN_KEY;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 if(!origin||!credential||!url)return invitationAdmissionUnavailable(404);
 const authAdmin=createClient(url,credential,{
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  global:{fetch:(input,options)=>fetch(input,{...options,redirect:"error",signal:AbortSignal.timeout(10000)})},
 });
 return handleInvitationAdmission(request,origin,{
  async reserve({organizationId,invitationId,email,code,authRequestId}){
   const {data,error}=await authAdmin.rpc(reserveRpc,{
    p_tenant:organizationId,p_invitation:invitationId,p_email:email,p_code:code,p_auth_request:authRequestId,
   });
   if(error)throw new Error("ADM04_RESERVATION_UNAVAILABLE");
   return data===true;
  },
  async create({email,password}){
   const {data,error}=await authAdmin.auth.admin.createUser({email,password,email_confirm:true});
   const user=data.user;
   if(error||user?.email!==email||!user.email_confirmed_at)throw new Error("ADM04_AUTH_RECEIPT_UNAVAILABLE");
   return {userId:user.id,confirmed:true};
  },
  async reconcile({organizationId,invitationId,authRequestId,userId}){
   const {data,error}=await authAdmin.rpc(reconcileRpc,{
    p_tenant:organizationId,p_invitation:invitationId,p_auth_request:authRequestId,p_auth_user:userId,
   });
   if(error)throw new Error("ADM04_RECONCILIATION_UNAVAILABLE");
   return data===true;
  },
 });
}
