import {checkFinanceClone} from "./p6one-demo360-finance-clone.mjs";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";

export function checkCommerceClone({actors,calls,psql,scratch,bank,requireResponse,commerceV1=false,finance=false}) {
  const [reader,writer,approver]=actors;
  let checks=0;
  let financeReceipt=null;
  const allowed=(response,label)=>{const data=requireResponse(response,label);checks++;return data;};
  const denied=(response,label)=>{if(![401,403,404].includes(response.status))throw Error(label+" HTTP "+response.status);checks++;};
  const rpc=(name,payload,actor)=>calls("/rpc/"+name,{method:"POST",payload,token:actor?.token});
  const read=(actor,tenant=actor.id,module="commerce")=>rpc("p6_business_read",{p_tenant:tenant,p_module:module,p_offset:0},actor);
  const request=(operation,body,target=null,key=randomUUID(),tenant=writer.id)=>({
    p_tenant:tenant,p_operation:operation,p_request:key,p_target:target,p_payload:body,p_reason:"Recette DEMO Commerce V25.4",
  });
  const command=(actor,payload)=>rpc("p6_business_command",payload,actor);

  const start=allowed(read(writer),"Registre Commerce");
  assert.equal(start.total,0);
  denied(read(writer,reader.id),"Lecture intertenant B vers A");
  denied(read(reader,writer.id),"Lecture intertenant A vers B");
  denied(rpc("p6_business_read",{p_tenant:writer.id,p_module:"commerce",p_offset:0}),"Lecture anonyme");
  denied(command(reader,request("CREATE_ORGANIZATION",{legalName:"Client à refuser",roles:["client"],address:{}},null,randomUUID(),reader.id)),"Écriture Reader");
  denied(command(writer,request("CREATE_ORGANIZATION",{legalName:"Client à refuser",roles:["client"],address:{}},null,randomUUID(),reader.id)),"Écriture intertenant");

  const clientRequest=request("CREATE_ORGANIZATION",{legalName:"Client synthétique Commerce",roles:["client"],address:{}});
  const client=allowed(command(writer,clientRequest),"Création client");
  assert.deepEqual(allowed(command(writer,clientRequest),"Rejeu idempotent"),client);
  const contact=allowed(command(writer,request("CREATE_CONTACT",{displayName:"Contact synthétique",organizationId:client.id})),"Création contact");
  assert.ok(contact.id);
  const opportunity=allowed(command(writer,request("CREATE_OPPORTUNITY",{
    title:"Opportunité synthétique liée",clientId:client.id,probability:60,amount:12500,estimatedCost:7400,currency:"EUR",
  })),"Création opportunité");
  const model=allowed(read(writer),"Relecture de l’opportunité");
  assert.equal(model.total,1);
  assert.equal(model.rows[0].id,opportunity.id);
  assert.equal(model.rows[0].third_party_id,client.id);
  assert.equal(Number(model.rows[0].amount),12500);
  assert.equal(model.thirdParties.length,1);
  const template=model.templates.find(row=>row.kind==="QUALIFICATION");
  assert.ok(template?.criteria?.length);
  const gate=allowed(command(writer,request("START_GATE",{templateId:template.id,targetType:"opportunity"},opportunity.id)),"Démarrage qualification");
  const answers=template.criteria.map(row=>({key:row.key,result:"OK",evidence:"Preuve synthétique"}));
  allowed(command(writer,request("SAVE_GATE",{answers},gate.id)),"Enregistrement qualification");
  const decision=request("DECIDE_GATE",{decision:"GO"},gate.id);
  denied(command(writer,decision),"Approbation Writer");
  allowed(command(approver,decision),"Approbation par le Manager");
  const reviewed=allowed(read(writer),"Relecture de la décision");
  assert.equal(reviewed.reviews.find(row=>row.id===gate.id)?.decision,"GO");
  assert.equal(allowed(read(reader),"Registre du tenant A").total,0);

  const quote=allowed(command(writer,request("CREATE_COMMERCIAL_DOCUMENT",{
    type:"quote",title:"Devis synthétique",clientId:client.id,opportunityId:opportunity.id,issuedOn:"2026-11-01",validUntil:"2099-12-31",amount:12500,
  })),"Création devis");
  const costing=allowed(rpc("p6_costing_detail",{p_tenant:writer.id,p_quote:quote.id,p_offset:0},writer),"Lecture du devis");
  assert.equal(costing.quote.opportunity_id,opportunity.id);
  denied(rpc("p6_costing_detail",{p_tenant:reader.id,p_quote:quote.id,p_offset:0},reader),"Lecture d’un devis hors tenant");
  denied(calls("/commercial_opportunities?select=estimated_revenue",{token:writer.token}),"Colonne hors projection Commerce");
  if(commerceV1){
    assert.equal(model.avvV1,true);assert.equal(model.ptfV1,true);
    const avv=allowed(rpc("p6_avv_detail",{p_tenant:writer.id,p_opportunity:opportunity.id},writer),"Lecture avant-vente");
    assert.equal(avv.opportunity.id,opportunity.id);
    const requirement=allowed(rpc("p6_avv_command",request("SAVE_AVV_REQUIREMENT",{
      title:"Exigence de recette",acceptanceCriteria:"Livrable contrôlé",sourceReference:"Appel d’offre synthétique",
    },opportunity.id),writer),"Création exigence avant-vente");
    const reread=allowed(rpc("p6_avv_detail",{p_tenant:writer.id,p_opportunity:opportunity.id},writer),"Relecture exigence");
    assert.ok(reread.requirements.some(row=>row.id===requirement.id));
    denied(rpc("p6_avv_detail",{p_tenant:reader.id,p_opportunity:opportunity.id},reader),"Avant-vente intertenant");
    const ptf=allowed(rpc("p6_ptf_command",request("CREATE_PTF",{},quote.id),writer),"Création PTF");
    const ptfRead=allowed(rpc("p6_ptf_detail",{p_tenant:writer.id,p_quote:quote.id,p_offset:0},writer),"Relecture PTF");
    assert.equal(ptfRead.currentIdentity.quoteId,quote.id);
    assert.ok(ptfRead.versions.some(row=>row.id===ptf.id));
    denied(rpc("p6_ptf_detail",{p_tenant:reader.id,p_quote:quote.id,p_offset:0},reader),"PTF intertenant");
    const order=allowed(command(writer,request("CREATE_COMMERCIAL_DOCUMENT",{
      type:"order",title:"Commande synthétique",clientId:client.id,opportunityId:opportunity.id,issuedOn:"2026-11-02",amount:12500,
    })),"Création commande");
    const orderRead=allowed(rpc("p6_order_detail",{p_tenant:writer.id,p_order:order.id,p_offset:0},writer),"Relecture commande");
    assert.equal(orderRead.order.opportunity_id,opportunity.id);
    assert.equal(Number(orderRead.order.amount),12500);
    denied(rpc("p6_order_detail",{p_tenant:reader.id,p_order:order.id,p_offset:0},reader),"Commande intertenant");
    const handover=command(writer,request("CONVERT_OPPORTUNITY",{},opportunity.id));
    assert.equal(handover.status,400);assert.match(handover.data?.message??"",/AVV_NOT_READY|HANDOVER_NOT_READY/);checks++;
    const lostPayload={outcome:"lost",outcomeDetails:{lossReason:"Décision client synthétique"}};
    const engaged=command(approver,request("UPDATE_OPPORTUNITY",lostPayload,opportunity.id));
    assert.equal(engaged.status,400);assert.equal(engaged.data?.message,"ENGAGED_OPPORTUNITY_CANNOT_BE_LOST");checks++;
    const alternate=allowed(command(writer,request("CREATE_OPPORTUNITY",{
      title:"Opportunité synthétique non engagée",clientId:client.id,probability:15,amount:4100,currency:"EUR",
    })),"Création opportunité sans commande");
    const lost=request("UPDATE_OPPORTUNITY",lostPayload,alternate.id);
    denied(command(writer,lost),"Issue commerciale sans APPROVE");
    allowed(command(approver,lost),"Issue commerciale approuvée");
    const closed=allowed(read(writer),"Relecture issue commerciale");
    assert.equal(closed.rows.find(row=>row.id===alternate.id)?.outcome,"lost");
    assert.deepEqual(allowed(calls("/commercial_opportunities?select=id",{token:reader.token}),"RLS du registre direct"),[]);
    const project=allowed(command(writer,request("CREATE_PROJECT",{title:"Projet synthétique autorisé",origin:"INTERNAL",currency:"EUR"})),"Création projet");
    const excluded=allowed(command(writer,request("CREATE_PROJECT",{title:"Projet synthétique sans périmètre",origin:"INTERNAL",currency:"EUR"})),"Création projet hors périmètre");
    assert.match(project.id,/^[0-9a-f-]{36}$/i);
    psql(scratch,bank,"INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,reason,created_by) VALUES ('"+writer.id+"','"+writer.user+"','projects','READ','project','"+project.id+"','allow','Périmètre Projet clone','"+approver.user+"');");
    const projects=allowed(read(writer,writer.id,"projects"),"Portefeuille au périmètre Projet");
    assert.equal(projects.total,1);assert.deepEqual(projects.rows.map(row=>row.id),[project.id]);
    const projectRead=(actor,projectId,tenant=actor.id,name="p6_project_record_detail")=>rpc(name,{p_tenant:tenant,p_project:projectId},actor);
    const detail=allowed(projectRead(writer,project.id),"Lecture Projet 360");
    assert.equal(detail.projectRecordsV1,true);
    allowed(projectRead(writer,project.id,writer.id,"p6_project_requirement_detail"),"Lecture des exigences Projet");
    denied(projectRead(writer,excluded.id),"Projet hors périmètre du même tenant");
    denied(projectRead(reader,project.id,writer.id),"Projet 360 intertenant");
    if(finance)financeReceipt=checkFinanceClone({reader,writer,approver,project,calls,psql,scratch,bank,requireResponse});
  }

  const audit=JSON.parse(psql(scratch,bank,[
    "SELECT json_build_object('clientCount',(SELECT count(*) FROM public.external_organizations WHERE organization_id='"+writer.id+"'::uuid),",
    "'decisions',(SELECT count(*) FROM public.canonical_audit_events WHERE organization_id='"+writer.id+"'::uuid AND action_key='DECIDE_GATE' AND actor_user_id='"+approver.user+"'::uuid),",
    "'opportunities',(SELECT count(*) FROM public.commercial_opportunities WHERE organization_id='"+writer.id+"'::uuid),",
    "'foreignRows',(SELECT count(*) FROM public.commercial_opportunities WHERE organization_id='"+reader.id+"'::uuid));",
  ].join("\n")));
  assert.deepEqual(audit,{clientCount:1,decisions:1,opportunities:commerceV1?2:1,foreignRows:0});
  checks++;
  return {checks,finance:financeReceipt,scope:commerceV1?"LOT6B_V1_THROUGH_PTF_PDF":"LOT6B_CORE",verified:["client","contact","opportunity","qualification","quote",...(commerceV1?["avv","ptf","order","outcome","handover-denied","project-scope"]:[])],immutableAuditRecorded:true};
}
