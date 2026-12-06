'use client';
import {createContext,useContext,type ReactNode} from 'react';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import {exportDeniedMessage} from '@/lib/p6-ui/exportAuthorization';
import {P6RowActionMenuProvider} from '@/components/p6/P6Primitives';
export type ResourceCapabilities={canRead:boolean;canWrite:boolean;canExport:boolean;canValidate?:boolean;canApprove?:boolean;skillsApprovalOnly?:boolean};
const Context=createContext<ResourceCapabilities>({canRead:false,canWrite:false,canExport:false});
export function ResourceCapabilitiesProvider({value,children,checkExportAction}:{
 value:ResourceCapabilities;children:ReactNode;checkExportAction?:()=>Promise<'allowed'|'denied'|'unavailable'>;
}){
 async function authorize(){
  const decision=await checkExportAction?.();
  if(decision==='denied')throw Error(exportDeniedMessage);
  if(decision!=='allowed')throw Error('RESOURCE_EXPORT_AUTHORITY_UNAVAILABLE');
 }
 const content=<P6RowActionMenuProvider menuOnly>{children}</P6RowActionMenuProvider>;
 return <Context.Provider value={value}>{checkExportAction
  ?<P6ExportPolicyProvider value={{allowed:value.canExport,authorize}}>{content}</P6ExportPolicyProvider>
  :content}</Context.Provider>;
}
export function useResourceCapabilities(){return useContext(Context);}
