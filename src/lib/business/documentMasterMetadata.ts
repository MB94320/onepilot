export type DocumentMasterMetadata={kind:'reference'}|{kind:'private';sizeBytes:number|null;contentType:string|null};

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
