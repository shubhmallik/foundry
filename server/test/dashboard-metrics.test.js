import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dashboardMetrics,cashSeries} from '../../client/src/dashboardMetrics.js';
import {initialState,execute} from '../src/simulation.js';
test('dashboard shows initial balances and empty charts without invented data',()=>{
 const m=dashboardMetrics(initialState());assert.equal(m.bank,25000000);assert.equal(m.revenue,0);assert.equal(m.orders,0);assert.equal(m.chairs,60);assert.deepEqual(m.capacity.map(x=>x.chairs),[20,20,20]);assert.deepEqual(cashSeries(initialState()),[]);
});
test('dashboard measures only actual bank postings and posted sales',()=>{
 let state=initialState();const run=(action,input)=>{const r=execute(state,action,input);state=r.state;return r.result};
 const q=run('createQuote',{customerId:state.customers[0].id,productId:state.products[0].id,quantity:10,discount:0});run('sendQuote',{quoteId:q.id});const o=run('convertQuote',{quoteId:q.id});
 assert.equal(dashboardMetrics(state).revenue,0);
 run('deliver',{orderId:o.id});const invoice=run('customerInvoice',{orderId:o.id});
 assert.equal(dashboardMetrics(state).receivables,2000000);
 run('customerPayment',{invoiceId:invoice.id});
 const m=dashboardMetrics(state);assert.equal(m.bank,27000000);assert.equal(m.revenue,2000000);assert.equal(m.income,2000000);assert.equal(m.outflow,0);assert.equal(m.receivables,0);assert.equal(m.paid,1);assert.equal(m.chairs,50);
 assert.equal(cashSeries(state).reduce((n,r)=>n+r.income,0),2000000);
});
test('cash buckets follow IST and week start; invalid dates are ignored',()=>{
 const state={journal:[{debit:'Bank',credit:'Accounts receivable',amountPaise:100000,createdAt:'2026-12-13T20:00:00Z'},{debit:'Accounts payable',credit:'Bank',amountPaise:25000,createdAt:'2026-12-14T10:00:00Z'},{debit:'Sales expense',credit:'Bank',amountPaise:10,createdAt:'bad'}]};
 assert.deepEqual(cashSeries(state,'day'),[{date:'2026-12-14',income:100000,outflow:25000}]);assert.deepEqual(cashSeries(state,'week'),[{date:'2026-12-14',income:100000,outflow:25000}]);
});
