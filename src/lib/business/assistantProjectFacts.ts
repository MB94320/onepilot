type DataRecord=Record<string,unknown>;
const record=(value:unknown):DataRecord|null=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as DataRecord:null;
const nonempty=(value:unknown):value is string=>typeof value==='string'&&value.trim().length>0;
const count=(value:unknown)=>Array.isArray(value)&&value.every(row=>nonempty(record(row)?.id))?value.length:null;

const projectIdPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function assistantProjectId(value:string) {
 return projectIdPattern.test(value)?value.toLowerCase():null;
}

export function assistantProjectReference(value:string|null) {
 const reference=value?.trim();
 return reference&&/^[0-9a-z][0-9a-z._-]{0,79}$/i.test(reference)?reference:null;
}

/** Restore only a user-confirmed reference. The caller still performs a fresh read. */
export function assistantRequestedProject(confirmed:string, savedReference:string, currentReference:string) {
 const saved=assistantProjectReference(savedReference);
 return confirmed==='open'&&saved&&saved===assistantProjectReference(currentReference)?saved:null;
}

/** Allowlisted, factual read model. Never disclose snapshots, people, or draft contents. */
export function assistantProjectFacts(detail:unknown,expected:{id:string;code:string},qualityReadable:boolean) {
 const data=record(detail),snapshot=record(data?.currentSnapshot),project=record(snapshot?.project);
 if(data?.projectRecordsV1!==true||project?.id!==expected.id||project.code!==expected.code||!nonempty(project.name)){
  throw Error('ASSISTANT_PROJECT_PROJECTION_INCOMPATIBLE');
 }
 return {
  projectId:expected.id,code:expected.code,name:project.name,
  startDate:nonempty(project.startDate)?project.startDate:null,endDate:nonempty(project.endDate)?project.endDate:null,
  tasks:count(snapshot?.tasks),
  risks:qualityReadable?count(snapshot?.risks):null,
  actions:qualityReadable?count(data.actions):null,
  qualityReadable,coverage:"dossier" as const,
 };
}
/** Basic facts already readable from the project directory in the active tenant. */
export function assistantProjectDirectoryFacts(project:{id:string;code:string;name:string;start_date:string|null;end_date:string|null},qualityReadable:boolean) {
 return {projectId:project.id,code:project.code,name:project.name,startDate:project.start_date,endDate:project.end_date,
  tasks:null,risks:null,actions:null,qualityReadable,coverage:"directory" as const};
}
export type AssistantProjectFacts=ReturnType<typeof assistantProjectFacts>|ReturnType<typeof assistantProjectDirectoryFacts>;

/** Preserve missing source coverage in portfolio totals. */
export function assistantPortfolioEvidence(projects: readonly AssistantProjectFacts[]) {
 if (new Set(projects.map(project=>project.projectId)).size!==projects.length) return null;
 const metrics=['tasks','risks','actions'] as const;
 const total=(metric:(typeof metrics)[number])=>projects.every(project=>project[metric]!==null)
  ?projects.reduce((sum,project)=>sum+project[metric]!,0):null;
 return {
  projects,
  totals:{tasks:total('tasks'),risks:total('risks'),actions:total('actions')},
  sources:projects.map(project=>({
   projectId:project.projectId,code:project.code,coverage:project.coverage,
   measured:metrics.filter(metric=>project[metric]!==null),
  })),
 };
}
