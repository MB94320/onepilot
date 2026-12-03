export const membershipHistoryActions=["admin.suspend_membership","admin.reactivate_membership","admin.set_membership_expiry","admin.revoke_membership"] as const;
export type MembershipHistoryAction=(typeof membershipHistoryActions)[number];
export type MembershipHistoryRow=Readonly<{id:string;action:MembershipHistoryAction;occurredAt:string}>;
export const membershipHistoryLimit=20;
export const membershipHistoryUuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const decimalId=/^[1-9]\d{0,18}$/;
const maxId="9223372036854775807";
const utcCursor=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/;
export type MembershipHistoryCursor=Readonly<{id:string;occurredAt:string}>;

function bigintId(value:string){
 return decimalId.test(value)&&(value.length<maxId.length||value<=maxId);
}

export function parseMembershipHistoryCursor(id:unknown,at:unknown):MembershipHistoryCursor|null{
 return typeof id==="string"&&bigintId(id)&&typeof at==="string"&&utcCursor.test(at)&&Number.isFinite(Date.parse(at))
  ?{id,occurredAt:at}:null;
}

export function parseMembershipHistory(value:unknown,organizationId:string,userId:string){
 if(!Array.isArray(value)||value.length>membershipHistoryLimit+1)return null;
 const rows:MembershipHistoryRow[]=[];
 const seen=new Set<string>();
 for(const event of value){
  const key=event?.id;
  const id=typeof key==="string"&&(bigintId(key)||membershipHistoryUuid.test(key))?key:
   typeof key==="number"&&Number.isSafeInteger(key)&&key>0?String(key):null;
  if(!event||typeof event!=="object"||event.organization_id!==organizationId||event.target_id!==userId||
    event.target_type!=="membership"||event.result!=="success"||!id||
    seen.has(id)||!membershipHistoryActions.includes(event.action_key)||
    typeof event.occurred_at!=="string"||!Number.isFinite(Date.parse(event.occurred_at)))return null;
  seen.add(id);
  if(rows.length<membershipHistoryLimit)rows.push({id,action:event.action_key,occurredAt:event.occurred_at});
 }
 return {rows,limited:value.length>membershipHistoryLimit};
}
