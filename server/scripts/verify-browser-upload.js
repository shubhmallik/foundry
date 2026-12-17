// Optional, credential-free Chromium regression against a local S3-style CORS endpoint.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
const moduleText=await readFile(new URL('../../client/src/fileUpload.js',import.meta.url),'utf8');
const bytes='browser test fixture';const digest=createHash('sha256').update(bytes).digest('base64');
let origin,preflights=0,uploads=0;const failures=[];
const listen=async(server)=>{server.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));return `http://127.0.0.1:${server.address().port}`;};
const s3=createServer(async(req,res)=>{
 try{
  assert.equal(req.headers.origin,origin);
  if(req.method==='OPTIONS'){
   preflights++;assert.equal(req.headers['access-control-request-method'],'PUT');assert.deepEqual(req.headers['access-control-request-headers'].split(',').map(x=>x.trim()).sort(),['content-type','if-none-match','x-amz-checksum-sha256']);
   if(req.url==='/blocked'){res.writeHead(403).end();return;}
   res.writeHead(200,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'PUT','Access-Control-Allow-Headers':'content-type,if-none-match,x-amz-checksum-sha256'}).end();return;
  }
  assert.equal(req.method,'PUT');assert.equal(req.url,'/upload');assert.equal(req.headers['if-none-match'],'*');assert.equal(req.headers['content-type'],'image/png');assert.equal(req.headers['x-amz-checksum-sha256'],digest);assert.equal(Number(req.headers['content-length']),Buffer.byteLength(bytes));
  const chunks=[];for await(const chunk of req)chunks.push(chunk);assert.equal(Buffer.concat(chunks).toString(),bytes);uploads++;
  res.writeHead(200,{'Access-Control-Allow-Origin':origin}).end();
 }catch(e){failures.push(e.message);res.writeHead(400,{'Access-Control-Allow-Origin':origin||'*'}).end();}
});
const s3Origin=await listen(s3);
let resolveResult;const browserResult=new Promise(resolve=>{resolveResult=resolve;});
const page=createServer(async(req,res)=>{
 if(req.url==='/result'&&req.method==='POST'){const chunks=[];for await(const chunk of req)chunks.push(chunk);const result=Buffer.concat(chunks).toString();res.writeHead(200).end();resolveResult(result);return;}
 if(req.url==='/fileUpload.js'){res.writeHead(200,{'Content-Type':'text/javascript'}).end(moduleText);return;}
 res.writeHead(200,{'Content-Type':'text/html'}).end(`<!doctype html><body><pre id="result">RUNNING</pre><script type="module">
 import {sendPrivateFile} from '/fileUpload.js';
 try {
 const file=new File([${JSON.stringify(bytes)}],'Screenshot.png',{type:'image/png'});
 const checksum=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))));
 const plan={url:${JSON.stringify(s3Origin+'/upload')},method:'PUT',headers:{'Content-Type':file.type,'If-None-Match':'*','x-amz-checksum-sha256':checksum}};
 await sendPrivateFile(plan,file,{contentType:file.type,checksum});
 let blocked=false;
 try{await sendPrivateFile({...plan,url:${JSON.stringify(s3Origin+'/blocked')}},file,{contentType:file.type,checksum,api:async()=>({allowed:false,message:'CORS preflight blocked'})});}catch(e){blocked=e.canVerify&&e.message==='CORS preflight blocked';}
 if(!blocked)throw Error('Blocked preflight not diagnosed');
 document.getElementById('result').textContent='PASS_BROWSER_UPLOAD';
 }catch(e){document.getElementById('result').textContent='FAIL_BROWSER_UPLOAD: '+e.message;}
 await fetch('/result',{method:'POST',body:document.getElementById('result').textContent});
 </script>`);
});
origin=await listen(page);
const profile=await mkdtemp(join(tmpdir(),'foundry-browser-'));
try{
 const chrome=process.env.CHROMIUM_BIN||'chromium';
 const child=spawn(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking','--no-first-run','--no-default-browser-check',`--user-data-dir=${profile}`,origin],{stdio:['ignore','ignore','pipe']});
 let errors='';child.stderr.on('data',x=>errors+=x);
 const closed=new Promise(resolve=>child.once('close',resolve));let timeout;
 try{
  const result=await Promise.race([browserResult,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Browser result timed out. '+errors.slice(-700))),20000);child.once('error',reject);child.once('close',code=>reject(Error(`Browser exited early (${code}). ${errors.slice(-700)}`)));})]);
  assert.equal(result,'PASS_BROWSER_UPLOAD');assert.equal(preflights,2);assert.equal(uploads,1);assert.deepEqual(failures,[]);
 }finally{clearTimeout(timeout);child.kill('SIGKILL');await closed;}
 console.log('PASS: real Chromium preflight, browser-managed Content-Length, raw PUT, SHA-256 and blocked-CORS error diagnostics. Local S3-style test endpoint only.');
}finally{await Promise.all([s3,page].map(s=>new Promise(resolve=>s.close(resolve))));await rm(profile,{recursive:true,force:true});}
