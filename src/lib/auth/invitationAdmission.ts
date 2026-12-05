import {randomUUID} from "node:crypto";

import {invitationAdmissionPath} from "./invitationSignup.ts";
export {invitationAdmissionPath};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const emailAddress=/^[a-z0-9][a-z0-9._+-]{0,62}@p6one\.invalid$/;
const proofCode=/^[a-f0-9]{64}$/;
const maxBytes=2048;
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};

type Credential={email:string;password:string};
type Proof=Pick<Credential,"email">&{organizationId:string;invitationId:string;code:string};
type Presentation={organizationId:string;invitationId:string;authRequestId:string};
type AdmissionAdapters={
 reserve:(proof:Proof&Presentation)=>boolean|Promise<boolean>;
 create:(credentials:Credential)=>{userId:string;confirmed?:boolean}|Promise<{userId:string;confirmed?:boolean}>;
 reconcile:(receipt:Presentation&{userId:string})=>boolean|Promise<boolean>;
};

export function invitationAdmissionUnavailable(status=503) {
 return Response.json({state:"unavailable"},{status,headers});
}

async function readAdmission(request:Request):Promise<(Proof&Credential)|null> {
 const reader=request.body?.getReader();
 if(!reader)return null;
 try {
  let count=0;
  const chunks:Uint8Array[]=[];
  while(true){
   const {value,done}=await reader.read();
   if(done)break;
   count+=value.length;
   if(count>maxBytes){await reader.cancel();return null;}
   chunks.push(value);
  }
  const body:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));
  if(!body||typeof body!=="object"||Object.keys(body).sort().join(",")!=="code,email,invitationId,organizationId,password")return null;
  const {organizationId,invitationId,email,code,password}=body as Record<string,unknown>;
  if(typeof organizationId!=="string"||!uuid.test(organizationId)||typeof invitationId!=="string"||!uuid.test(invitationId)
   ||typeof email!=="string"||!emailAddress.test(email)||typeof code!=="string"||!proofCode.test(code)
   ||typeof password!=="string"||password.length<16||password.length>128)return null;
  return {organizationId,invitationId,email,code,password};
 }catch{return null;}
 finally{reader.releaseLock();}
}

/** Proof reservation precedes the single provider request. Uncertain creations are not retried. */
export async function handleInvitationAdmission(
 request:Request,origin:string,{reserve,create,reconcile}:AdmissionAdapters,
){
 const url=new URL(request.url);
 if(url.pathname!==invitationAdmissionPath||url.search||url.hash||request.method!=="POST"||
  request.headers.get("origin")!==origin||request.headers.get("sec-fetch-site")!=="same-origin")
  return invitationAdmissionUnavailable(403);
 if(request.headers.get("content-type")?.split(";",1)[0].trim()!=="application/json")return invitationAdmissionUnavailable(400);
 const body=await readAdmission(request);
 if(!body)return invitationAdmissionUnavailable(400);
 const {password,...proof}=body;
 const {organizationId,invitationId}=proof;
 const authRequestId=randomUUID();
 try {
  if(await reserve({...proof,authRequestId})!==true)return invitationAdmissionUnavailable(403);
  const receipt=await create({email:proof.email,password});
  if(typeof receipt?.userId!=="string"||!uuid.test(receipt.userId)||
   await reconcile({organizationId,invitationId,authRequestId,userId:receipt.userId})!==true)return invitationAdmissionUnavailable();
  return Response.json({state:receipt.confirmed===true?"attachment_required":"confirmation_required"},{status:202,headers});
 }catch{return invitationAdmissionUnavailable();}
}
