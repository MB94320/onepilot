type ProjectClient = {client_organization_id?:unknown;client_id?:unknown;client_name?:unknown};
type CanonicalClient = {id:string;legal_name:string;status?:string};
type HistoricalClient = {id:string;name:string};

/** Explicit references only. A matching name never creates or changes a relationship. */
export function projectClientResolver(canonical:readonly CanonicalClient[],historical:readonly HistoricalClient[]){
 const current=new Map(canonical.map(client=>[client.id,client.legal_name]));
 const previous=new Map(historical.map(client=>[client.id,client.name]));
 return (project:ProjectClient)=>{
  if(project.client_organization_id)return current.get(String(project.client_organization_id))??'Client Commerce non accessible';
  if(project.client_id)return previous.get(String(project.client_id))??String(project.client_name||'Client historique non accessible');
  return String(project.client_name||'Interne / autonome');
 };
}

/** Namespaced filter keys keep different catalogues distinct, even if UUIDs collide. */
export function projectClientFilterKey(project:ProjectClient){
 return project.client_organization_id?`commerce:${project.client_organization_id}`:project.client_id?`historique:${project.client_id}`:'';
}
export function projectClientFilterOptions(canonical:readonly CanonicalClient[],historical:readonly HistoricalClient[]){
 return [...canonical.map(client=>({id:`commerce:${client.id}`,name:client.legal_name})),...historical.map(client=>({id:`historique:${client.id}`,name:`${client.name} · référence historique`}))];
}
