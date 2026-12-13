import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createStorage,validateFile,storageConfig,MAX_BYTES} from '../src/storage.js';
const env={AWS_REGION:'ap-southeast-2',AWS_BUCKET_NAME:'unit-test-private-bucket',AWS_ACCESS_KEY_ID:'unit-test-access-id',AWS_SECRET_ACCESS_KEY:'unit-test-signing-secret'};
const checksum=createHash('sha256').update('file contents').digest('base64');
const input={name:'Invoice.pdf',contentType:'application/pdf',size:13,checksum};
test('storage requires all four environment variables and validates metadata',async()=>{
 assert.equal(storageConfig({}).configured,false);assert.equal(storageConfig({...env,AWS_ACCESS_KEY_ID:''}).configured,false);
 await assert.rejects(()=>createStorage({env:{}}).upload(input),{status:503});
 for(const change of [{name:'../x'},{name:'x\n.pdf'},{contentType:'text/html'},{size:MAX_BYTES+1},{size:0},{checksum:'invalid'}])assert.throws(()=>validateFile({...input,...change}),{status:400});
});
test('real AWS signer binds private PUT to length, type, checksum and create-only key',async()=>{
 const file=await createStorage({env}).upload(input);const url=new URL(file.url);
 assert.equal(url.hostname,'unit-test-private-bucket.s3.ap-southeast-2.amazonaws.com');assert.match(file.key,/^private\/foundry\/[a-f0-9-]+$/);assert.equal(url.searchParams.get('X-Amz-Expires'),'300');
 const signed=url.searchParams.get('X-Amz-SignedHeaders').split(';');for(const h of ['content-length','content-type','if-none-match','x-amz-checksum-sha256'])assert.ok(signed.includes(h),`${h} must be signed`);
 assert.equal(file.headers['If-None-Match'],'*');assert.equal(file.headers['x-amz-checksum-sha256'],checksum);assert.ok(!file.url.includes(env.AWS_SECRET_ACCESS_KEY));assert.ok(!file.url.includes('public-read'));
});
test('completion checks S3 metadata; download forces attachment and short expiry',async()=>{
 let current={ContentLength:13,ContentType:'application/pdf',ChecksumSHA256:checksum};const client={send:async()=>current};const calls=[];const storage=createStorage({env,client,presign:async(c,cmd,options)=>{calls.push({input:cmd.input,options});return 'https://signed.invalid';}});
 assert.equal(await storage.verify({...input,key:'private/foundry/test'}),true);current={...current,ContentLength:99};await assert.rejects(()=>storage.verify({...input,key:'private/foundry/test'}),{status:409});
 await storage.download({...input,key:'private/foundry/test',name:'invoice "résumé".pdf'});assert.equal(calls[0].input.Bucket,env.AWS_BUCKET_NAME);assert.equal(calls[0].input.ResponseContentType,'application/octet-stream');assert.match(calls[0].input.ResponseContentDisposition,/attachment/);assert.equal(calls[0].options.expiresIn,60);
});
