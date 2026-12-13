import {randomUUID} from 'node:crypto';
import {S3Client,PutObjectCommand,GetObjectCommand,HeadObjectCommand} from '@aws-sdk/client-s3';
import {getSignedUrl} from '@aws-sdk/s3-request-presigner';
export const MAX_BYTES=10*1024*1024;
export const allowedTypes=new Set(['application/pdf','image/png','image/jpeg','text/plain','text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
const error=(status,message)=>Object.assign(new Error(message),{status});
export function storageConfig(env=process.env){
 const names=['AWS_REGION','AWS_BUCKET_NAME','AWS_ACCESS_KEY_ID','AWS_SECRET_ACCESS_KEY'];
 return {configured:names.every(n=>typeof env[n]==='string'&&env[n].trim()&&!/^(replace_|your_|<)/i.test(env[n]))};
}
export function validateFile(input){
 if(!input||typeof input.name!=='string'||!input.name.trim()||input.name.length>180||/[\x00-\x1f\x7f/\\]/.test(input.name))throw error(400,'Use a file name of 1–180 characters without paths or control characters.');
 if(!allowedTypes.has(input.contentType))throw error(400,'Choose a PDF, PNG, JPEG, text, CSV, XLSX or DOCX file.');
 if(!Number.isSafeInteger(input.size)||input.size<1||input.size>MAX_BYTES)throw error(400,'Files must be between 1 byte and 10 MB.');
 if(typeof input.checksum!=='string'||!/^[A-Za-z0-9+/]{43}=$/.test(input.checksum)||Buffer.from(input.checksum,'base64').length!==32)throw error(400,'A SHA-256 file checksum is required.');
 return {name:input.name.trim(),contentType:input.contentType,size:input.size,checksum:input.checksum};
}
export function createStorage({env=process.env,client,presign=getSignedUrl}={}){
 let cached;
 function config(){if(!storageConfig(env).configured)throw error(503,'Private file storage is not configured.');return {bucket:env.AWS_BUCKET_NAME,client:client??(cached??=new S3Client({region:env.AWS_REGION,credentials:{accessKeyId:env.AWS_ACCESS_KEY_ID,secretAccessKey:env.AWS_SECRET_ACCESS_KEY},requestChecksumCalculation:'WHEN_REQUIRED'}))};}
 return {
  async upload(input){const file=validateFile(input);const {bucket,client}=config();const key=`private/foundry/${randomUUID()}`;
   const command=new PutObjectCommand({Bucket:bucket,Key:key,ContentType:file.contentType,ContentLength:file.size,ChecksumSHA256:file.checksum,IfNoneMatch:'*'});
   const url=await presign(client,command,{expiresIn:300,signableHeaders:new Set(['content-type','content-length','if-none-match']),unhoistableHeaders:new Set(['x-amz-checksum-sha256'])});
   return {...file,key,url,headers:{'Content-Type':file.contentType,'x-amz-checksum-sha256':file.checksum,'If-None-Match':'*'},expiresIn:300};
  },
  async verify(file){const {bucket,client}=config();let object;try{object=await client.send(new HeadObjectCommand({Bucket:bucket,Key:file.key,ChecksumMode:'ENABLED'}));}catch(e){if(e.name==='NotFound'||e.$metadata?.httpStatusCode===404)throw error(409,'The file has not reached S3 yet. Upload it first.');throw error(502,'Could not verify the uploaded file. Check storage configuration.');}
   if(object.ContentLength!==file.size||object.ContentType!==file.contentType||object.ChecksumSHA256!==file.checksum)throw error(409,'Uploaded file details do not match the approved upload.');return true;
  },
  async download(file){const {bucket,client}=config();const disposition=`attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())}`;
   return {url:await presign(client,new GetObjectCommand({Bucket:bucket,Key:file.key,ResponseContentDisposition:disposition,ResponseContentType:'application/octet-stream'}),{expiresIn:60}),expiresIn:60};
  }
 };
}
