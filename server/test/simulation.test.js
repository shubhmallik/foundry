import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialState,execute,nextSteps,bankBalance,propose} from '../src/simulation.js';
function scenario(){let s=initialState();const run=(a,i)=>{const out=execute(s,a,i);s=out.state;return out.result;};return {get s(){return s;},run};}
test('100-chair order: shortage, procurement, production, delivery, invoices and payments balance',()=>{
 const t=scenario();let s=t.s;const q=t.run('createQuote',{customerId:s.customers[0].id,productId:s.products[0].id,quantity:100,discount:0});
 assert.equal(q.totalPaise,20000000);t.run('sendQuote',{quoteId:q.id});const o=t.run('convertQuote',{quoteId:q.id});
 assert.throws(()=>t.run('deliver',{orderId:o.id}),/Only 60/);const p=t.run('planProduction',{orderId:o.id});assert.equal(p.quantity,40);
 assert.throws(()=>t.run('produce',{productionId:p.id}),/shortage/);const pr=t.run('createRequisition',{productionId:p.id});assert.deepEqual(pr.lines.map(l=>l.quantity),[80,20,20]);
 const po=t.run('createPurchaseOrder',{requisitionId:pr.id,supplierId:t.s.suppliers[0].id});assert.equal(po.totalPaise,1200000);t.run('receiveGoods',{purchaseId:po.id});
 assert.throws(()=>t.run('receiveGoods',{purchaseId:po.id}),/already/);const si=t.run('supplierInvoice',{purchaseId:po.id});t.run('supplierPayment',{invoiceId:si.id});
 t.run('produce',{productionId:p.id});assert.equal(t.s.products[0].stock,100);assert.deepEqual(t.s.materials.map(x=>x.stock),[0,0,0]);
 t.run('deliver',{orderId:o.id});const inv=t.run('customerInvoice',{orderId:o.id});t.run('customerPayment',{invoiceId:inv.id});
 assert.equal(t.s.products[0].stock,0);assert.equal(t.s.orders[0].status,'Paid');assert.equal(bankBalance(t.s),43800000);assert.equal(nextSteps(t.s).length,0);
 assert.equal(t.s.activity.length,13);assert.equal(t.s.journal.length,7);
 assert.throws(()=>t.run('customerPayment',{invoiceId:inv.id}),/already/);
 const balance=account=>t.s.journal.reduce((n,j)=>n+(j.debit===account?j.amountPaise:0)-(j.credit===account?j.amountPaise:0),0);
 for(const account of ['Accounts payable','Accounts receivable','Goods received clearing'])assert.equal(balance(account),0);
 assert.equal(balance('Sales revenue'),-20000000);assert.equal(balance('Cost of goods sold'),6000000);
});
test('invalid transitions never mutate original state; quotation and payroll validation',()=>{
 const s=initialState(),before=structuredClone(s);assert.throws(()=>execute(s,'deliver',{orderId:'missing'}));assert.deepEqual(s,before);
 assert.throws(()=>execute(s,'createQuote',{customerId:s.customers[0].id,productId:s.products[0].id,quantity:1.5}));
 const t=scenario();t.run('runPayroll',{month:'2026-12'});assert.equal(bankBalance(t.s),19500000);assert.throws(()=>t.run('runPayroll',{month:'2026-12'}),/already/);
 assert.throws(()=>t.run('resetDemo',{confirmation:'yes'}),/RESET DEMO/);
});
test('agent only proposes a deterministic action and departmental mode restricts tools',()=>{
 const s=initialState(),before=structuredClone(s);const plan=propose(s,'Sales','Create quotation for 100 chairs');assert.equal(plan.kind,'proposal');assert.equal(plan.input.quantity,100);assert.deepEqual(s,before);assert.equal(propose(s,'HR','Create quotation for 100 chairs').kind,'read');assert.equal(propose(s,'Sales','stock summary').kind,'read');
});
test('attendance and master data are shared and validated',()=>{
 const t=scenario();const employee=t.run('addEmployee',{name:'Demo Worker',department:'Production',salaryPaise:1000000});t.run('recordAttendance',{employeeId:employee.id,date:'2026-12-14',status:'Present'});assert.throws(()=>t.run('recordAttendance',{employeeId:employee.id,date:'2026-12-14',status:'Present'}),/already/);assert.throws(()=>t.run('addCustomer',{name:' '}));
});
