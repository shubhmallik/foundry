import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import express from 'express';
import {createStorage} from '../src/storage.js';
import {installFileRoutes} from '../src/files.js';
import {createUploadTicket,readUploadTicket} from '../src/upload-ticket.js';
import {sendPrivateFile} from '../../client/src/fileUpload.js';
const env={AWS_REGION:'ap-southeast-2',AWS_BUCKET_NAME:'unit-test-private-bucket',AWS_ACCESS_KEY_ID:'fake-test-access',AWS_SECRET_ACCESS_KEY:'fake-test-secret',SESSION_SECRET:'test-session-secret-long-enough-for-tickets',NODE_ENV:'production'};
const bytes='test screenshot';
const file=new File([bytes],'Screenshot.png',{type:'image/png'});
const checksum=createHash('sha256').update(bytes).digest('base64');
const input={name:file.name,contentType:file.type,size:file.size,checksum};
const headers={'Content-Type':file.type,'x-amz-checksum-sha256':checksum,'If-None-Match':'*'};
const productionOrigin='https://foundry-seven-xi.vercel.app';

test('upload ticket is signed, scoped, tamper-resistant and expires',()=>{
 const plan={_id:'demo',workspace:'test',name:'test.png'};
 const ticket=createUploadTicket(plan,{env,now:1000});
 assert.deepEqual(readUploadTicket(ticket,'demo','test',{env,now:1001}),plan);
 assert.throws(()=>readUploadTicket(ticket,'other','test',{env,now:1001}),{status:400});
 assert.throws(()=>readUploadTicket(ticket,'demo','other',{env,now:1001}),{status:400});
 assert.throws(()=>readUploadTicket(ticket.replace(/^./,ticket[0]==='A'?'B':'A'),'demo','test',{env,now:1001}),{status:400});
 assert.throws(()=>readUploadTicket(ticket,'demo','test',{env,now:1000+24*60*60*1000}),{status:400});
 assert.throws(()=>createUploadTicket(plan,{env:{NODE_ENV:'production'},now:1000}),{status:503});
});

test('CORS diagnostic checks the production origin, method and actual requested headers without a signed query',async()=>{
 let response=new Response(null,{status:200,headers:{'Access-Control-Allow-Origin':productionOrigin,'Access-Control-Allow-Methods':'PUT,GET,HEAD','Access-Control-Allow-Headers':'content-type,if-none-match,x-amz-checksum-sha256'}});
 const storage=createStorage({env,request:async(url,options)=>{
  assert.equal(new URL(url).search,'');assert.match(new URL(url).hostname,/s3\.ap-southeast-2\.amazonaws\.com$/);
  assert.equal(options.method,'OPTIONS');assert.equal(options.headers.Origin,productionOrigin);
  assert.equal(options.headers['Access-Control-Request-Method'],'PUT');assert.equal(options.headers['Access-Control-Request-Headers'],'content-type,if-none-match,x-amz-checksum-sha256');return response;
 }});
 assert.equal((await storage.checkCors(productionOrigin)).allowed,true);
 response=new Response(null,{status:403});const denied=await storage.checkCors(productionOrigin);assert.equal(denied.allowed,false);assert.equal(denied.httpStatus,403);
 response=new Response(null,{status:200,headers:{'Access-Control-Allow-Origin':productionOrigin,'Access-Control-Allow-Methods':'GET','Access-Control-Allow-Headers':'*'}});assert.equal((await storage.checkCors(productionOrigin)).allowed,false);
 await assert.rejects(()=>storage.checkCors('invalid'),{status:400});
});

test('frontend transmits the original file by PUT with the approved signed headers, not FormData',async()=>{
 const plan={url:'https://test.invalid/put?signature=sensitive',method:'PUT',headers:{...headers,'Content-Length':String(file.size)}};
 await sendPrivateFile(plan,file,{contentType:file.type,checksum,request:async(url,options)=>{
  assert.equal(url,plan.url);assert.equal(options.method,'PUT');assert.equal(options.body,file);assert.deepEqual(options.headers,headers);assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');return new Response(null,{status:200});
 }});
 await assert.rejects(()=>sendPrivateFile({...plan,headers:{...headers,'If-None-Match':'other'}},file,{contentType:file.type,checksum,request:async()=>assert.fail('must not send an invalid plan')}),/mismatched signed/);
 await assert.rejects(()=>sendPrivateFile(plan,file,{contentType:file.type,checksum,request:async()=>new Response('<Error><Code>SignatureDoesNotMatch</Code><SignatureProvided>PRIVATE</SignatureProvided></Error>',{status:403})}),e=>/request signature/.test(e.message)&&!e.message.includes('PRIVATE'));
 let diagnosticCalls=0;
 await assert.rejects(()=>sendPrivateFile(plan,file,{contentType:file.type,checksum,request:async()=>{throw TypeError('Failed to fetch');},api:async(path,options)=>{diagnosticCalls++;assert.equal(path,'/files/cors-check');assert.equal(options.method,'POST');return {allowed:false,message:'CORS needs the production origin.'};}}),e=>e.canVerify&&/production origin/.test(e.message));assert.equal(diagnosticCalls,1);
});

// In-memory test double for the MongoDB collection; validates route sequencing without any live credentials.
function memoryModel(){const rows=new Map();const find=q=>[...rows.values()].filter(r=>Object.entries(q).every(([k,v])=>r[k]===v));const query=fn=>({select(){return this;},sort(){return this;},async lean(){return fn();}});
 return {rows,find:q=>query(()=>find(q)),findOne:q=>query(()=>find(q)[0]??null),findOneAndUpdate:(q,u,o)=>query(()=>{let row=find(q)[0];if(row){Object.assign(row,u.$set??{});return row;}if(!o.upsert)return null;row={...u.$setOnInsert,createdAt:new Date()};rows.set(row._id,row);return row;})};}

test('file API end-to-end: presign, raw PUT, verification, saved metadata and a separate signed GET',async()=>{
 const model=memoryModel();let head;
 const storage=createStorage({env,client:undefined});
 // The real SDK signer runs locally with fake keys. HeadObject uses a local test double.
 const mockStorage={...storage,async verify(approved){if(!head||head.size!==approved.size||head.type!==approved.contentType||head.checksum!==approved.checksum)throw Object.assign(Error('File not uploaded or mismatched.'),{status:409});},checkCors:async()=>({allowed:true})};
 const app=express();app.use(express.json());installFileRoutes(app,mockStorage,{model,env});app.use((e,req,res,next)=>res.status(e.status??500).json({message:e.message}));
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));const base=`http://127.0.0.1:${server.address().port}/api`;
 async function call(path,body,status=200){const r=await fetch(base+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();assert.equal(r.status,status,`${path}: ${data.message??''}`);return data;}
 try{
  const plan=await call('/files/upload-url',input);assert.equal(plan.method,'PUT');assert.equal(new URL(plan.url).searchParams.get('x-id'),'PutObject');assert.equal(model.rows.size,0);assert.equal((await call('/files')).length,0);
  await call(`/files/${plan.file.id}/download-url`,{},404);await call(`/files/${plan.file.id}/complete`,{},400);await call(`/files/${plan.file.id}/complete`,{ticket:plan.ticket},409);assert.equal(model.rows.size,0);
  await sendPrivateFile(plan,file,{contentType:file.type,checksum,request:async(_url,request)=>{assert.equal(request.method,'PUT');assert.equal(request.body,file);head={size:request.body.size,type:request.headers['Content-Type'],checksum:createHash('sha256').update(Buffer.from(await request.body.arrayBuffer())).digest('base64')};return new Response(null,{status:200});}});
  const completed=await call(`/files/${plan.file.id}/complete`,{ticket:plan.ticket});assert.equal(completed.id,plan.file.id);assert.ok(completed.createdAt);assert.equal(model.rows.size,1);
  await call(`/files/${plan.file.id}/complete`,{ticket:plan.ticket});assert.equal(model.rows.size,1);
  const rows=await call('/files');assert.equal(rows.length,1);assert.ok(!('key' in rows[0])&&!('checksum' in rows[0]));const download=await call(`/files/${plan.file.id}/download-url`,{});assert.equal(new URL(download.url).searchParams.get('x-id'),'GetObject');assert.notEqual(download.url,plan.url);assert.equal(download.expiresIn,60);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
