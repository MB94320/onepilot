'use client';
import {HrActionMenu} from './HrReferenceUi';
import {useResourceCapabilities} from './ResourceCapabilities';
export function ResourceActionMenu(props:Parameters<typeof HrActionMenu>[0]) {
 const {canWrite}=useResourceCapabilities();
 return <HrActionMenu {...props} onEdit={canWrite?props.onEdit:undefined} onArchive={canWrite?props.onArchive:undefined} onRestore={canWrite?props.onRestore:undefined}/>;
}
