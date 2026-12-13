import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import mongoose from 'mongoose';
import {setTimeout as pause} from 'node:timers/promises';
import {connect,seed} from '../src/store.js';
import {initialState} from '../src/simulation.js';
const dbName='foundry_verify_'+randomBytes(6).toString('hex');
process.env.DEMO_DB=dbName;
let child;
async function start(){child=spawn(process.execPath,['src/local.js'],{cwd:process.cwd(),env:{...process.env,PORT:'4001'},stdio:['ignore','pipe','pipe']});for(let i=0;i<100;i++){try{const r=await fetch('http://127.0.0.1:4001/api/health');if(r.ok)return;}catch{}await pause(100);}throw Error('Verification server did not start.');}
async function stop(){if(child&&child.exitCode===null){const done=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGTERM');await done;}child=null;}
async function call(path,body,expected=200,headers={}){const r=await fetch('http://127.0.0.1:4001/api'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});const data=await r.json();assert.equal(r.status,expected,`${path}: ${data.message??''}`);return data;}
try{
 await connect();await seed(initialState());await start();let s=await call('/state');
 const proposal=await call('/agent/propose',{mode:'Sales',message:'Create quotation for 100 chairs'});assert.equal((await call('/state')).version,0);await call('/agent/cancel',{token:proposal.token});await call('/agent/approve',{token:proposal.token},409);
 const p=await call('/agent/propose',{mode:'Sales',message:'Create quotation for 100 chairs'});await stop();await start();s=(await call('/agent/approve',{token:p.token})).state;await call('/agent/approve',{token:p.token},409);
 await call('/actions',{action:'sendQuote',input:{quoteId:s.quotes[0].id},version:0},409);
 const stale=await call('/agent/propose',{mode:'Sales',message:'Send quotation'});
 s=(await call('/actions',{action:'sendQuote',input:{quoteId:s.quotes[0].id},version:s.version})).state;
 await call('/agent/approve',{token:stale.token},409);
 await call('/actions',{action:'convertQuote',input:{quoteId:s.quotes[0].id},version:s.version},403,{Origin:'https://untrusted.invalid'});
 await call('/actions',{action:'convertQuote',input:{quoteId:s.quotes[0].id},version:-1},409,{'X-Forwarded-Proto':'https',Origin:'https://127.0.0.1:4001'});
 const actions=['convertQuote','planProduction','createRequisition','createPurchaseOrder','receiveGoods','supplierInvoice','supplierPayment','produce','deliver','customerInvoice','customerPayment'];
 for(const action of actions){const step=s.nextSteps.find(x=>x.action===action);assert.ok(step,`Missing next step ${action}`);s=(await call('/actions',{...step,version:s.version})).state;}
 assert.equal(s.bankPaise,43800000);assert.equal(s.products[0].stock,0);assert.equal(s.orders[0].status,'Paid');assert.equal(s.activity.length,13);assert.equal(s.nextSteps.length,0);
 await stop();await start();const persisted=await call('/state');assert.equal(persisted.version,s.version);assert.equal(persisted.orders[0].status,'Paid');
 await call('/actions',{action:'resetDemo',input:{confirmation:'yes'},version:s.version},409);
 s=(await call('/actions',{action:'resetDemo',input:{confirmation:'RESET DEMO'},version:s.version})).state;
 assert.equal(s.products[0].stock,60);assert.equal(s.orders.length,0);assert.equal(await mongoose.connection.collection('simulationarchives').countDocuments(),1);
 const att={action:'recordAttendance',input:{employeeId:s.employees[0].id,date:'2026-12-14',status:'Present'},version:s.version};s=(await call('/actions',att)).state;await call('/actions',{...att,version:s.version},409);
 const hr=await call('/agent/propose',{mode:'HR',message:'Run payroll for 2026-12'});assert.equal(hr.kind,'proposal');s=(await call('/agent/approve',{token:hr.token})).state;assert.equal(s.bankPaise,19500000);await call('/actions',{action:'runPayroll',input:{month:'2026-12'},version:s.version},409);
 const body={action:'addCustomer',input:{name:'Concurrency test'},version:s.version};const race=await Promise.all([fetch('http://127.0.0.1:4001/api/actions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),fetch('http://127.0.0.1:4001/api/actions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})]);assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
 console.log('PASS: live MongoDB persistence, full 100-chair cycle, restart recovery, reset archive, HR payroll/attendance, duplicate protection, stale approvals, cancellation, origin rejection and concurrent updates.');
}catch(e){console.error('Verification failed:',e.name,e instanceof assert.AssertionError?e.message:'Check local configuration and network connectivity.');process.exitCode=1;}finally{await stop();if(mongoose.connection.readyState===1&&/^foundry_verify_[a-f0-9]{12}$/.test(mongoose.connection.name))await mongoose.connection.db.dropDatabase();await mongoose.disconnect();}
