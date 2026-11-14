import { createHash } from 'node:crypto';
import type { ProfileSession, ProfileSessionHistory } from '../../profile/profileContract';

const sessionId=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const nullableDate=(value:unknown)=>typeof value==='string'&&Number.isFinite(Date.parse(value))?value:null;

export function projectProfileSessions(data:unknown,error:{code?:string;message:string}|null):ProfileSessionHistory {
 if(error) {
  const state=error.code==='42501'&&error.message==='MFA_REQUIRED'?'mfa-required'
   :error.code==='42501'&&error.message==='SESSION_REQUIRED'?'session-required':'unavailable';
  return {state,rows:[]};
 }
 if(!Array.isArray(data)||data.length>50)return {state:'unavailable',rows:[]};
 const rows:ProfileSession[]=[];
 const seen=new Set<string>();
 for(const value of data){
  if(!value||typeof value!=='object'||Array.isArray(value))return {state:'unavailable',rows:[]};
  const {id,created_at,updated_at,aal,current}=value as Record<string,unknown>;
  if(typeof id!=='string'||!sessionId.test(id)||typeof current!=='boolean')return {state:'unavailable',rows:[]};
  const key=createHash('sha256').update(`p6-profile-session:${id.toLowerCase()}`).digest('hex');
  if(seen.has(key))return {state:'unavailable',rows:[]};
  seen.add(key);
  const level=typeof aal==='string'?aal.toUpperCase():null;
  rows.push({id:key,created_at:nullableDate(created_at),updated_at:nullableDate(updated_at),aal:level==='AAL1'||level==='AAL2'?level:null,current});
 }
 return {state:'ready',rows};
}
