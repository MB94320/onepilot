import {projectPlanningTaskId} from './projectDetailNavigation.ts';

function requiredSegment(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${label} is required`);
  return encodeURIComponent(normalized);
}

type PortfolioSearch=Pick<URLSearchParams,'getAll'>;
const portfolioScopeFields={
 view:12,q:120,projectId:36,status:40,clientId:80,managerId:36,priority:40,origin:40,effectiveness:40,
 start:10,end:10,risk:3,critical:3,projectColumnFilters:2200,
 'table.project-portfolio.search':120,'table.project-portfolio.view':12,'table.project-portfolio.filters':2200,
 'table.project-portfolio.sort':120,'table.project-portfolio.direction':4,
} as const;
const portfolioScopeLimit=9000;

function singlePortfolioValue(search:PortfolioSearch,key:string){
 const values=search.getAll(key);
 return values.length===1?values[0]:null;
}

function projectPortfolioScope(search:PortfolioSearch,projectId:string){
 const query=new URLSearchParams();
 for(const [key,limit] of Object.entries(portfolioScopeFields)){
  const value=singlePortfolioValue(search,key);
  if(!value||value.length>limit||/[\u0000-\u001f\u007f]/.test(value))continue;
  if(key==='projectId'&&value!=='all'&&projectPlanningTaskId(value)!==projectId)continue;
  if(key==='view'&&!['pilotage','analyses','alerts'].includes(value))continue;
  if(key==='table.project-portfolio.view'&&!['table','cards'].includes(value))continue;
  if(key==='table.project-portfolio.direction'&&!['asc','desc'].includes(value))continue;
  query.set(key,key==='projectId'&&value!=='all'?projectId:value);
  if(query.toString().length>portfolioScopeLimit)query.delete(key);
 }
 return query;
}

export function projectDetailFromPortfolioHref(orgId:string,projectId:string,search:PortfolioSearch){
 const id=projectPlanningTaskId(projectId);
 if(!id)return null;
 if(!orgId.trim())return null;
 const organization=requiredSegment(orgId,'Organization');
 const query=new URLSearchParams({portfolioSource:id});
 const scope=projectPortfolioScope(search,id).toString();
 if(scope)query.set('portfolioScope',scope);
 return `/${organization}/projects/${id}?${query}`;
}

/** Direct entries retain the project filter. An explicit origin restores the portfolio scope. */
export function projectPortfolioHref(orgId: string, projectId: string, origin?:PortfolioSearch): string {
  const organization = requiredSegment(orgId, "Organization");
  requiredSegment(projectId, "Project");
  const id=projectPlanningTaskId(projectId);
  if(origin&&id&&projectPlanningTaskId(singlePortfolioValue(origin,'portfolioSource'))===id&&origin.getAll('portfolioScope').length<=1){
    const scope=singlePortfolioValue(origin,'portfolioScope')??'';
    if(scope.length<=portfolioScopeLimit){
      const query=projectPortfolioScope(new URLSearchParams(scope),id).toString();
      return `/${organization}/projects${query?'?'+query:''}`;
    }
  }
  const query = new URLSearchParams({ projectId: projectId.trim() });
  return `/${organization}/projects?${query.toString()}`;
}
