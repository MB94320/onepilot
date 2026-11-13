import {spawn} from "node:child_process";
import {createServer} from "node:http";
import {checkedDatabase, checkRestIdentity} from "./p6one-demo360-rest-preflight.mjs";
import {authState} from "./p6one-demo360-auth-preflight.mjs";

export const demoApiOrigin="http://127.0.0.1:56730";
const demoFrontend="http://127.0.0.1:3004";
const authRoute=/^\/(?:health|settings|token|user|logout|recover|verify|resend|factors(?:\/[0-9a-f-]+(?:\/(?:challenge|verify))?)?|\.well-known\/jwks\.json)$/i;
const restRoute=/^\/(?:rpc\/)?[a-z][a-z0-9_]*$/;
const methods=new Set(["GET","HEAD","POST","PUT","PATCH","DELETE"]);
const requestHeaders=["authorization","content-type","accept","content-profile","accept-profile","prefer","range","range-unit","x-client-info","x-supabase-api-version"];
const responseHeaders=["content-type","content-range","range-unit","preference-applied","retry-after","www-authenticate","x-supabase-api-version"];
const maxInput=1024*1024;
const maxOutput=12*1024*1024;

export function routeDemoRequest(rawUrl, method) {
  if (typeof rawUrl!=="string"||!rawUrl.startsWith("/")||rawUrl.startsWith("//")||!methods.has(method)) return null;
  const [path] = rawUrl.split("?",1);
  if (/[%\\\s]|\.\./.test(path)) return null;
  const url=new URL(rawUrl,demoApiOrigin);
  if (url.origin!==demoApiOrigin||url.hash||url.pathname!==path) return null;
  for (const [prefix,port,allowed] of [["/auth/v1",56731,authRoute],["/rest/v1",56734,restRoute]]) {
    if (path.startsWith(prefix+"/") && allowed.test(path.slice(prefix.length))) {
      return "http://127.0.0.1:"+port+path.slice(prefix.length)+url.search;
    }
  }
  return null;
}

function send(response,status,code) {
  response.writeHead(status,{"content-type":"application/json","cache-control":"no-store"});
  response.end(JSON.stringify({code}));
}

function relay(dbId,config) {
  return new Promise((resolve,reject)=>{
    const child=spawn("docker",["--host","npipe:////./pipe/dockerDesktopLinuxEngine","exec","-i",dbId,
      "curl","--disable","--config","-"],{windowsHide:true,stdio:["pipe","pipe","ignore"]});
    const chunks=[];
    let size=0;
    child.on("error",reject);
    child.stdin.on("error",reject);
    child.stdout.on("data",chunk=>{
      size+=chunk.length;
      if(size>maxOutput){child.kill();reject(Error("Response too large"));return;}
      chunks.push(chunk);
    });
    child.on("close",code=>code===0?resolve(Buffer.concat(chunks)):reject(Error("Upstream failed")));
    child.stdin.end(config);
  });
}

async function handle(request,response,dbId,key) {
  if(request.headers.host!=="127.0.0.1:56730" || (request.headers.origin && request.headers.origin!==demoFrontend)) {
    return send(response,403,"DEMO_ORIGIN_DENIED");
  }
  if(request.headers.origin){
    response.setHeader("access-control-allow-origin",demoFrontend);
    response.setHeader("vary","Origin");
    response.setHeader("access-control-expose-headers",responseHeaders.join(","));
  }
  const method=request.method;
  if(method==="OPTIONS"){
    const allowed=routeDemoRequest(request.url,request.headers["access-control-request-method"]);
    if(!allowed)return send(response,404,"DEMO_ROUTE_NOT_AVAILABLE");
    response.setHeader("access-control-allow-methods",[...methods].join(","));
    response.setHeader("access-control-allow-headers",["apikey",...requestHeaders].join(","));
    response.writeHead(204).end();
    return;
  }
  const upstream=routeDemoRequest(request.url,method);
  if(!upstream)return send(response,404,"DEMO_ROUTE_NOT_AVAILABLE");
  if(request.headers.apikey!==key)return send(response,401,"DEMO_PUBLIC_KEY_REQUIRED");

  const chunks=[];
  let size=0;
  for await(const chunk of request){
    size+=chunk.length;
    if(size>maxInput)return send(response,413,"DEMO_BODY_TOO_LARGE");
    chunks.push(chunk);
  }
  const config=["silent","globoff","dump-header = \"-\"","max-time = 8","max-filesize = "+maxOutput,
    "url = "+JSON.stringify(upstream),method==="HEAD"?"head":"request = "+JSON.stringify(method)];
  for(const name of requestHeaders){
    const value=request.headers[name];
    if(typeof value!=="string"||/[\r\n\x00]/.test(value)||(name==="authorization"&&value==="Bearer "+key))continue;
    config.push("header = "+JSON.stringify(name+": "+value));
  }
  if(size){
    if(!["POST","PUT","PATCH","DELETE"].includes(method)||!request.headers["content-type"]?.startsWith("application/json")){
      return send(response,415,"DEMO_JSON_REQUIRED");
    }
    const body=Buffer.concat(chunks).toString("utf8");
    JSON.parse(body);
    config.push("data-binary = "+JSON.stringify(body));
  }
  const result=await relay(dbId,config.join("\n")+"\n");
  const boundary=result.indexOf("\r\n\r\n");
  if(boundary<0||boundary>64*1024)return send(response,502,"DEMO_RESPONSE_INVALID");
  const [statusLine,...lines]=result.subarray(0,boundary).toString("latin1").split("\r\n");
  const status=Number(/^HTTP\/\d(?:\.\d)? (\d{3})\b/.exec(statusLine)?.[1]);
  if(!Number.isInteger(status)||status<200||status>599||(status>=300&&status<400&&status!==304)){
    return send(response,502,"DEMO_RESPONSE_INVALID");
  }
  for(const line of lines){
    const colon=line.indexOf(":");
    const name=line.slice(0,colon).toLowerCase();
    if(colon>0&&responseHeaders.includes(name))response.setHeader(name,line.slice(colon+1).trim());
  }
  response.setHeader("cache-control","no-store");
  response.writeHead(status);
  response.end(method==="HEAD"?undefined:result.subarray(boundary+4));
}

export async function startDemoGateway(key) {
  if (!/^sb_publishable_[A-Za-z0-9_-]{24,}$/.test(key)) throw Error("Clé publique DEMO invalide.");
  const dbId=checkedDatabase();
  if(authState(dbId)!=="running"||!checkRestIdentity(dbId,"p6one_demo360_v25_rest_jwks")){
    throw Error("Auth et REST du banc isolé sont requis.");
  }
  const server=createServer({requestTimeout:15000,headersTimeout:10000},(request,response)=>{
    handle(request,response,dbId,key).catch(()=>{
      if(response.headersSent)response.destroy();
      else send(response,502,"DEMO_UPSTREAM_UNAVAILABLE");
    });
  });
  await new Promise((resolve,reject)=>{
    server.once("error",reject);
    server.listen(56730,"127.0.0.1",resolve);
  });
  return server;
}
