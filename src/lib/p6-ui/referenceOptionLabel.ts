/** List labels retain existing codes. Only unresolved homonyms add the existing
 * canonical id; never manufacture a reference code or change a selected id. */
export function referenceOptions(items:readonly {id:string;name:string;code?:string|null}[]){
 const labels=items.map(referenceOptionLabel),counts=new Map<string,number>();
 for(const label of labels)counts.set(label,(counts.get(label)??0)+1);
 return items.map((item,index)=>{
  const label=labels[index];if((counts.get(label)??0)<2)return {id:item.id,label};
  const peers=items.filter((_,peer)=>labels[peer]===label&&peer!==index);
  let length=Math.min(8,item.id.length);
  while(length<item.id.length&&peers.some(peer=>peer.id.slice(0,length)===item.id.slice(0,length)))length++;
  return {id:item.id,label:`${label} · réf. ${item.id.slice(0,length)}`};
 });
}

/** Keep the canonical value/id unchanged; expose the existing reference code for clear choices. */
export function referenceOptionLabel(item:{name:string;code?:string|null}) {
 const name=item.name.trim(),code=item.code?.trim();
 return code&&code!==name?`${name} · ${code}`:name;
}
