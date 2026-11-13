export type ColumnFilter = {kind:"text"|"number"|"date"|"status"|"role"|"plan"|"organization"; options?: readonly {value:string;label:string}[]};
export type ColumnFilterValue = {text?:string; min?:string; max?:string; values?:string[]};
export function isColumnFilterActive(value:ColumnFilterValue){return Boolean(value.text||value.min||value.max||value.values?.length);}
export function matchesColumnFilter(value: unknown, filter: ColumnFilter, selected: ColumnFilterValue) {
  const text = String(value ?? "");
  if(selected.values?.length&&!selected.values.includes(text))return false;
  if (selected.text && (filter.kind === "text" ? !text.toLocaleLowerCase("fr").includes(selected.text.toLocaleLowerCase("fr")) : text !== selected.text)) return false;
  if (selected.min || selected.max) {
    if (value === null || value === undefined || value === "") return false;
    const number = filter.kind === "date" ? Date.parse(text) : Number(value);
    if (!Number.isFinite(number)) return false;
    const parse = (v:string) => filter.kind === "date" ? Date.parse(v) : Number(v);
    if ((selected.min && !Number.isFinite(parse(selected.min))) || (selected.max && !Number.isFinite(parse(selected.max)))) return false;
    if (selected.min && number < parse(selected.min)) return false;
    const upper = selected.max && (filter.kind === "date" && selected.max.length === 10 ? parse(selected.max) + 86400000 - 1 : parse(selected.max));
    if (upper !== "" && upper !== undefined && number > upper) return false;
  }
  return true;
}
export function nextColumnSort(current:{key:string;direction:"asc"|"desc"}, key:string) {
  return current.key !== key ? {key,direction:"asc" as const} : current.direction === "asc" ? {key,direction:"desc" as const} : {key:"",direction:"asc" as const};
}
