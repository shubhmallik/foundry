import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialState,execute,nextSteps,bankBalance,propose,availableForOrder} from '../src/simulation.js';

function fixture(){
 let state=initialState();
 return {get state(){return state},run(action,input){const response=execute(state,action,input);state=response.state;return response.result;},ready(action,id){
  return nextSteps(state).some(step=>step.action===action&&(!id||Object.values(step.input).includes(id)));
 }};
}
const order=(f,quantity,extra={})=>f.run('placeOrder',{customerId:f.state.customers[0].id,productId:f.state.products[0].id,quantity,discount:0,...extra});
function purchaseAndReceive(f,request){
 const p=f.run('createPurchaseOrder',{requisitionId:request.id,supplierId:f.state.suppliers[0].id});f.run('receiveGoods',{purchaseId:p.id});return p;
}
function settle(f,p){
 const inv=f.run('supplierInvoice',{purchaseId:p.id});f.run('supplierPayment',{invoiceId:inv.id});return inv;
}
function deliverAndReceive(f,o){
 f.run('deliver',{orderId:o.id});const invoice=f.run('customerInvoice',{orderId:o.id});f.run('customerPayment',{invoiceId:invoice.id});
}
test('direct order creates its quotation and supports the full original 100-chair scenario',()=>{
 const f=fixture(),o=order(f,100);
 const q=f.state.quotes[0];assert.equal(q.status,'Converted');assert.equal(o.quoteId,q.id);assert.equal(o.totalPaise,20000000);assert.equal(o.status,'Open');
 assert.ok(f.ready('planProduction',o.id));
 const p=f.run('planProduction',{orderId:o.id});assert.equal(p.quantity,40);
 const r=f.run('createRequisition',{productionId:p.id});
 const po=purchaseAndReceive(f,r);assert.equal(po.totalPaise,1200000);
 settle(f,po);f.run('produce',{productionId:p.id});deliverAndReceive(f,o);
 assert.equal(f.state.orders[0].status,'Paid');assert.equal(bankBalance(f.state),43800000);
 assert.equal(f.state.products[0].stock,0);assert.equal(nextSteps(f.state).length,0);
});
test('negotiated price is validated and preserved in the accepted quotation',()=>{
 const f=fixture(),before=structuredClone(f.state);
 for(const price of [0,-100,1.5,Number.MAX_SAFE_INTEGER]){
  assert.throws(()=>order(f,100,{unitPricePaise:price}));
  assert.deepEqual(f.state,before);
 }
 const o=order(f,10,{unitPricePaise:175000,discount:10});
 assert.equal(o.totalPaise,1575000);assert.equal(f.state.quotes[0].unitPricePaise,175000);
});
test('manual replenishment supports requisition and direct PO independently of sales, with actual receipt and accounting',()=>{
 const f=fixture(),pr=f.run('createManualRequisition',{lines:[{materialId:'WOOD',quantity:10,costPaise:1}]});
 assert.equal(pr.orderId,null);assert.equal(pr.productionId,null);assert.equal(pr.lines[0].costPaise,10000);
 const p=purchaseAndReceive(f,pr);assert.equal(p.totalPaise,100000);
 const direct=f.run('createManualPurchase',{supplierId:f.state.suppliers[0].id,lines:[{materialId:'FABRIC',quantity:5},{materialId:'HARDWARE',quantity:5}]});
 assert.equal(direct.totalPaise,100000);assert.equal(direct.orderId,null);assert.ok(f.state.requisitions.some(r=>r.id===direct.requisitionId));
 f.run('receiveGoods',{purchaseId:direct.id});settle(f,p);settle(f,direct);
 assert.deepEqual(f.state.materials.map(m=>m.stock),[90,25,25]);assert.equal(bankBalance(f.state),24800000);assert.equal(f.state.orders.length,0);
 assert.equal(f.state.supplierInvoices.every(x=>x.status==='Paid'),true);assert.equal(nextSteps(f.state).length,0);
});
test('manual purchase rejects invalid supplier, duplicate material, unknown material and bad quantity without partial records',()=>{
 const f=fixture(),before=structuredClone(f.state);
 for(const input of [
  {supplierId:'missing',lines:[{materialId:'WOOD',quantity:1}]},
  {supplierId:f.state.suppliers[0].id,lines:[{materialId:'WOOD',quantity:1},{materialId:'WOOD',quantity:2}]},
  {supplierId:f.state.suppliers[0].id,lines:[{materialId:'not-found',quantity:1}]},
  {supplierId:f.state.suppliers[0].id,lines:[{materialId:'WOOD',quantity:0}]},
  {supplierId:f.state.suppliers[0].id,lines:[{materialId:'WOOD',quantity:1.5}]},
  {supplierId:f.state.suppliers[0].id,lines:[]}
 ]){assert.throws(()=>f.run('createManualPurchase',input));assert.deepEqual(f.state,before);}
});
test('overlapping orders reserve finished stock FIFO and allow supplemental requisitions if shared materials are consumed',()=>{
 const f=fixture(),first=order(f,80),second=order(f,30);
 assert.equal(availableForOrder(f.state,first),60);assert.equal(availableForOrder(f.state,second),0);
 assert.ok(!f.ready('deliver',second.id));assert.throws(()=>f.run('deliver',{orderId:second.id}),/Only 0/);
 const p1=f.run('planProduction',{orderId:first.id}),p2=f.run('planProduction',{orderId:second.id});assert.equal(p1.quantity,20);assert.equal(p2.quantity,30);
 const request=f.run('createRequisition',{productionId:p2.id});assert.deepEqual(request.lines.map(x=>x.quantity),[40,10,10]);
 assert.throws(()=>f.run('createRequisition',{productionId:p2.id}),/already requested/);
 f.run('produce',{productionId:p1.id});assert.ok(f.ready('createRequisition',p2.id));
 const supplemental=f.run('createRequisition',{productionId:p2.id});assert.deepEqual(supplemental.lines.map(x=>x.quantity),[80,20,20]);
 assert.throws(()=>f.run('createRequisition',{productionId:p2.id}),/already requested/);
 settle(f,purchaseAndReceive(f,request));settle(f,purchaseAndReceive(f,supplemental));
 f.run('produce',{productionId:p2.id});
 deliverAndReceive(f,first);deliverAndReceive(f,second);
 assert.equal(f.state.products[0].stock,0);assert.equal(nextSteps(f.state).length,0);
});
test('rule-based agent can propose a confirmed sales order only in sales/all mode',()=>{
 const f=fixture(),before=structuredClone(f.state);
 const plan=propose(f.state,'Sales','Place a sales order for 100 chairs');
 assert.equal(plan.kind,'proposal');assert.equal(plan.action,'placeOrder');assert.equal(plan.input.quantity,100);
 assert.deepEqual(f.state,before);
 assert.notEqual(propose(f.state,'HR','Place a sales order for 100 chairs').kind,'proposal');
});
