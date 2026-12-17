import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {initialState,execute,bankBalance,nextSteps,propose} from '../src/simulation.js';
import {buildSampleState,sampleSummary} from '../src/demo-data.js';

const make=()=>buildSampleState({initialState,execute,now:new Date('2026-12-17T10:00:00.000Z')});
const account=(state,name)=>state.journal.reduce((sum,j)=>sum+(j.debit===name?j.amountPaise:0)-(j.credit===name?j.amountPaise:0),0);

test('sample history contains complete linked records and balances',()=>{
  const s=make();
  const summary=sampleSummary(s,bankBalance);
  assert.deepEqual(summary.counts,{customers:10,suppliers:5,products:1,employees:10,attendance:100,quotes:12,orders:10,production:5,requisitions:5,purchases:5,receipts:5,supplierInvoices:5,deliveries:9,invoices:9,payments:14,payroll:1,movements:44,journal:48,activity:217});
  assert.equal(summary.finishedChairs,45);
  assert.equal(summary.bankRupees,307000);
  const ref=(collection,id)=>assert.ok(s[collection].some(row=>row.id===id),collection+': '+id);
  for(const q of s.quotes){ref('customers',q.customerId);ref('products',q.productId);}
  for(const o of s.orders){
    ref('quotes',o.quoteId);ref('customers',o.customerId);ref('products',o.productId);
    if(o.status==='Paid'){
      assert.ok(s.deliveries.find(x=>x.orderId===o.id));
      const inv=s.invoices.find(x=>x.orderId===o.id);
      assert.equal(inv.status,'Paid');
      assert.ok(s.payments.find(x=>x.invoiceId===inv.id&&x.direction==='Incoming'));
    }
  }
  for(const p of s.production){ref('orders',p.orderId);assert.equal(p.status,'Completed');assert.ok(p.completedAt>=p.createdAt);}
  for(const po of s.purchases){ref('orders',po.orderId);ref('requisitions',po.requisitionId);ref('suppliers',po.supplierId);assert.ok(s.receipts.find(r=>r.purchaseId===po.id));const inv=s.supplierInvoices.find(x=>x.purchaseId===po.id);assert.equal(inv.status,'Paid');assert.ok(s.payments.find(p=>p.invoiceId===inv.id&&p.direction==='Outgoing'));}
  for(const a of s.attendance)ref('employees',a.employeeId);
  assert.equal(new Set(s.attendance.map(x=>x.employeeId+'|'+x.date)).size,100);
  assert.ok(s.attendance.every(x=>x.date.startsWith('2026-11')));
  assert.equal(s.payroll[0].month,'2026-11');
  for(const a of ['Accounts payable','Accounts receivable','Goods received clearing'])assert.equal(account(s,a),0);
  assert.ok(s.materials.every(x=>x.stock>=0));assert.ok(s.movements.every(x=>x.balance>=0));
  assert.equal(s.products[0].stock,60+s.movements.filter(m=>m.itemId===s.products[0].id).reduce((n,m)=>n+m.quantity,0));
  for(const m of s.materials){const starting=initialState().materials.find(x=>x.id===m.id).stock;assert.equal(m.stock,starting+s.movements.filter(x=>x.itemId===m.id).reduce((n,x)=>n+x.quantity,0));}
  assert.ok(s.activity.every((row,i)=>i===0||row.createdAt>=s.activity[i-1].createdAt));
  assert.ok(s.activity.every(row=>row.createdAt.startsWith('2026-11')));
  assert.equal(s.orders.filter(o=>o.status==='Open').length,1);
  assert.ok(nextSteps(s).some(step=>step.action==='deliver'));
  assert.equal(propose(s,'All departments','Deliver order').action,'deliver');
});

test('confirm sample load; reset retains original presentation numbers; no mutation of prior snapshot',()=>{
  const prior=initialState(),original=structuredClone(prior);
  assert.throws(()=>execute(prior,'loadSampleData',{confirmation:'yes'}),/LOAD SAMPLE DATA/);
  const {state:sample}=execute(prior,'loadSampleData',{confirmation:'LOAD SAMPLE DATA'});
  assert.deepEqual(prior,original);
  assert.equal(sample.scenario,'sample-history');
  assert.equal(sample.activity.at(-1).action,'loadSampleData');
  const {state:reset}=execute(sample,'resetDemo',{confirmation:'RESET DEMO'});
  assert.equal(reset.scenario,undefined);
  assert.equal(reset.orders.length,0);
  assert.equal(reset.products[0].stock,60);
  assert.equal(bankBalance(reset),25000000);
  assert.deepEqual(reset.materials.map(m=>m.stock),[80,20,20]);
  assert.equal(reset.employees.length,2);
  let state=reset;
  const run=(action,input)=>{const out=execute(state,action,input);state=out.state;return out.result;};
  const q=run('createQuote',{customerId:state.customers[0].id,productId:state.products[0].id,quantity:100,discount:0});
  run('sendQuote',{quoteId:q.id});const so=run('convertQuote',{quoteId:q.id});
  const p=run('planProduction',{orderId:so.id});assert.equal(p.quantity,40);
  const pr=run('createRequisition',{productionId:p.id});
  const po=run('createPurchaseOrder',{requisitionId:pr.id,supplierId:state.suppliers[0].id});
  assert.equal(po.totalPaise,1200000);
  run('receiveGoods',{purchaseId:po.id});const si=run('supplierInvoice',{purchaseId:po.id});run('supplierPayment',{invoiceId:si.id});
  run('produce',{productionId:p.id});run('deliver',{orderId:so.id});const ci=run('customerInvoice',{orderId:so.id});run('customerPayment',{invoiceId:ci.id});
  assert.equal(bankBalance(state),43800000);
});

test('CLI preview never needs a live MongoDB connection',()=>{
  const script=fileURLToPath(new URL('../scripts/seed-demo-data.js',import.meta.url));
  const output=execFileSync(process.execPath,[script,'--preview'],{encoding:'utf8',env:{...process.env,MONGODB_URI:'not-a-mongodb-uri'}});
  const result=JSON.parse(output);
  assert.match(result.mode,/no database writes/);
  assert.equal(result.counts.orders,10);
  assert.throws(()=>execFileSync(process.execPath,[script,'--apply'],{encoding:'utf8',env:{...process.env,MONGODB_URI:'not-a-mongodb-uri'},stdio:['ignore','pipe','pipe']}),/Confirm the database/);
});
