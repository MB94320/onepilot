import {createHmac} from "node:crypto";

const privateOrigin="https://p6one-qa.test:8443";
const publicOrigin="https://demo.p6one.com";
export const origin=process.env.P6ONE_QA_BROWSER_ORIGIN??privateOrigin;
if(origin!==privateOrigin&&origin!==publicOrigin)throw new Error("Unapproved P6ONE QA browser origin.");
export const browserArgs=origin===privateOrigin
 ? ["--host-resolver-rules=MAP p6one-qa.test 127.0.0.1","--no-proxy-server","--disable-sync"]
 : ["--disable-sync"];

export function qaBrowserUrl(path){
 if(typeof path!=="string"||!path.startsWith("/")||path.startsWith("//")||/[\\\p{Cc}]/u.test(path))
  throw new Error("Unapproved P6ONE QA browser destination.");
 const target=new URL(path,origin);
 if(target.origin!==origin)throw new Error("Unapproved P6ONE QA browser destination.");
 return target;
}

export const nexaReaderSecurityPath="/profile?profile_section=security";
const nexaPasswordTokenUrl="https://rstazhtzkfftspusooqc.supabase.co/auth/v1/token?grant_type=password";

export function nexaReaderPasswordInput(input){
 let password;
 try{password=JSON.parse(input.replace(/^\uFEFF/,""));}catch{}
 if(typeof password!=="string"||password.length<16||password.length>1024||/\p{Cc}/u.test(password))
  throw new Error("Invalid synthetic password input.");
 return password;
}

export async function submitNexaReaderPassword(page,password){
 const next=encodeURIComponent(nexaReaderSecurityPath);
 const login=`${publicOrigin}/login?next=${next}`;
 if(origin!==publicOrigin||page.url()!==login)throw new Error("Expected the exact NEXA reader login on the public QA origin.");
 let sent=false;
 const sendOnce=route=>{
  const request=route.request();
  if(["GET","HEAD","OPTIONS"].includes(request.method()))return route.continue();
  if(sent||request.method()!=="POST"||request.url()!==nexaPasswordTokenUrl)return route.abort();
  sent=true;
  return route.continue();
 };
 await page.route("**/*",sendOnce);
 try{
  await page.waitForLoadState("networkidle",{timeout:15000});
  if(page.url()!==login)throw Error();
  await page.locator("#login-email").fill("nexa-conseil.reader@demo360.example.test");
  await page.locator("#login-password[type=password]").fill(password);
  if(page.url()!==login)throw Error();
  const [response]=await Promise.all([
   page.waitForResponse(item=>item.url()===nexaPasswordTokenUrl&&item.request().method()==="POST",{timeout:20000}),
   page.locator("form button[type=submit]").click(),
  ]);
  if(!response.ok())throw Error();
 }catch{throw new Error("The ordinary NEXA reader login step did not complete.");}
 finally{await page.unroute("**/*",sendOnce);}
}

export async function assertQaBuild(page,expected) {
 if(origin===publicOrigin){
  if(!/^[a-f0-9]{40}$/.test(expected))throw new Error("The public recipe requires the full expected Git commit.");
  // An authenticated request to /login redirects. Verify the deployment without reusing the actor's cookies.
  const probeContext=await page.context().browser().newContext();
  try{
   const response=await probeContext.request.head(origin+"/login",{maxRedirects:0,timeout:10000});
   if(response.status()!==200||response.headers()["x-p6one-release"]!==expected)throw new Error("The public origin is serving a different Git commit.");
  }finally{
   await probeContext.close();
  }
  return;
 }
 const status=await page.evaluate(async path=>(await fetch(path,{cache:"no-store"})).status,"/_next/static/"+expected+"/_buildManifest.js");
 if(status!==200)throw new Error("The private origin is serving a different build.");
}

function syntheticTotp(secret){
 const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
 const bits=[...secret.replace(/=+$/,"")].map(character=>alphabet.indexOf(character).toString(2).padStart(5,"0")).join("");
 const key=Buffer.from(bits.match(/.{8}/g).map(byte=>parseInt(byte,2)));
 const counter=Buffer.alloc(8);
 counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const hash=createHmac("sha1",key).update(counter).digest();
 return ((hash.readUInt32BE(hash.at(-1)&15)&0x7fffffff)%1000000).toString().padStart(6,"0");
}

export async function signInSynthetic(page,email,credential,{destination="/profile",alreadyAtLogin=false}={}){
 const target=qaBrowserUrl(destination);
 let stage="login";
 try{
  if(!alreadyAtLogin)await page.goto(qaBrowserUrl("/login?next="+encodeURIComponent(destination)).href,{waitUntil:"domcontentloaded"});
  const loginUrl=new URL(page.url());
  if(loginUrl.origin!==origin||loginUrl.pathname!=="/login"||loginUrl.searchParams.get("next")!==destination)throw Error();
  await page.waitForLoadState("networkidle",{timeout:15000});
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(credential.password);
  await page.locator("form button[type=submit]").click();
  stage="mfa";
  const mfa=page.locator("#login-mfa");
  const signInError=page.locator("#login-error");
  await mfa.or(signInError).first().waitFor({timeout:20000});
  if(await signInError.isVisible()){stage="password rejected by UI";throw Error();}
  if(new URL(page.url()).origin!==origin)throw Error();
  const remaining=30000-Date.now()%30000;
  if(remaining<4000)await new Promise(resolve=>setTimeout(resolve,remaining+300));
  await page.locator("#login-mfa").fill(syntheticTotp(credential.totp));
  await page.locator("form button[type=submit]").click();
  stage="destination";
  await page.waitForURL(url=>url.href===target.href,{timeout:20000});
 }catch{throw new Error("Synthetic sign-in failed at "+stage);}
}
