import {resourceTimeWeekContext} from './resourceTimeProjects.ts';

const dateShape=/^\d{4}-\d{2}-\d{2}$/;

export type WeeklyTimeReviewRow={
  id:string;
  organizationId:string;
  resourceId:string;
  date:string;
  project?:string|null;
  hours:number|null;
  status?:string|null;
};

/** This projection narrows an already authorized register. URL values select only live rows and roster entries. */
export function resourceWeeklyTimeReview(
  rows:readonly WeeklyTimeReviewRow[],
  resources:readonly {id:string}[],
  organizationId:string,
  requestedResource:string,
  requestedDate:string,
  today:string,
){
  const authorizedIds=new Set(resources.map(resource=>resource.id));
  const eligible=rows.filter(row=>row.organizationId===organizationId&&authorizedIds.has(row.resourceId)&&resourceTimeWeekContext(row.date,''));
  const resourceId=requestedResource
    ?(authorizedIds.has(requestedResource)?requestedResource:'')
    :resources.length===1?resources[0].id:'';
  const recorded=resourceId?eligible.filter(row=>row.resourceId===resourceId):[];
  const latest=recorded.reduce((last,row)=>row.date>last?row.date:last,'');
  for(const date of [requestedDate,latest,today]){
    const from=resourceTimeWeekContext(date,'');
    if(!dateShape.test(from))continue;
    const end=new Date(from+'T12:00:00Z');
    end.setUTCDate(end.getUTCDate()+6);
    const to=end.toISOString().slice(0,10);
    if(dateShape.test(to))return {resourceId,from,to,rows:recorded.filter(row=>row.date>=from&&row.date<=to).sort((a,b)=>a.date.localeCompare(b.date))};
  }
  return {resourceId,from:'',to:'',rows:[]};
}
