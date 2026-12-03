import {invitationClaimRecord,normalizeInvitationClaimId} from "./adminInvitationClaim.ts";

export function parsePlatformOrganizationDesignation(value: unknown) {
 const input=invitationClaimRecord(value);
 if(!input||Object.keys(input).some(key=>!["id","expectedName","name","reason"].includes(key)))return null;
 const id=normalizeInvitationClaimId(input.id);
 const expectedName=typeof input.expectedName==="string"?input.expectedName:"";
 const name=typeof input.name==="string"?input.name.trim():"";
 const reason=typeof input.reason==="string"?input.reason.trim():"";
 const hasControl=[...name].some(character=>character.charCodeAt(0)<32||character.charCodeAt(0)===127);
 if(!id||expectedName.length<3||expectedName.length>120||name.length<3||name.length>120||
   reason.length<12||reason.length>500||hasControl)return null;
 return {id,expectedName,name,reason};
}

export function projectPlatformOrganizationDesignation(value: unknown, id: string, expectedName?: string) {
 const row=invitationClaimRecord(value);
 if(!row||row.id!==id||typeof row.name!=="string"||row.name.length<3||row.name.length>120||
    (expectedName!==undefined&&row.name!==expectedName))return null;
 return {id,name:row.name};
}
