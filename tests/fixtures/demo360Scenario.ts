/** Synthetic, test-only projections for the existing DEMO 360 plan. */
const period = '2026-11-01';
const checkpoint = '2026-11-30';

const specifications = [
  {key:'AST',slug:'asteria-industries',region:'84',pipeline:240000,probability:65,production:60000,costs:45000,purchases:30000,invoice:50000,payment:30000,target:80},
  {key:'NEX',slug:'nexa-conseil',region:'11',pipeline:84000,probability:75,production:21000,costs:12600,purchases:4200,invoice:18000,payment:9000,target:75},
  {key:'ORI',slug:'orion-freelance',region:'93',pipeline:36000,probability:80,production:9000,costs:4500,purchases:0,invoice:8000,payment:8000,target:100},
] as const;

export const demo360Scenarios = specifications.map((s,index)=>{
  const id = (suffix:number) => `d3600000-0000-4000-800${index+1}-${String(suffix).padStart(12,'0')}`;
  const organization_id = id(0);
  const record = (suffix:number, kind:string) => ({id:id(suffix),organization_id,code:`R14-QA-${s.key}-01-${kind}`});
  const client = {...record(1,'CLIENT'),legal_name:`Client synthétique ${s.key}`,roles:['client'],status:'active',address:{country_code:'FR',region:s.region}};
  const contact = {...record(2,'CONTACT'),external_organization_id:client.id};
  const opportunity = {...record(3,'OPP'),title:`Opportunité synthétique ${s.key}`,third_party_id:client.id,contact_id:contact.id,
    stage:'qualification', status:'active', created_at:period, target_date:checkpoint, currency:'EUR',estimated_revenue:s.pipeline,probability_percent:s.probability};
  const quote = {...record(4,'QUOTE'),opportunity_id:opportunity.id,third_party_id:client.id,amount:s.pipeline,currency:'EUR'};
  const order = {...record(5,'ORDER'),opportunity_id:opportunity.id,quote_id:quote.id,third_party_id:client.id};
  const project = {...record(6,'PRJ'),source_order_id:order.id,source_opportunity_id:opportunity.id,budget:s.pipeline};
  const planning = <T extends object>(data:T) => ({...data,project_id:project.id});
  const wbs = planning({...record(7,'WBS'),task_kind:'summary',start_date:period,due_date:checkpoint,status:'active'});
  const task = planning({...record(8,'TASK-01'),parent_task_id:wbs.id,task_kind:'activity',start_date:'2026-11-02',due_date:'2026-11-06',status:'active'});
  const followUp = planning({...record(9,'TASK-02'),parent_task_id:wbs.id,task_kind:'activity',start_date:'2026-11-09',due_date:'2026-11-10',status:'active'});
  const dependency = planning({predecessor_task_id:task.id,successor_task_id:followUp.id,dependency_type:'FS',lag_days:0});
  const milestone = planning({...record(10,'MILESTONE'),task_id:followUp.id,planned_date:'2026-11-10'});
  const deliverable = planning({...record(11,'DELIVERABLE'),milestone_id:milestone.id,task_id:followUp.id});
  const resource = record(12,'EMP');
  const skills = [record(13,'SKILL-01'),record(14,'SKILL-02')].map(row=>({...row,employee_id:resource.id}));
  const need = planning({...record(15,'NEED'),requested_hours:40,start_date:task.start_date,end_date:task.due_date,staffing_status:'partially_staffed'});
  const assignment = planning({...record(16,'ASSIGNMENT'),staffing_need_id:need.id,employee_id:resource.id,hours:24,start_date:need.start_date,end_date:need.end_date,status:'confirmed'});
  const time = [record(17,'TIME-01'),record(18,'TIME-02')].map((row,day)=>planning({...row,assignment_id:assignment.id,employee_id:resource.id,
    worked_on:`2026-11-0${day+2}`,hours:8,status:'approved'}));
  const absence = {...record(19,'ABSENCE'),employee_id:resource.id,start_date:'2026-11-12'};
  const risk = planning({...record(20,'RISK'),deliverable_id:deliverable.id});
  const audit = planning({...record(21,'AUDIT'),risk_id:risk.id,workflow_stage:'in_progress'});
  const nonconformity = planning({...record(22,'NC'),source_entity_type:'audit',source_entity_id:audit.id});
  const action = planning({...record(23,'ACTION'),source_entity_type:'nonconformity',source_entity_id:nonconformity.id,due_date:checkpoint,status:'open'});
  const invoiceRecord = record(25,'INVOICE');
  const financialPeriod = planning({...record(24,'PERIOD'),archived_at:null,period_start:period,production_amount:s.production,actual_cost:s.costs,
    purchase_amount:s.purchases,expense_amount:s.costs-s.purchases,invoiced_amount:s.invoice,collected_amount:s.payment,
    outstanding_amount:s.invoice-s.payment,invoice_reference:invoiceRecord.code,invoice_due_date:checkpoint,
    collection_status:s.payment===s.invoice?'collected':'reminded',currency:'EUR'});
  const invoice = planning({...invoiceRecord,period_id:financialPeriod.id,amount:s.invoice,currency:'EUR',due_date:checkpoint});
  const payment = planning({...record(26,'PAYMENT'),invoice_id:invoice.id,amount:s.payment,currency:invoice.currency,paid_on:checkpoint});
  const document = planning({...record(27,'DOC'),title:`Preuve synthétique ${s.key}`,status:'approved',deliverable_id:deliverable.id,source_action_id:action.id});
  const versions = [record(28,'DOC-V01'),record(29,'DOC-V02')].map((row,version)=>({...row,document_id:document.id,version_number:version+1,status:version?'active':'superseded'}));
  const master = {path:`${organization_id}/${document.id}/${document.code}.pdf`,document_id:document.id,version_id:versions[1].id,mime:'application/pdf'};
  const objective = {...record(30,'GOAL'),title:'Taux d’encaissement',status:'in_progress',owner_name:null,target_date:checkpoint,
    source_module:'projects',source_entity_id:project.id,baseline_value:0,current_value:null,target_value:s.target,improvement_direction:'increase',unit:'%'};
  const measurement = {...record(31,'MEASURE'),objective_id:objective.id,measured_on:checkpoint,measured_value:100*s.payment/s.invoice,target_value:s.target};
  const report = planning({...record(32,'REPORT'),period_start:period,period_end:checkpoint,objective_id:objective.id,finance_period_id:financialPeriod.id,document_id:document.id});
  const records = [client,contact,opportunity,quote,order,project,wbs,task,followUp,milestone,deliverable,resource,...skills,need,assignment,...time,
    absence,risk,audit,nonconformity,action,financialPeriod,invoice,payment,document,...versions,objective,measurement,report];
  return {slug:s.slug,organization_id,records,client,contact,opportunity,quote,order,project,wbs,task,followUp,dependency,milestone,deliverable,resource,
    skills,need,assignment,time,absence,risk,audit,nonconformity,action,financialPeriod,invoice,payment,document,versions,master,objective,measurement,report,
    pulse:{project:project.id,financePeriod:financialPeriod.id,document:document.id,objective:objective.id}};
});
