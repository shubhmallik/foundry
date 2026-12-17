import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialState,execute,nextSteps} from '../src/simulation.js';
import {homeScenario} from '../../client/src/homeScenario.js';

const view=s=>homeScenario({...s,nextSteps:nextSteps(s)});
test('homepage reports actual stock and no fabricated order on a fresh reset',()=>{
 const s=initialState(),note=view(s);
 assert.equal(note.title,'READY FOR A NEW ORDER');
 assert.match(note.line,/60 chairs in stock/);
 assert.match(note.line,/No open sales orders/);
 assert.equal(note.page,'Sales');
 s.products[0].stock=24;
 assert.match(view(s).line,/24 chairs in stock/);
});
test('homepage follows demand, shortage, procurement, production, delivery and payment',()=>{
 let s=initialState();
 const run=(a,i)=>{const r=execute(s,a,i);s=r.state;return r.result};
 const q=run('createQuote',{customerId:s.customers[0].id,productId:s.products[0].id,quantity:100,discount:0});
 assert.equal(view(s).title,'SALES PIPELINE');
 run('sendQuote',{quoteId:q.id});const o=run('convertQuote',{quoteId:q.id});
 assert.equal(view(s).title,'100 CHAIRS TO FULFIL');assert.match(view(s).line,/40 chairs short/);assert.equal(view(s).page,'Production');
 const p=run('planProduction',{orderId:o.id});assert.equal(view(s).page,'Procurement');
 const r=run('createRequisition',{productionId:p.id});const po=run('createPurchaseOrder',{requisitionId:r.id,supplierId:s.suppliers[0].id});
 run('receiveGoods',{purchaseId:po.id});const si=run('supplierInvoice',{purchaseId:po.id});run('supplierPayment',{invoiceId:si.id});run('produce',{productionId:p.id});
 assert.match(view(s).line,/100 chairs in stock.*stock covers/);assert.match(view(s).next,/Deliver/);
 run('deliver',{orderId:o.id});assert.equal(view(s).title,'ORDER FULFILMENT IN PROGRESS');assert.match(view(s).line,/0 chairs in stock/);
 const invoice=run('customerInvoice',{orderId:o.id});assert.equal(view(s).page,'Sales');assert.match(view(s).next,/Receive payment/);
 run('customerPayment',{invoiceId:invoice.id});assert.equal(view(s).title,'ORDER CYCLE COMPLETE');assert.match(view(s).line,/1 order paid/);
});
test('scenario accounts for multiple open orders and prioritises actual operational steps',()=>{
 const s=initialState();s.products[0].stock=45;s.orders=[{id:'a',productId:s.products[0].id,quantity:45,status:'Open'},{id:'b',productId:s.products[0].id,quantity:10,status:'Open'}];
 s.nextSteps=[{action:'sendQuote',department:'Sales',label:'Send SQ-0001'},{action:'deliver',department:'Sales',label:'Deliver SO-0001'}];
 const note=homeScenario(s);assert.equal(note.title,'55 CHAIRS TO FULFIL');assert.match(note.line,/10 chairs short/);assert.equal(note.next,'Next: Deliver SO-0001.');
});
test('missing product and offline initial state do not pretend a stock count',()=>{
 const note=homeScenario({});assert.match(note.line,/inventory unavailable/);assert.equal(note.page,'Sales');
});
