'use client';
import DataExportMenu from '@/components/ui/DataExportMenu';
import {useResourceCapabilities} from './ResourceCapabilities';
export type {ExportColumn} from '@/components/ui/DataExportMenu';
/** Scoped RH capability only; READ never implies copy/download permission. */
export default function ResourceDataExportMenu<T>(props:Parameters<typeof DataExportMenu<T>>[0]) {
 const {canExport}=useResourceCapabilities();
 return <DataExportMenu {...props} disabled={props.disabled||!canExport} disabledReason={!canExport?'Export non autorisé dans ce périmètre.':props.disabledReason}/>;
}
