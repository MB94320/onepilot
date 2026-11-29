export type DocumentMasterMetadata={kind:'reference'}|{kind:'private';sizeBytes:number|null;contentType:string|null};

/** Private version bindings use a different object key from the catalogue master. */
export function privateDocumentVersionReference(value:unknown,bucket:string|undefined,tenant:string,document:string,version:string) {
 if(typeof value!=='string'||!bucket||!/^[a-z0-9][a-z0-9-]{0,62}$/.test(bucket))return null;
 const pathPrefix=[tenant,document,version].join('/')+'/';
 const referencePrefix='storage://'+bucket+'/'+pathPrefix;
 if(!value.startsWith(referencePrefix))return null;
 const filename=value.slice(referencePrefix.length);
 if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(filename))return null;
 return {bucket,path:pathPrefix+filename,filename};
}

export function privateDocumentMasterMetadata(size:unknown,contentType:unknown) {
 return {
  kind:'private',
  sizeBytes:typeof size==='number'&&Number.isSafeInteger(size)&&size>=0?size:null,
  contentType:typeof contentType==='string'&&/^[a-z0-9!#$&^_.+-]{1,64}\/[a-z0-9!#$&^_.+-]{1,127}$/i.test(contentType)
   ?contentType.toLowerCase():null,
 } as const satisfies DocumentMasterMetadata;
}

export function readDocumentMasterMetadata(value:unknown,documentId:string):DocumentMasterMetadata|null {
 if(!value||typeof value!=='object'||!('documentId' in value)||value.documentId!==documentId||!('kind' in value))return null;
 if(value.kind==='reference')return {kind:'reference'};
 return value.kind==='private'&&'sizeBytes' in value&&'contentType' in value
  ?privateDocumentMasterMetadata(value.sizeBytes,value.contentType):null;
}
