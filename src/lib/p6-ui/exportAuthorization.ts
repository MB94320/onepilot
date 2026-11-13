export type P6ExportPolicy={allowed:boolean;authorize:()=>Promise<void>;copy?:{allowed:boolean;authorize:()=>Promise<void>}};
export const exportDeniedMessage='Export non autorisé pour ce périmètre.';
/** A permission projection controls presentation; the action checks fresh
 * authority again. Existing non-opted-in consumers keep their own guards. */
export async function authorizeP6Export(policy:P6ExportPolicy|null){
 if(!policy)return;
 if(!policy.allowed)throw Error(exportDeniedMessage);
 await policy.authorize();
}
export async function requestDocumentExportAuthority(reference:string,request:typeof fetch=fetch,requireExport=false){
 const response=await request(`/api/organizations/${encodeURIComponent(reference)}/documents/export-authority${requireExport?'?action=export':''}`,{cache:'no-store',credentials:'same-origin'});
 if(!response.ok)throw Error(response.status===401?'Connexion requise.':response.status===403?exportDeniedMessage:'Vérification des droits indisponible. Réessayez.');
 const value=await response.json() as {canRead?:unknown;canExport?:unknown};
 if(value.canRead!==true||typeof value.canExport!=='boolean')throw Error('Vérification des droits indisponible. Réessayez.');
 return value.canExport;
}

/** Consultation is separately opted in; no export right is inferred from READ.
 * Non-migrated providers retain their existing conservative policy. */
export async function authorizeP6Copy(policy:P6ExportPolicy|null){
 if(!policy)return;
 if(!policy.copy)return authorizeP6Export(policy);
 if(!policy.copy.allowed)throw Error('Copie non autorisée pour ce périmètre.');
 await policy.copy.authorize();
}
export async function requestDocumentReadAuthority(reference:string,request:typeof fetch=fetch){
 const response=await request(`/api/organizations/${encodeURIComponent(reference)}/documents/export-authority?action=read`,{cache:'no-store',credentials:'same-origin'});
 if(!response.ok)throw Error(response.status===401?'Connexion requise.':response.status===403?'Lecture documentaire non autorisée dans ce périmètre.':'Vérification de la lecture indisponible. Réessayez.');
 const value=await response.json() as {canRead?:unknown};
 if(value.canRead!==true)throw Error('Lecture documentaire non autorisée dans ce périmètre.');
 return true;
}
