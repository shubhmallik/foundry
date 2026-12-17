import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import mongoose from 'mongoose';
import {createApp} from '../src/index.js';
import {connect,seed} from '../src/store.js';
import {createStorage} from '../src/storage.js';
import {initialState} from '../src/simulation.js';
const database='foundry_verify_'+randomBytes(6).toString('hex');process.env.DEMO_DB=database;
Object.assign(process.env,{NODE_ENV:'production',CLASSROOM_PASSWORD:randomBytes(18).toString('hex'),SESSION_SECRET:randomBytes(32).toString('hex'),AWS_REGION:'ap-southeast-2',AWS_BUCKET_NAME:'test-only-private-bucket',AWS_ACCESS_KEY_ID:'test-only-access',AWS_SECRET_ACCESS_KEY:'test-only-secret'});
let server,second,cookie='',head;
const storage=createStorage({client:{send:async()=>{if(!head)throw Object.assign(Error('Missing'),{name:'NotFound'});return head;}},presign:async()=> 'https://test-only.invalid/signed'});
async function call(path,{body,method=body===undefined?'GET':'POST',status=200,signed=true,port=4002}={}){const r=await fetch(`http://127.0.0.1:${port}/api${path}`,{method,headers:{'Content-Type':'application/json',...(signed&&cookie?{Cookie:cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});const data=await r.json();assert.equal(r.status,status,`${path}: ${data.message??''}`);return {data,r};}
try{
 await connect();await seed(initialState());server=createApp({storage}).listen(4002,'127.0.0.1');second=createApp({storage}).listen(4003,'127.0.0.1');
 await call('/state',{status:401});await call('/files/upload-url',{body:{},status:401});await call('/files/unknown/download-url',{body:{},status:401});
 await call('/session',{body:{password:'incorrect-password'},status:401});const login=await call('/session',{body:{password:process.env.CLASSROOM_PASSWORD}});cookie=login.r.headers.get('set-cookie').split(';')[0];assert.match(login.r.headers.get('set-cookie'),/HttpOnly/);assert.match(login.r.headers.get('set-cookie'),/SameSite=Strict/);
 const proposal=(await call('/agent/propose',{body:{mode:'Sales',message:'Create quotation for 100 chairs'}})).data;
 const approved=(await call('/agent/approve',{body:{token:proposal.token},port:4003})).data;assert.equal(approved.state.quotes.length,1);
 await call('/files/upload-url',{body:{name:'bad.html',contentType:'text/html',size:2,checksum:'bad'},status:400});
 const checksum=createHash('sha256').update('demo file').digest('base64'),input={name:'Chair specification.pdf',contentType:'application/pdf',size:9,checksum,documentId:approved.state.quotes[0].id};
 const plan=(await call('/files/upload-url',{body:input})).data;assert.equal(plan.method,'PUT');assert.equal(typeof plan.ticket,'string');const pendingCount=await mongoose.model('WorkspaceFile').countDocuments({});assert.equal(pendingCount,0);assert.equal(plan.file.documentCode,'SQ-0001');assert.ok(!('key' in plan.file));assert.equal((await call('/files')).data.length,0);
 await call(`/files/${plan.file.id}/download-url`,{body:{},status:404});await call(`/files/${plan.file.id}/complete`,{body:{ticket:plan.ticket},status:409});
 head={ContentLength:99,ContentType:input.contentType,ChecksumSHA256:checksum};await call(`/files/${plan.file.id}/complete`,{body:{ticket:plan.ticket},status:409});
 head={...head,ContentLength:9};await call(`/files/${plan.file.id}/complete`,{body:{ticket:plan.ticket}});await call(`/files/${plan.file.id}/complete`,{body:{ticket:plan.ticket}});
 const rows=(await call('/files')).data;assert.equal(rows.length,1);assert.equal(rows[0].name,input.name);assert.ok(!('key' in rows[0]));assert.ok(!('checksum' in rows[0]));
 const download=(await call(`/files/${plan.file.id}/download-url`,{body:{}})).data;assert.equal(download.expiresIn,60);await call('/files/unknown/download-url',{body:{},status:404});
 await call('/session',{method:'DELETE'});cookie='';await call('/files',{status:401});
 console.log('PASS: authenticated file APIs, private metadata, signed upload tickets/verified uploads, checksums, linked documents, download authorization, logout and approvals across independent app instances. S3 transport mocked; no bucket changes.');
}catch(e){console.error('File API verification failed:',e.name,e instanceof assert.AssertionError?e.message:'Check the local environment and database access.');process.exitCode=1;}finally{await Promise.all([server,second].filter(Boolean).map(s=>new Promise(resolve=>s.close(resolve))));if(mongoose.connection.readyState===1&&/^foundry_verify_[a-f0-9]{12}$/.test(mongoose.connection.name))await mongoose.connection.db.dropDatabase();await mongoose.disconnect();}
