import 'server-only';
import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto';

export const pulseProviders = [
 {id:'openai',label:'OpenAI'},
 {id:'anthropic',label:'Anthropic'},
 {id:'google',label:'Google Gemini'},
] as const;
type Provider = typeof pulseProviders[number]['id'];
const isProvider = (value:unknown):value is Provider => pulseProviders.some(provider=>provider.id===value);
const secretLooking = /^(sk[-_]|aiza|key[-_]|bearer|eyj)/i;
function metadataText(value:unknown,pattern:RegExp) {
 return typeof value==='string' && pattern.test(value) && !secretLooking.test(value);
}
const modelPrefixes:Record<Provider, RegExp> = {
 openai:/^(gpt-|chatgpt-|o[1-9](?:-|$))/i,
 anthropic:/^claude-/i,
 google:/^gemini-/i,
};
const isModel=(provider:Provider,value:unknown):value is string=>typeof value==='string'&&
 metadataText(value,/^[a-z0-9][a-z0-9_.:-]{0,99}$/i)&&modelPrefixes[provider].test(value);
const isAccount=(value:unknown):value is string=>typeof value==='string'&&value.length<=48&&metadataText(value,/^[\p{L}0-9._-]{1,24}( [\p{L}0-9._-]{1,24})*$/u);
const isLimit=(value:unknown):value is number=>typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=10_000_000;
const isKey=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{12,4096}$/.test(value);

export type PulseProviderConnection={
 provider:Provider;
 model:string;
 accountLabel:string;
 monthlyLimitCents:number;
 currency:'EUR';
 status:'configured'|'disabled'|'revoked';
 updatedAt:string;
};
export function pulseProviderConnection(value:unknown):PulseProviderConnection|null {
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const {provider,model,accountLabel,monthlyLimitCents,currency,status,updatedAt}=value as Record<string,unknown>;
 if(!isProvider(provider)||!isModel(provider,model)||!isAccount(accountLabel)||!isLimit(monthlyLimitCents)||currency!=='EUR'||
  (status!=='configured'&&status!=='disabled'&&status!=='revoked')||typeof updatedAt!=='string'||!Number.isFinite(Date.parse(updatedAt)))return null;
 return {provider,model,accountLabel,monthlyLimitCents,currency,status,updatedAt};
}

type ProviderCommand =
 | {action:'save';provider:Provider;model:string;accountLabel:string;monthlyLimitCents:number;apiKey?:string}
 | {action:'test';provider:Provider;consent:boolean}
 | {action:'revoke'|'enable'|'disable';provider:Provider};
export function pulseProviderCommand(input:unknown):ProviderCommand|null {
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const {action,provider,model,accountLabel,monthlyLimitCents,apiKey}=input as Record<string,unknown>;
 const fields=Object.keys(input);
 if(!isProvider(provider))return null;
 if((action==='revoke'||action==='enable'||action==='disable')&&fields.length===2)return {action,provider};
 if(action==='test'&&(fields.length===2||fields.length===3&&typeof (input as Record<string,unknown>).consent==='boolean'))
  return {action,provider,consent:(input as Record<string,unknown>).consent===true};
 if(action!=='save'||fields.some(key=>!['action','provider','model','accountLabel','monthlyLimitCents','apiKey'].includes(key))
  ||!isModel(provider,model)||!isAccount(accountLabel)||!isLimit(monthlyLimitCents)||(apiKey!==undefined&&!isKey(apiKey)))return null;
 if (apiKey !== undefined && (model.includes(apiKey) || accountLabel.includes(apiKey))) return null;
 return {action,provider,model,accountLabel,monthlyLimitCents,apiKey};
}

export function pulseProviderMasterKey(encoded = process.env.P6ONE_PULSE_BYOK_KEY):Buffer|null {
 if(!encoded||!/^[A-Za-z0-9_-]{43}$/.test(encoded))return null;
 const key=Buffer.from(encoded,'base64url');
 return key.length===32&&key.toString('base64url')===encoded?key:null;
}

const providerBinding=(tenant:string,provider:Provider)=>Buffer.from(JSON.stringify(['p6one-pulse-byok-v1',tenant,provider]),'utf8');
const providerKey=(master:Buffer,binding:Buffer)=>Buffer.from(hkdfSync('sha256',master,binding,'p6one-pulse-provider-credential',32));

export function sealPulseProviderKey(master:Buffer,tenant:string,provider:Provider,apiKey:string):string {
 const binding=providerBinding(tenant,provider);
 const iv=randomBytes(12);
 const cipher=createCipheriv('aes-256-gcm',providerKey(master,binding),iv);
 cipher.setAAD(binding);
 const encrypted=Buffer.concat([cipher.update(apiKey,'utf8'),cipher.final()]);
 return ['v1',iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),encrypted.toString('base64url')].join('.');
}

/** Executor-side primitive. Storage RPCs never return a credential envelope. */
export function openPulseProviderKey(master:Buffer,tenant:string,provider:Provider,envelope:string):string {
 const [version,iv,tag,payload,...extra]=envelope.split('.');
 if(version!=='v1'||extra.length||!/^[A-Za-z0-9_-]{16}$/.test(iv??'')||!/^[A-Za-z0-9_-]{22}$/.test(tag??'')||
  !/^[A-Za-z0-9_-]{16,5462}$/.test(payload??''))throw Error('PROVIDER_CREDENTIAL_UNAVAILABLE');
 try{
  const binding=providerBinding(tenant,provider);
  const decipher=createDecipheriv('aes-256-gcm',providerKey(master,binding),Buffer.from(iv,'base64url'));
  decipher.setAAD(binding);
  decipher.setAuthTag(Buffer.from(tag,'base64url'));
  const apiKey=Buffer.concat([decipher.update(Buffer.from(payload,'base64url')),decipher.final()]).toString('utf8');
  if(!isKey(apiKey))throw Error('INVALID_CREDENTIAL');
  return apiKey;
 }catch{throw Error('PROVIDER_CREDENTIAL_UNAVAILABLE');}
}
