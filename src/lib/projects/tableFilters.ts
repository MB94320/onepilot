export function filterTableRows<T>(rows: T[], columns: {key:string; value:(row:T)=>unknown}[], filters: Record<string,string[]>) {
  return rows.filter(row=>columns.every(column=>!filters[column.key]?.length || filters[column.key].includes(String(column.value(row) ?? "Non renseigné"))));
}
