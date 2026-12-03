export const membershipHistoryActions=["admin.suspend_membership","admin.reactivate_membership"] as const;
export type MembershipHistoryAction=(typeof membershipHistoryActions)[number];
export type MembershipHistoryRow=Readonly<{id:string;action:MembershipHistoryAction;occurredAt:string}>;
export const membershipHistoryLimit=20;
export const membershipHistoryUuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function parseMembershipHistory(value:unknown,organizationId:string,userId:string){
 if(!Array.isArray(value)||value.length>membershipHistoryLimit+1)return null;
 const rows:MembershipHistoryRow[]=[];
 const seen=new Set<string>();
 for(const event of value){
  if(!event||typeof event!=="object"||event.organization_id!==organizationId||event.target_id!==userId||
    event.target_type!=="membership"||event.result!=="success"||typeof event.id!=="string"||
    !membershipHistoryUuid.test(event.id)||seen.has(event.id)||!membershipHistoryActions.includes(event.action_key)||
    typeof event.occurred_at!=="string"||!Number.isFinite(Date.parse(event.occurred_at)))return null;
  seen.add(event.id);
  if(rows.length<membershipHistoryLimit)rows.push({id:event.id,action:event.action_key,occurredAt:event.occurred_at});
 }
 return {rows,limited:value.length>membershipHistoryLimit};
}
