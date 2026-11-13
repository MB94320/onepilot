import QualityTargetWorkspace from '@/components/quality/QualityTargetWorkspace';
import {Suspense} from 'react';
import {P6Loading} from '@/components/p6/P6Primitives';
export default function AuditsPage({params}:{params:Promise<{orgId:string}>}){return <Suspense fallback={<P6Loading/>}><QualityTargetWorkspace params={params}/></Suspense>;}
