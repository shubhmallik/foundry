// Browser-only upload transport. Never navigate to the PUT URL or wrap a File in FormData.
const safeCodes={SignatureDoesNotMatch:'S3 rejected the request signature. Retry with a fresh upload URL and the exact approved headers.',AccessDenied:'S3 denied the upload. Check the restricted IAM key permissions and bucket policy.',ExpiredToken:'The upload URL or AWS credentials expired. Start a new upload.',RequestExpired:'The upload URL expired. Start a new upload.',BadDigest:'The file checksum did not match. Select the file again and retry.',PreconditionFailed:'This upload URL has already been used. Verify the existing upload or start a new one.'};
export async function sendPrivateFile(plan,file,{contentType,checksum,api,request=globalThis.fetch}={}){
 if(!plan?.url||(plan.method&&plan.method!=='PUT'))throw Error('The server did not provide a valid PUT upload plan.');
 const approved=new Headers(plan.headers);
 if(approved.get('content-type')!==contentType||approved.get('x-amz-checksum-sha256')!==checksum||approved.get('if-none-match')!=='*')throw Error('The server returned mismatched signed upload headers. Reload and try again.');
 // Deliberately set only these signed headers. Content-Length is supplied by the browser for the raw File body.
 const headers={'Content-Type':contentType,'If-None-Match':'*','x-amz-checksum-sha256':checksum};
 let response;
 try{response=await request(plan.url,{method:'PUT',headers,body:file,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});}
 catch{
  let diagnostic;try{diagnostic=await api?.('/files/cors-check',{method:'POST',body:'{}'});}catch{/* Diagnostic failure must not mask the original error. */}
  const text=diagnostic?.allowed===false?diagnostic.message:diagnostic?.allowed===true?'S3 CORS preflight is allowed, but the PUT response was not received. Check the actual PUT in Chrome Network for a signature, connectivity or bucket-policy error.':'The browser could not finish the S3 PUT request. Check bucket CORS, network connectivity and the browser Network tab.';
  throw Object.assign(new Error(text),{canVerify:true});
 }
 if(!response.ok){
  let code;try{code=(await response.text()).match(/<Code>([A-Za-z0-9]+)<\/Code>/)?.[1];}catch{/* Some cross-origin error responses cannot be read. */}
  const message=safeCodes[code]||`S3 upload failed (HTTP ${response.status}). Check bucket CORS, permissions and the signed upload request.`;
  throw Object.assign(new Error(message),{canVerify:response.status===412||response.status>=500});
 }
 return true;
}
