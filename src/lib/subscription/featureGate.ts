/** Prepared pre-GO compatibility is LIMITED to an actually subscribed legacy version. */
export async function resolveAdvancedQuality(port:{
 check():Promise<{data:boolean|null;error:{code?:string}|null}>;
 legacyVersion():Promise<number|null>;
}){
 const result=await port.check();
 if(!result.error)return result.data===true;
 if(result.error.code!=='PGRST202')throw Error('Les droits de cette capacité ne peuvent pas être confirmés. Actualisez ou contactez votre administrateur.');
 const version=await port.legacyVersion();
 if(version!==null&&version>=1&&version<=2)return true;
 throw Error('Les droits de cette capacité ne peuvent pas être confirmés. Actualisez ou contactez votre administrateur.');
}
