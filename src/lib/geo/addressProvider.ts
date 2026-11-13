import {searchFrenchCitiesByPostalCode,type FranceAddressSuggestion} from './franceAddress.ts';

export type PostalSuggestion=FranceAddressSuggestion;
export interface PostalSuggestionProvider { countryCode:string; search(postalCode:string):Promise<PostalSuggestion[]> }
const frenchProvider:PostalSuggestionProvider={countryCode:'FR',search:searchFrenchCitiesByPostalCode};
/** Country selection is explicit. Unsupported countries retain fully manual entry. */
export function resolvePostalProvider(countryCode:string,providers:readonly PostalSuggestionProvider[]=[frenchProvider]){
 return providers.find(p=>p.countryCode===countryCode.trim().toUpperCase())??null;
}
export async function suggestPostalAddress(countryCode:string,postalCode:string,providers?:readonly PostalSuggestionProvider[]){
 const provider=resolvePostalProvider(countryCode,providers);
 if(!provider)return [];
 try{return (await provider.search(postalCode.trim())).filter(s=>s.countryCode===provider.countryCode&&Boolean(s.city.trim()));}catch{return [];}
}
