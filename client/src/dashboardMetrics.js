const sum=(rows,value)=>rows.reduce((total,row)=>total+(Number(value(row))||0),0);
const list=(state,key)=>Array.isArray(state[key])?state[key]:[];
const dayKey=date=>new Date(date.getTime()+330*60000).toISOString().slice(0,10);
function bucketDate(timestamp,period){
  const date=new Date(timestamp);
  if(!Number.isFinite(date.getTime()))return null;
  const day=dayKey(date);
  if(period==='day')return day;
  const monday=new Date(day+'T00:00:00Z');
  monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));
  return monday.toISOString().slice(0,10);
}
export function cashSeries(state,period='week'){
  const groups=new Map();
  for(const j of list(state,'journal')){
    if(j.debit!=='Bank'&&j.credit!=='Bank')continue;
    const date=bucketDate(j.createdAt,period);
    if(!date)continue;
    const item=groups.get(date)??{date,income:0,outflow:0};
    const amount=Number(j.amountPaise)||0;
    if(j.debit==='Bank')item.income+=amount;
    if(j.credit==='Bank')item.outflow+=amount;
    groups.set(date,item);
  }
  return [...groups.values()].sort((a,b)=>a.date.localeCompare(b.date)).slice(-8);
}
export function dashboardMetrics(state){
  const journal=list(state,'journal'),orders=list(state,'orders'),materials=list(state,'materials');
  const ordersByStatus=[
    {label:'Open',key:'Open',color:'#d6a355'},
    {label:'Delivered',key:'Delivered',color:'#6aaba1'},
    {label:'Invoiced',key:'Invoiced',color:'#7189b5'},
    {label:'Paid',key:'Paid',color:'#6ba65e'},
    {label:'Other',key:'Other',color:'#a5ada6'}
  ].map(x=>({...x,count:orders.filter(o=>x.key==='Other'?!['Open','Delivered','Invoiced','Paid'].includes(o.status):o.status===x.key).length}));
  const income=sum(journal.filter(j=>j.debit==='Bank'),j=>j.amountPaise);
  const outflow=sum(journal.filter(j=>j.credit==='Bank'),j=>j.amountPaise);
  return {
    bank:state.bankPaise??((state.openingBankPaise??0)+income-outflow),
    income,outflow,
    revenue:sum(journal.filter(j=>j.credit==='Sales revenue'),j=>j.amountPaise),
    receivables:sum(list(state,'invoices').filter(x=>x.status==='Unpaid'),x=>x.totalPaise),
    payables:sum(list(state,'supplierInvoices').filter(x=>x.status==='Unpaid'),x=>x.totalPaise),
    orders:orders.length,open:orders.filter(o=>o.status!=='Paid').length,paid:orders.filter(o=>o.status==='Paid').length,ordersByStatus,
    chairs:list(state,'products').find(p=>p.code==='FG-101')?.stock??0,
    capacity:materials.map(m=>({id:m.id,name:m.name,stock:m.stock,unit:m.unit,chairs:m.perChair>0?Math.max(0,Math.floor(m.stock/m.perChair)):0})),
    pipeline:[
      {label:'Quotations',count:list(state,'quotes').length},
      {label:'Sales orders',count:orders.length},
      {label:'Deliveries',count:list(state,'deliveries').length},
      {label:'Customer invoices',count:list(state,'invoices').length},
      {label:'Payments received',count:list(state,'payments').filter(p=>p.direction==='Incoming').length}
    ]
  };
}
