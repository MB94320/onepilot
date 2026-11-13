import {checkCommerceClone} from "./p6one-demo360-commerce-clone.mjs";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";

const bank="p6one_demo360_v25";
const auth=bank+"_restore_identity_auth";
const rest=bank+"_restore_identity_rest";
const authImage="sha256:b252efb680be37d4a8bf77c210cf0439c19b63a4b51929233a65dd101d25bdab";
const restImage="sha256:54000f24847d01a2c2302e0041cf0618b875c57fb48507d743cfa9aaa50bf43c";
const actorId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tenants=[
  {id:"3c498290-c7a4-4605-b3b5-0c0d04f253a1",slug:"demo360-a",name:"NOVA DEMO 360",role:"member",email:"p6one-v253-reader@example.test"},
  {id:"3c498290-c7a4-4605-b3b5-0c0d04f253b1",slug:"demo360-b",name:"Équinoxe DEMO 360",role:"admin",email:"p6one-v253-admin@example.test"},
];

function service(run,name,image,scratch,env) {
  return run(["run","-d","--rm","--pull","never","--name",name,"--network","container:"+scratch,
    "--label","p6one.demo.target="+bank,"--label","p6one.demo.purpose=restore-verification",
    ...Object.keys(env).flatMap(key=>["-e",key]),image],
    {env:{...process.env,...env}}).trim();
}

function http(run,scratch,port,path,{method="GET",payload,token,prefer}={}) {
  const config=["silent","globoff","max-time = 4",'write-out = "\\n%{http_code}"',
    "url = "+JSON.stringify("http://127.0.0.1:"+port+path),"request = "+JSON.stringify(method)];
  if(payload!==undefined){
    config.push('header = "content-type: application/json"');
    config.push("data-binary = "+JSON.stringify(JSON.stringify(payload)));
  }
  if(prefer)config.push("header = "+JSON.stringify("prefer: "+prefer));
  if(token)config.push("header = "+JSON.stringify("authorization: Bearer "+token));
  const response=run(["exec","-i",scratch,"curl","--disable","--config","-"],{input:config.join("\n")+"\n"});
  const end=response.trimEnd().lastIndexOf("\n");
  const status=Number(response.trimEnd().slice(end+1));
  const body=response.slice(0,end).trim();
  let data;
  try{data=JSON.parse(body);}catch{data=null;}
  return {status,data};
}

async function wait(call) {
  for(let attempt=0;attempt<20;attempt++){
    try{if(call().status===200)return;}catch{}
    await new Promise(resolve=>setTimeout(resolve,350));
  }
  throw Error("Le service d’identité du clone ne répond pas.");
}

function requireResponse(response,label) {
  if(response.status<200||response.status>=300||!response.data) {
    const code=String(response.data?.error_code??response.data?.code??"").match(/^[a-zA-Z0-9_]{1,80}$/)?.[0]??"";
    throw Error(label+" HTTP "+response.status+(code?" "+code:""));
  }
  return response.data;
}

export async function checkIdentityClone(scratch,{run,psql,commerce=false,commerceV1=false,finance=false}) {
  const guard=psql(scratch,bank,
    "SELECT current_database()='p6one_demo360_v25' AND NOT EXISTS(SELECT FROM auth.users) AND NOT EXISTS(SELECT FROM public.organizations) AND has_column_privilege('authenticated','public.organizations','id','SELECT')");
  if(guard!=="t")throw Error("Le clone de recette doit être vierge et inclure le contexte V25.3.");
  const secret=randomBytes(48).toString("hex");
  const authBase={GOTRUE_API_HOST:"127.0.0.1",GOTRUE_API_PORT:"56731",API_EXTERNAL_URL:"http://127.0.0.1:56731",
    GOTRUE_SITE_URL:"http://127.0.0.1:3004",GOTRUE_DB_DRIVER:"postgres",GOTRUE_DB_NAMESPACE:"auth",
    GOTRUE_DB_DATABASE_URL:"postgres://supabase_auth_admin@127.0.0.1:5432/"+bank+"?search_path=auth",
    GOTRUE_DISABLE_SIGNUP:"false",GOTRUE_EXTERNAL_EMAIL_ENABLED:"true",GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED:"false",
    GOTRUE_MAILER_AUTOCONFIRM:"true",GOTRUE_JWT_SECRET:secret,GOTRUE_JWT_AUD:"authenticated",GOTRUE_JWT_DEFAULT_GROUP_NAME:"authenticated",
    GOTRUE_JWT_EXP:"360",GOTRUE_LOG_LEVEL:"error"};
  const restBase={PGRST_DB_URI:"postgresql://authenticator@127.0.0.1:5432/"+bank,PGRST_DB_SCHEMAS:"public",
    PGRST_DB_ANON_ROLE:"anon",PGRST_OPENAPI_MODE:"disabled",PGRST_SERVER_HOST:"127.0.0.1",PGRST_SERVER_PORT:"56734",
    PGRST_ADMIN_SERVER_HOST:"127.0.0.1",PGRST_ADMIN_SERVER_PORT:"56735",PGRST_JWT_SECRET:secret,
    PGRST_JWT_AUD:"authenticated",PGRST_LOG_LEVEL:"crit"};
  const services=[];
  try{
    services.push(service(run,auth,authImage,scratch,authBase));
    services.push(service(run,rest,restImage,scratch,restBase));
    await Promise.all([wait(()=>http(run,scratch,56731,"/health")),wait(()=>http(run,scratch,56735,"/ready"))]);

    const actors=[];
    const roster=commerce?[...tenants,{...tenants[1],role:"manager",email:"p6one-v254-manager@example.test"}]:tenants;
    for(const tenant of roster){
      const credentials={email:tenant.email,password:randomBytes(24).toString("base64url")};
      requireResponse(http(run,scratch,56731,"/signup",{method:"POST",payload:credentials}),"Création synthétique GoTrue");
      const session=requireResponse(http(run,scratch,56731,"/token?grant_type=password",{method:"POST",payload:credentials}),"Connexion synthétique GoTrue");
      if(!actorId.test(session.user?.id??"")||typeof session.access_token!=="string")throw Error("Session synthétique GoTrue incomplète.");
      actors.push({...tenant,user:session.user.id,token:session.access_token});
    }
    psql(scratch,bank,["BEGIN;",...actors.flatMap(({id,slug,name,role,email,user},index)=>[
      ...(index<2?["INSERT INTO public.organizations(id,name,slug,type) VALUES ('"+id+"','"+name+"','"+slug+"','company');"]:[]),
      "INSERT INTO public.organization_members(organization_id,user_id,role,status) VALUES ('"+id+"','"+user+"','"+role+"','active');",
      "INSERT INTO public.profiles(id,email,full_name) VALUES ('"+user+"','"+email+"','Acteur de recette DEMO');",
    ]),
      "INSERT INTO public.platform_plans(id,code,name,status,created_by) VALUES ('3c498290-c7a4-4605-b3b5-0c0d04f253c1','demo-clone-context','Offre synthétique de recette','active','"+actors[1].user+"');",
      "INSERT INTO public.platform_plan_versions(id,plan_id,version,included_seats,created_by) VALUES ('3c498290-c7a4-4605-b3b5-0c0d04f253c2','3c498290-c7a4-4605-b3b5-0c0d04f253c1',3,2,'"+actors[1].user+"');",
      "INSERT INTO public.canonical_plan_entitlements(plan_version_id,entitlement_key) VALUES ('3c498290-c7a4-4605-b3b5-0c0d04f253c2','module.projects');",
      ...(commerce?[ "INSERT INTO public.canonical_plan_entitlements(plan_version_id,entitlement_key) VALUES ('3c498290-c7a4-4605-b3b5-0c0d04f253c2','module.commerce');", "INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,effect,reason,created_by) VALUES ('"+actors[0].id+"','"+actors[0].user+"','commerce','WRITE','tenant','deny','Recette Reader du clone','"+actors[1].user+"');" ]:[]),
      ...(finance?["INSERT INTO public.canonical_plan_entitlements(plan_version_id,entitlement_key) VALUES ('3c498290-c7a4-4605-b3b5-0c0d04f253c2','module.finance');"]:[]),
      ...actors.slice(0,2).map(actor=>"INSERT INTO public.platform_subscriptions(organization_id,plan_version_id,reason,created_by) VALUES ('"+actor.id+"','3c498290-c7a4-4605-b3b5-0c0d04f253c2','Recette du clone jetable','"+actors[1].user+"');"),
      "INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,effect,reason,created_by) VALUES ('"+actors[0].id+"','"+actors[0].user+"','projects','WRITE','tenant','deny','Recette Reader du clone','"+actors[1].user+"');",
      "COMMIT;",
    ].join("\n"));

    const calls=(path,options)=>http(run,scratch,56734,path,options);
    if(commerce)return {normalGoTrueSessions:actors.length,temporaryTenants:2,...checkCommerceClone({actors,calls,psql,scratch,bank,requireResponse,commerceV1,finance})};
    let passed=0;
    for(const self of actors){
      const other=actors.find(row=>row.id!==self.id);
      const session={token:self.token};
      const check=(path,expected)=>{assert.deepEqual(requireResponse(calls(path,session),"Lecture du clone"),expected);passed++;};
      check("/organizations?select=slug",[{slug:self.slug}]);
      check("/organizations?select=id&slug=eq."+other.slug,[]);
      check("/organization_members?select=role&organization_id=eq."+self.id,[{role:self.role}]);
      check("/organization_members?select=organization_id&user_id=eq."+other.user,[]);
      check("/profiles?select=id&id=eq."+other.user,[]);
      assert.ok([401,403].includes(calls("/organizations?id=eq."+other.id,{...session,method:"PATCH",payload:{name:"doit rester refusé"}}).status));
      passed++;
      const checkAuthority=(id,permission,expected)=>{
        const result=calls("/rpc/p6one_authorize",{...session,method:"POST",payload:{
          p_organization_id:id,p_module_key:"projects",p_permission_key:permission,
        }});
        assert.equal(result.status,200);assert.equal(result.data,expected);
        passed++;
      };
      for(const permission of ["READ","WRITE","VALIDATE","APPROVE","SHARE","ADMIN","EXPORT"]){
        checkAuthority(other.id,permission,false);
        checkAuthority(self.id,permission,permission==="READ"||(self.role==="admin"&&["WRITE","VALIDATE","SHARE","ADMIN"].includes(permission)));
      }
    }
    assert.ok([401,403,404].includes(calls("/organizations?select=id").status));
    return {normalGoTrueSessions:2,checks:passed+1,scope:"CONTEXT_API_ONLY",temporaryTenants:2};
  }finally{
    for(const id of services.reverse())run(["stop","--time","5",id]);
  }
}
