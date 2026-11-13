export type ProfilePreferences={language:"fr"|"en"|"es";theme:"light"|"dark"|"system";dateFormat:"dd/MM/yyyy"|"MM/dd/yyyy"|"yyyy-MM-dd";timezone:string};
export function normalizePreferences(meta:Record<string,unknown>):ProfilePreferences {
 const language=String(meta.language ?? "fr").split("-")[0];
 return {language:["fr","en","es"].includes(language)?language as ProfilePreferences["language"]:"fr",theme:["light","dark","system"].includes(String(meta.theme))?meta.theme as ProfilePreferences["theme"]:"system",dateFormat:["dd/MM/yyyy","MM/dd/yyyy","yyyy-MM-dd"].includes(String(meta.date_format))?meta.date_format as ProfilePreferences["dateFormat"]:"dd/MM/yyyy",timezone:typeof meta.timezone==="string"&&validTimezone(meta.timezone)?meta.timezone:"Europe/Paris"};
}
export function validTimezone(value:string){try{new Intl.DateTimeFormat("fr",{timeZone:value});return value.includes("/")||value==="UTC";}catch{return false;}}
export function parseProfilePreferences(body:unknown):ProfilePreferences {
 if(!body||typeof body!=="object"||Array.isArray(body))throw Error("VALIDATION_ERROR");
 const row=body as Record<string,unknown>;
 if(Object.keys(row).some(key=>!["kind","language","theme","dateFormat","timezone"].includes(key)))throw Error("SELF_SCOPE_DENIED");
 if(["kind","language","theme","dateFormat","timezone"].some(key=>typeof row[key]!=="string"))throw Error("VALIDATION_ERROR");
 if(row.kind!=="profile_preferences"||!["fr","en","es"].includes(String(row.language))||!["light","dark","system"].includes(String(row.theme))||!["dd/MM/yyyy","MM/dd/yyyy","yyyy-MM-dd"].includes(String(row.dateFormat))||typeof row.timezone!=="string"||row.timezone.length>100||!validTimezone(row.timezone))throw Error("VALIDATION_ERROR");
 return {language:row.language as ProfilePreferences["language"],theme:row.theme as ProfilePreferences["theme"],dateFormat:row.dateFormat as ProfilePreferences["dateFormat"],timezone:row.timezone};
}
