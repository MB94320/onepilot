import {runtimeState} from './mfa-production-like-runtime.mjs';
const listing=await (await fetch(`${runtimeState().mail}/api/v1/messages`)).json();
const recent=listing.messages?.[0];
if(recent){const message=await (await fetch(`${runtimeState().mail}/api/v1/message/${recent.ID}`)).json();
 console.log(JSON.stringify({localOnly:true,messagePresent:true,hasTextOtp:/\b\d{6}\b/.test(message.Text??''),hasHtmlOtp:/\b\d{6}\b/.test(message.HTML??''),containsMagicLink:/href=/.test(message.HTML??'')}));
}else console.log(JSON.stringify({localOnly:true,messagePresent:false}));
