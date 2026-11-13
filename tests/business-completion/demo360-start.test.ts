import assert from "node:assert/strict";
import test from "node:test";
import {demoNextEnvironment} from "../../scripts/p6one-demo360-start.mjs";
import {routeDemoRequest} from "../../scripts/p6one-demo360-gateway.mjs";

test("the local launcher overrides inherited Founder backend and privileged keys",()=>{
 const env=demoNextEnvironment({
  P6ONE_DEMO_PUBLIC_KEY:"sb_publishable_fixture",
  NEXT_PUBLIC_SUPABASE_URL:"https://founder.example",
  NEXT_PUBLIC_SUPABASE_ANON_KEY:"legacy",
  SUPABASE_SERVICE_ROLE_KEY:"private",
  P6ONE_QA_AUTH_ADMIN_TOKEN:"other",
 });
 assert.equal(env.NEXT_PUBLIC_SUPABASE_URL,"http://127.0.0.1:56730");
 assert.equal(env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN,env.NEXT_PUBLIC_SUPABASE_URL);
 assert.equal(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
 assert.equal(env.SUPABASE_SERVICE_ROLE_KEY,"");
 assert.equal(env.P6ONE_QA_AUTH_ADMIN_TOKEN,"");
 assert.throws(()=>demoNextEnvironment({P6ONE_DEMO_PUBLIC_KEY:"sb_secret_fixture"}));
});

test("the local transport routes only the Auth and Data API of the dedicated bank",()=>{
 assert.equal(routeDemoRequest("/auth/v1/token?grant_type=password","POST"),"http://127.0.0.1:56731/token?grant_type=password");
 assert.equal(routeDemoRequest("/rest/v1/project_audits?select=id","GET"),"http://127.0.0.1:56734/project_audits?select=id");
 assert.equal(routeDemoRequest("/rest/v1/rpc/p6one_authorize","POST"),"http://127.0.0.1:56734/rpc/p6one_authorize");
 for(const target of ["/auth/v1/admin/users","/auth/v1/signup","/auth/v1/../rest/v1/organizations","/auth/v1/%2e%2e/admin",
  "/storage/v1/object","/rest/v1/","//other.example/rest/v1/organizations","https://other.example/rest/v1/organizations"]){
  assert.equal(routeDemoRequest(target,"GET"),null);
 }
 assert.equal(routeDemoRequest("/rest/v1/organizations","TRACE"),null);
});
