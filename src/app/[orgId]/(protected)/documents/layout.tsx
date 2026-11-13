import type {ReactNode} from 'react';
import {P6ModuleBoundary} from '@/components/p6/P6ModuleBoundary';
export default function DocumentsModuleLayout(props:{children:ReactNode;params:Promise<{orgId:string}>}){
 return <P6ModuleBoundary {...props} moduleKey="documents"/>;
}
