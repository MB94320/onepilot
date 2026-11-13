/** A PostgREST response at the known server/page cap may be truncated. It must
 * not silently drive staffing totals, skill coverage or actual-load KPIs. */
export function assertResourceCollectionComplete(rows:unknown,requestedLimit=1000,serverLimit=1000):void{
 if(!Array.isArray(rows)||rows.length>=Math.min(requestedLimit,serverLimit))throw Error('Le périmètre chargé est incomplet. Réduisez la période ou les filtres avant de calculer les indicateurs.');
}
