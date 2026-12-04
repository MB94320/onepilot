export type OrganizationAdministrationRole="tenant_owner"|"tenant_admin";
export type OrganizationAdministrationReceipt=
 | {organization_id:string;state:"available";role:OrganizationAdministrationRole}
 | {organization_id:string;state:"membership_required"};

export function organizationAdministrationReceipt(value:unknown,organization:string):OrganizationAdministrationReceipt|null{
 if(!value||typeof value!=="object")return null;
 const receipt=value as Record<string,unknown>;
 if(receipt.organization_id!==organization)return null;
 if(receipt.state==="membership_required")return {organization_id:organization,state:receipt.state};
 if(receipt.state==="available"&&(receipt.role==="tenant_owner"||receipt.role==="tenant_admin"))
  return {organization_id:organization,state:receipt.state,role:receipt.role};
 return null;
}
