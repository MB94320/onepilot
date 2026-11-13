type Person={full_name?:unknown;first_name?:unknown;last_name?:unknown;resource_name?:unknown};
const label=(value:unknown)=>typeof value==='string'?value.trim():'';
/** Match the portfolio read contract: preserve a recorded responsibility name.
 * Only use an already-authorized person projection when that name is absent.
 * This display fallback neither resolves an identity nor grants access. */
export function projectPersonLabel(recordedName:unknown,person?:Person|null){
 return label(recordedName)||label(person?.full_name)||[label(person?.first_name),label(person?.last_name)].filter(Boolean).join(' ')||label(person?.resource_name)||'Non renseigné';
}
