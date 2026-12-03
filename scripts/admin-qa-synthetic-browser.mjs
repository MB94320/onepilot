import {createHmac} from "node:crypto";

const origin="https://p6one-qa.test:8443";

function syntheticTotp(secret){
 const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
 const bits=[...secret.replace(/=+$/,"")].map(character=>alphabet.indexOf(character).toString(2).padStart(5,"0")).join("");
 const key=Buffer.from(bits.match(/.{8}/g).map(byte=>parseInt(byte,2)));
 const counter=Buffer.alloc(8);
 counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const hash=createHmac("sha1",key).update(counter).digest();
 return ((hash.readUInt32BE(hash.at(-1)&15)&0x7fffffff)%1000000).toString().padStart(6,"0");
}

export async function signInSynthetic(page,email,credential){
 let stage="login";
 try{
  await page.goto(origin+"/login?next=%2Fprofile",{waitUntil:"domcontentloaded"});
  const loginUrl=new URL(page.url());
  if(loginUrl.origin!==origin||loginUrl.pathname!=="/login")throw Error();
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
  stage="profile";
  await page.waitForURL(url=>url.origin===origin&&url.pathname==="/profile",{timeout:20000});
 }catch{throw new Error("Synthetic sign-in failed at "+stage);}
}
