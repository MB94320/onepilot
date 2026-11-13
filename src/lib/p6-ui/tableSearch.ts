/** Search both canonical values and their visible labels without changing sorting. */
export function p6TableMatchesSearch<T>(row:T,columns:readonly {value:(row:T)=>string|number|null|undefined;displayValue?:(row:T)=>string|number|null|undefined}[],search:string){
 const needle=search.trim().toLocaleLowerCase('fr');
 return !needle||columns.some(column=>[column.value(row),column.displayValue?.(row)].some(value=>String(value??'').toLocaleLowerCase('fr').includes(needle)));
}
