const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function canonicalDate(value:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const date=new Date(value+'T00:00:00Z');
 return Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==value?null:value;
}

/** Open Project 360 Finance on the exact period represented by a valuation row. */
export function financeValuationProjectHref(orgId:string,projectId:string,periodStart:string,periodEnd:string):string|null{
 const organization=orgId.trim(),project=projectId.trim().toLowerCase();
 const from=canonicalDate(periodStart),to=canonicalDate(periodEnd);
 if(!organization||!uuid.test(project)||!from||!to||from>to)return null;
 const query=new URLSearchParams({view:'finance',scopeFrom:from,scopeTo:to});
 return `/${encodeURIComponent(organization)}/projects/${project}?${query.toString()}`;
}
