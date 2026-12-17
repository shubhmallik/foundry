import React,{useState} from 'react';
import './order-workflows.css';

const money=p=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format((p??0)/100);

export function WorkQueue({state,department,ask,go,disabled}){
 const allowed={Sales:['sendQuote','convertQuote','planProduction','deliver','customerInvoice','customerPayment'],Procurement:['createRequisition','createPurchaseOrder','receiveGoods','supplierInvoice','supplierPayment'],Production:['planProduction','createRequisition','produce']}[department]??[];
 const steps=state.nextSteps.filter(x=>allowed.includes(x.action));
 const prioritized=[...steps.filter(x=>!['sendQuote','convertQuote'].includes(x.action)),...steps.filter(x=>['sendQuote','convertQuote'].includes(x.action))];
 if(!steps.length)return null;
 return <section className="panel workflow-queue"><div className="workflow-head"><div><h2>Available actions</h2><p>Review a ready transaction to continue.</p></div>{steps.length>5&&<button className="text-button" onClick={()=>go('Dashboard')}>All {steps.length} actions →</button>}</div><div className="queue-list">{prioritized.slice(0,5).map(x=><button key={x.action+JSON.stringify(x.input)} disabled={disabled} className="next-step" onClick={()=>{const supplier=state.suppliers.find(v=>v.id===x.input.supplierId);const req=state.requisitions.find(r=>r.id===x.input.requisitionId);ask({...x,detail:x.action==='createPurchaseOrder'&&supplier&&req?'Supplier: '+supplier.name+' · '+money(req.lines.reduce((n,l)=>n+l.quantity*l.costPaise,0)):undefined});}}><span><small>{x.department}</small>{x.label}</span><span>↗</span></button>)}</div></section>;
}

export function ProcurementEntry({state,ask,disabled}){
 const [quantities,setQuantities]=useState({}),[chosen,setChosen]=useState('');
 const supplier=state.suppliers.find(x=>x.id===chosen)??state.suppliers[0];
 const lines=state.materials.map(m=>({materialId:m.id,quantity:Number(quantities[m.id]??0)})).filter(l=>l.quantity>0);
 const total=lines.reduce((sum,l)=>sum+l.quantity*(state.materials.find(m=>m.id===l.materialId)?.costPaise??0),0);
 const detail=lines.map(l=>l.quantity+' × '+state.materials.find(m=>m.id===l.materialId)?.name).join(' · ');
 return <form className="panel procurement-entry" onSubmit={e=>{
  e.preventDefault();const direct=e.nativeEvent.submitter?.value!=='request';
  if(!lines.length||(direct&&!supplier))return;
  ask({action:direct?'createManualPurchase':'createManualRequisition',input:{lines,...(direct?{supplierId:supplier.id}:{})},label:direct?'Create stock replenishment purchase order':'Create stock replenishment requisition',detail:detail+' · '+money(total)+(direct?' · Supplier: '+supplier.name:'')});
 }}>
  <div className="workflow-head"><div><h2>New material purchase</h2><p>Replenish inventory without a sales order, or raise a requisition for approval.</p></div><span className="workflow-tag">STOCK REPLENISHMENT</span></div>
  <div className="material-entry-grid">{state.materials.map(m=><label key={m.id} className="material-quantity"><strong>{m.name}</strong><small>{m.stock} {m.unit} in stock · {money(m.costPaise)} / {m.unit}</small><input aria-label={'Quantity of '+m.name} type="number" min="0" max="100000" step="1" value={quantities[m.id]??0} onChange={e=>setQuantities(q=>({...q,[m.id]:e.target.value}))}/></label>)}</div>
  <div className="material-entry-bottom"><label>Choose supplier<select value={supplier?.id??''} onChange={e=>setChosen(e.target.value)}>{!supplier&&<option value="">Add a supplier in Master Data</option>}{state.suppliers.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label><div className="purchase-total"><small>Estimated purchase value</small><strong>{money(total)}</strong></div><div className="purchase-actions"><button type="submit" value="request" disabled={disabled||!lines.length}>Raise requisition</button><button type="submit" value="purchase" className="primary" disabled={disabled||!supplier||!lines.length}>Create purchase order ↗</button></div></div>
  <p className="fine">Direct purchase creates a linked requisition and purchase order together. Goods receipt, supplier invoice and payment are separate actions.</p>
 </form>;
}

export function SupplierPicker({suppliers,disabled,onOrder}){
 const [choice,setChoice]=useState('');
 const selected=suppliers.find(v=>v.id===choice)??suppliers[0];
 if(!selected)return <span className="muted">Add a supplier first.</span>;
 return <div className="supplier-picker"><select aria-label="Supplier for requisition" value={selected.id} onChange={e=>setChoice(e.target.value)}>{suppliers.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select><button className="action" disabled={disabled} onClick={()=>onOrder(selected)}>Create PO ↗</button></div>;
}

export function PurchaseTrail({state}){
 const [chosen,setChosen]=useState('');
 const req=state.requisitions.find(x=>x.id===chosen)??state.requisitions[0];
 if(!req)return <section className="panel"><h2>Purchase document flow</h2><p className="muted">Create a purchase requisition in Procurement to trace a purchase here.</p></section>;
 const pos=state.purchases.filter(p=>p.requisitionId===req.id);
 const poIds=new Set(pos.map(p=>p.id));
 const receipts=state.receipts.filter(r=>poIds.has(r.purchaseId));
 const invoices=state.supplierInvoices.filter(i=>poIds.has(i.purchaseId));
 const invoiceIds=new Set(invoices.map(i=>i.id));
 const payments=state.payments.filter(p=>p.direction==='Outgoing'&&invoiceIds.has(p.invoiceId));
 const stages=[['Requisition',[req]],['Purchase order',pos],['Goods receipt',receipts],['Supplier invoice',invoices],['Supplier payment',payments]];
 return <section className="panel purchase-trail"><div className="workflow-head"><div><h2>Purchase document flow</h2><p>Trace procurement independently of sales orders.</p></div></div><label>Purchase requisition<select value={req.id} onChange={e=>setChosen(e.target.value)}>{state.requisitions.map(r=><option key={r.id} value={r.id}>{r.code} · {r.orderId?'Order requirement':'Stock replenishment'}</option>)}</select></label><div className="purchase-flow-grid">{stages.map(([label,docs])=><div className={'purchase-flow-step '+(docs.length?'completed':'')} key={label}><small>{label}</small>{docs.length?docs.map(d=><div key={d.id}><b>{d.code}</b><span>{d.status}</span></div>):<span>Awaiting action</span>}</div>)}</div></section>;
}
