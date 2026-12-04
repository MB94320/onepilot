import assert from "node:assert/strict";
import test from "node:test";

process.env.P6ONE_QA_BROWSER_ORIGIN="https://demo.p6one.com";
const {nexaReaderPasswordInput,nexaReaderSecurityPath,submitNexaReaderPassword}=await import("../../scripts/admin-qa-synthetic-browser.mjs");
const login="https://demo.p6one.com/login?next="+encodeURIComponent(nexaReaderSecurityPath);
const password="synthetic-test-input-only";
const token="https://rstazhtzkfftspusooqc.supabase.co/auth/v1/token?grant_type=password";

test("the NEXA handoff accepts one password string and no factor or credential bundle",()=>{
 assert.equal(nexaReaderPasswordInput(JSON.stringify(password)),password);
 for(const input of ["",'"short"',JSON.stringify({password,totp:"fixture"}),JSON.stringify(password+"\n")])
  assert.throws(()=>nexaReaderPasswordInput(input),{message:"Invalid synthetic password input."});
});

test("the password step submits only the normal login to the exact DEMO token endpoint",async()=>{
 const calls=[];
 let routeHandler;
 const page={
  url:()=>login,
  route:async(pattern,handler)=>{assert.equal(pattern,"**/*");routeHandler=handler;},
  unroute:async(pattern,handler)=>{assert.equal(pattern,"**/*");assert.equal(handler,routeHandler);calls.push("unroute");},
  waitForLoadState:async()=>{},
  waitForResponse:async matches=>{
   const response={url:()=>token,request:()=>({method:()=>"POST"}),ok:()=>true};
   assert.equal(matches(response),true);
   return response;
  },
  locator:selector=>({
   fill:async value=>{
    assert.ok(["#login-email","#login-password[type=password]"].includes(selector));
    assert.equal(value,selector==="#login-email"?"nexa-conseil.reader@demo360.example.test":password);
    calls.push(selector);
   },
   click:async()=>{
    assert.equal(selector,"form button[type=submit]");
    calls.push("submit");
    const request=(method,url)=>routeHandler({request:()=>({method:()=>method,url:()=>url}),continue:()=>"allow",abort:()=>"deny"});
    assert.equal(request("POST","https://other.invalid/auth/v1/token?grant_type=password"),"deny");
    assert.equal(request("POST","https://rstazhtzkfftspusooqc.supabase.co/auth/v1/factors"),"deny");
    assert.equal(request("GET",login),"allow");
    assert.equal(request("POST",token),"allow");
    assert.equal(request("POST",token),"deny");
   },
  }),
 };
 await assert.rejects(submitNexaReaderPassword({...page,url:()=>"https://demo.p6one.com/login"},password),/exact NEXA reader login/);
 assert.deepEqual(calls,[]);
 await submitNexaReaderPassword(page,password);
 assert.deepEqual(calls,["#login-email","#login-password[type=password]","submit","unroute"]);
});
