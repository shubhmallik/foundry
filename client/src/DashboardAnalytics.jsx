import React,{useState} from 'react';
import {cashSeries,dashboardMetrics} from './dashboardMetrics.js';
import './dashboard.css';

const money=paise=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2}).format((paise??0)/100);
const dateLabel=day=>new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(day+'T00:00:00Z'));
const shortMoney=paise=>{
  const n=paise/100;
  if(n>=10000000)return '₹'+(n/10000000).toLocaleString('en-IN',{maximumFractionDigits:1})+'Cr';
  if(n>=100000)return '₹'+(n/100000).toLocaleString('en-IN',{maximumFractionDigits:1})+'L';
  if(n>=1000)return '₹'+(n/1000).toLocaleString('en-IN',{maximumFractionDigits:1})+'k';
  return money(paise);
};
function Kpi({label,value,detail,onClick}){
  return <button className="analytics-kpi" onClick={onClick}><span>{label}<i aria-hidden="true">↗</i></span><strong>{value}</strong><small>{detail}</small></button>;
}
function CashFlow({state,metrics}){
  const [period,setPeriod]=useState('week'),[selected,setSelected]=useState(null);
  const points=cashSeries(state,period);
  const current=points.find(p=>p.date===selected)??points.at(-1);
  const max=Math.max(1,...points.flatMap(p=>[p.income,p.outflow]));
  const power=10**Math.floor(Math.log10(max));
  const ceiling=Math.ceil(max/power)*power;
  const labels=[ceiling,ceiling/2,0];
  return <section className="analytics-card cash-card">
    <div className="analytics-heading"><div><h2>Cash movement</h2><p>Actual bank postings · receipts and payments</p></div><div className="chart-toggle" aria-label="Cash chart interval">{['day','week'].map(p=><button key={p} aria-pressed={period===p} onClick={()=>{setPeriod(p);setSelected(null);}}>{p==='day'?'Day':'Week'}</button>)}</div></div>
    <div className="cash-summary"><div><small><i className="legend-dot cash-in"/> Cash in</small><strong>{money(metrics.income)}</strong></div><div><small><i className="legend-dot cash-out"/> Cash out</small><strong>{money(metrics.outflow)}</strong></div></div>
    {points.length?<><div className="cash-chart" aria-label="Cash flow bar chart">
      <div className="cash-axis">{labels.map((n,i)=><span key={i}>{shortMoney(n)}</span>)}</div>
      <div className="cash-plot"><div className="plot-lines" aria-hidden="true"><i/><i/><i/></div><div className="cash-groups" style={{gridTemplateColumns:'repeat('+points.length+',minmax(0,1fr))'}}>{points.map(p=><button type="button" className={'cash-group '+(current?.date===p.date?'active':'')} key={p.date} onClick={()=>setSelected(p.date)} onFocus={()=>setSelected(p.date)} aria-label={`${period==='week'?'Week of ':''}${dateLabel(p.date)}: receipts ${money(p.income)}, payments ${money(p.outflow)}`} title={`${dateLabel(p.date)}: ${money(p.income)} in · ${money(p.outflow)} out`}><div className="cash-pair"><span className="cash-bar cash-in" style={{height:100*p.income/ceiling+'%'}}/><span className="cash-bar cash-out" style={{height:100*p.outflow/ceiling+'%'}}/></div><small>{dateLabel(p.date)}</small></button>)}</div></div>
    </div><div className="cash-detail" aria-live="polite"><span>{period==='week'?'Week of ':''}{dateLabel(current.date)}</span><span>{money(current.income)} received · {money(current.outflow)} paid</span></div><p className="chart-foot">Up to 8 latest {period==='week'?'posting weeks':'posting days'} · click a bar for exact amounts.</p></>:<div className="chart-empty dark-empty"><div className="empty-grid" aria-hidden="true"/><p>No bank postings yet. Complete a supplier or customer payment to see cash flow.</p></div>}
  </section>;
}
function OrderStatus({metrics,go}){
  let cursor=0;
  const segments=metrics.ordersByStatus.filter(o=>o.count).map(o=>{const start=cursor;cursor+=o.count/metrics.orders*100;return o.color+' '+start+'% '+cursor+'%';}).join(', ');
  const percent=metrics.orders?Math.round(metrics.paid/metrics.orders*100):0;
  return <section className="analytics-card status-card"><div className="analytics-heading"><div><h2>Order status</h2><p>Sales order lifecycle</p></div><button className="chart-link" onClick={()=>go('Sales')} aria-label="Open Sales">↗</button></div>
    <div className="order-ring" role="img" aria-label={`${metrics.orders} total sales orders; ${metrics.paid} paid`} style={{background:segments?'conic-gradient('+segments+')':'#e7ecdf'}}><div><strong>{metrics.orders}</strong><span>Total orders</span></div></div>
    <div className="status-summary"><strong>{percent}%</strong> paid <span>· {metrics.open} not yet paid</span></div>
    <div className="status-legend">{metrics.ordersByStatus.filter(x=>x.key!=='Other'||x.count).map(x=><div key={x.key}><i style={{background:x.color}}/><span>{x.label}</span><b>{x.count}</b></div>)}</div>
  </section>;
}
function Capacity({metrics,go}){
  const max=Math.max(1,...metrics.capacity.map(c=>c.chairs));
  const limit=metrics.capacity.length?Math.min(...metrics.capacity.map(c=>c.chairs)):0;
  return <section className="analytics-card"><div className="analytics-heading"><div><h2>Materials on hand</h2><p>How many additional chairs current components can make</p></div><button className="chart-link" onClick={()=>go('Inventory')} aria-label="Open Inventory">↗</button></div>
    <div className="capacity-total"><strong>{limit}</strong><span>chairs possible from current raw materials</span></div>
    <div className="analytics-bars">{metrics.capacity.map(c=><div className="analytics-bar-row" key={c.id}><div><span>{c.name}</span><b>{c.stock} {c.unit}{c.stock===1?'':'s'}</b></div><div className="bar-track" role="img" aria-label={c.name+' can support '+c.chairs+' chairs'}><span style={{width:c.chairs/max*100+'%'}}/></div><small>{c.chairs} chair equivalent</small></div>)}</div>
  </section>;
}
function Pipeline({metrics,go}){
 const max=Math.max(1,...metrics.pipeline.map(p=>p.count));
 return <section className="analytics-card"><div className="analytics-heading"><div><h2>Sales document flow</h2><p>Records created at each stage</p></div><button className="chart-link" onClick={()=>go('Document flow')} aria-label="Open Document Flow">↗</button></div>
 <div className="analytics-bars pipeline-bars">{metrics.pipeline.map((p,i)=><div className="analytics-bar-row" key={p.label}><div><span>{p.label}</span><b>{p.count}</b></div><div className="bar-track" role="img" aria-label={p.label+': '+p.count}><span className={'pipeline-'+i} style={{width:p.count/max*100+'%'}}/></div></div>)}</div>
 </section>;
}
export default function DashboardAnalytics({state,go}){
 const m=dashboardMetrics(state);
 return <div className="dashboard-analytics">
   <div className="analytics-kpis">
    <Kpi label="Bank balance" value={money(m.bank)} detail="Current simulated balance" onClick={()=>go('Finance')}/>
    <Kpi label="Sales revenue" value={money(m.revenue)} detail="Posted customer invoices" onClick={()=>go('Finance')}/>
    <Kpi label="Sales orders" value={m.orders} detail={m.open+' not yet paid · '+m.paid+' paid'} onClick={()=>go('Sales')}/>
    <Kpi label="Finished chairs" value={m.chairs} detail="Available inventory · FG-101" onClick={()=>go('Inventory')}/>
   </div>
   <div className="analytics-grid main-charts"><CashFlow state={state} metrics={m}/><OrderStatus metrics={m} go={go}/></div>
   <div className="analytics-finance-strip"><div><span>Accounts receivable</span><strong>{money(m.receivables)}</strong></div><div><span>Accounts payable</span><strong>{money(m.payables)}</strong></div><button className="text-button" onClick={()=>go('Finance')}>View finance register →</button></div>
   <div className="analytics-grid secondary-charts"><Capacity metrics={m} go={go}/><Pipeline metrics={m} go={go}/></div>
 </div>;
}
