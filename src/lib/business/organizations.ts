import type {ExternalOrganizationRole} from '../canonical/models';
export type CanonicalBusinessOrganization={id:string;legal_name:string;trade_name:string|null;roles:ExternalOrganizationRole[];address:Record<string,unknown>|null;status:string;registration_identifier?:string|null;vat_number?:string|null;email?:string|null;phone?:string|null};
export type CanonicalBusinessContact={id:string;external_organization_id:string|null;display_name:string;job_title:string|null;email:string|null;phone:string|null;status:string};
/** One canonical contact = one row. Links are IDs, never organization names. */
export function canonicalOrganizationWorkspace(organizations:readonly CanonicalBusinessOrganization[],contacts:readonly CanonicalBusinessContact[]){
 const names=new Map(organizations.map(row=>[row.id,row.legal_name]));
 const counts=new Map<string,number>();
 for(const contact of contacts)if(contact.external_organization_id)counts.set(contact.external_organization_id,(counts.get(contact.external_organization_id)??0)+1);
 const field=(address:Record<string,unknown>|null,key:string)=>typeof address?.[key]==='string'?address[key] as string:null;
 return {
  parties:organizations.map(row=>({id:row.id,name:row.legal_name,tradeName:row.trade_name,roles:row.roles,city:field(row.address,'city'),country:field(row.address,'country_code')??field(row.address,'country'),industry:null,address:row.address,registrationIdentifier:row.registration_identifier??null,vatNumber:row.vat_number??null,email:row.email??null,phone:row.phone??null,status:row.status.toLowerCase(),contactCount:counts.get(row.id)??0,reviewRequired:false})),
  contacts:contacts.map(row=>({id:row.id,externalOrganizationId:row.external_organization_id??undefined,displayName:row.display_name,email:row.email,phone:row.phone,jobTitle:row.job_title,status:row.status.toLowerCase(),organizationName:row.external_organization_id?names.get(row.external_organization_id)??'Organisation indisponible':'Non rattaché',relationship:row.external_organization_id?'Contact de l’organisation':'À qualifier'})),
 };
}
