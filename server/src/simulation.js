import {randomUUID} from 'node:crypto';
import {quoteTotal, validateQuote} from './domain.js';
import {buildSampleState} from './demo-data.js';
const uid = () => randomUUID();
const fail = message => { throw Object.assign(new Error(message), {status:409}); };
export const commands = ['createQuote','sendQuote','convertQuote','placeOrder','planProduction','createRequisition','createManualRequisition','createManualPurchase','createPurchaseOrder','receiveGoods','supplierInvoice','supplierPayment','produce','deliver','customerInvoice','customerPayment','addCustomer','addSupplier','addEmployee','recordAttendance','runPayroll','resetDemo','loadSampleData'];
export function initialState() {
 return {schema:1,company:'Astra Furniture',customers:[{id:uid(),code:'C-2001',name:'Northstar Offices'}],products:[{id:uid(),code:'FG-101',name:'Office Chair',pricePaise:200000,stock:60}],suppliers:[{id:uid(),code:'V-1001',name:'Timber & Textile Supply'}],materials:[{id:'WOOD',name:'Hardwood component',unit:'piece',stock:80,costPaise:10000,perChair:4},{id:'FABRIC',name:'Upholstery kit',unit:'kit',stock:20,costPaise:15000,perChair:1},{id:'HARDWARE',name:'Hardware kit',unit:'kit',stock:20,costPaise:5000,perChair:1}],employees:[{id:uid(),code:'E-101',name:'Aarav Sharma',department:'Production',salaryPaise:2500000},{id:uid(),code:'E-102',name:'Meera Rao',department:'Finance',salaryPaise:3000000}],attendance:[],payroll:[],quotes:[],orders:[],production:[],requisitions:[],purchases:[],receipts:[],supplierInvoices:[],deliveries:[],invoices:[],payments:[],movements:[],journal:[],activity:[],openingBankPaise:25000000};
}
const find = (list,id,label) => list.find(x=>x.id===id) ?? fail(`${label} not found.`);
const whole = (n,max=100000) => {if(!Number.isSafeInteger(n)||n<1||n>max)fail(`Enter a whole number from 1 to ${max}.`);return n;};
const name = n => {if(typeof n!=='string'||!n.trim()||n.length>120)fail('Name must contain 1–120 characters.');return n.trim();};
const doc = (s,collection,prefix,data) => {const row={id:uid(),code:`${prefix}-${String(s[collection].length+1).padStart(4,'0')}`,createdAt:new Date().toISOString(),...data};s[collection].push(row);return row;};
export function bankBalance(s){return s.openingBankPaise+s.journal.reduce((n,j)=>n+(j.debit==='Bank'?j.amountPaise:0)-(j.credit==='Bank'?j.amountPaise:0),0);}
function post(s,debit,credit,amountPaise,sourceId){if(!Number.isSafeInteger(amountPaise)||amountPaise<0)fail('Invalid journal amount.');doc(s,'journal','JE',{debit,credit,amountPaise,sourceId});}
function movement(s,item,quantity,sourceId){item.stock+=quantity;if(item.stock<0)fail('Insufficient stock.');doc(s,'movements','MV',{itemId:item.id,itemName:item.name,quantity,balance:item.stock,sourceId});}
const has = (list,key,id) => list.some(x=>x[key]===id);
export function shortages(s,production){return s.materials.map(m=>({...m,required:m.perChair*production.quantity,shortage:Math.max(0,m.perChair*production.quantity-m.stock)}));}
// Open orders reserve finished stock in order of creation. This prevents a later
// order from taking stock promised to an earlier order.
export function availableForOrder(s,o){
 const p=find(s.products,o.productId,'Product');
 const index=s.orders.findIndex(x=>x.id===o.id);
 const earlier=s.orders.slice(0,index<0?0:index).filter(x=>x.status==='Open'&&x.productId===o.productId).reduce((n,x)=>n+x.quantity,0);
 return Math.max(0,p.stock-earlier);
}
const activePlan=(s,id)=>s.production.find(p=>p.orderId===id&&p.status==='Planned');
export function requisitionLines(s,p){
 const outstanding=s.requisitions.filter(r=>r.productionId===p.id&&(r.status==='Requested'||s.purchases.some(po=>po.requisitionId===r.id&&po.status==='Ordered')));
 return shortages(s,p).map(m=>({materialId:m.id,quantity:Math.max(0,m.shortage-outstanding.flatMap(r=>r.lines).filter(l=>l.materialId===m.id).reduce((n,l)=>n+l.quantity,0)),costPaise:m.costPaise})).filter(l=>l.quantity>0);
}
function manualLines(s,input){
 if(!Array.isArray(input.lines)||!input.lines.length||input.lines.length>s.materials.length)fail('Choose at least one raw material and enter a positive quantity.');
 const used=new Set();
 return input.lines.map(l=>{
  if(!l||typeof l!=='object')fail('Invalid material line.');
  const m=find(s.materials,l.materialId,'Material');
  if(used.has(m.id))fail('Use each material only once.');
  used.add(m.id);
  return {materialId:m.id,quantity:whole(l.quantity),costPaise:m.costPaise};
 });
}

export function execute(current,action,input={}) {
 if(!commands.includes(action))fail('Unknown action.');
 let s=structuredClone(current), result;
 const order=()=>find(s.orders,input.orderId,'Sales order');
 switch(action){
 case 'createQuote': {const customer=find(s.customers,input.customerId,'Customer'),product=find(s.products,input.productId,'Product');if(product.code!=='FG-101')fail('The classroom production workflow supports Office Chair (FG-101).');const price=input.unitPricePaise??product.pricePaise;if(!Number.isSafeInteger(price)||price<=0)fail('Unit price must be a positive amount in whole paise.');let total;try{total=quoteTotal(price,input.quantity,input.discount??0);}catch(e){fail(e.message);}result=doc(s,'quotes','SQ',{customerId:customer.id,productId:product.id,quantity:input.quantity,discount:input.discount??0,unitPricePaise:price,totalPaise:total,status:'Draft'});break;}
 case 'sendQuote': result=find(s.quotes,input.quoteId,'Quotation');if(result.status!=='Draft')fail('Only draft quotations can be sent.');result.status='Sent';break;
 case 'convertQuote': {const q=find(s.quotes,input.quoteId,'Quotation');if(q.status!=='Sent')fail('Send the quotation first.');if(has(s.orders,'quoteId',q.id))fail('This quotation already has a sales order.');result=doc(s,'orders','SO',{quoteId:q.id,customerId:q.customerId,productId:q.productId,quantity:q.quantity,totalPaise:q.totalPaise,status:'Open'});q.status='Converted';break;}
 case 'placeOrder': {
  // A confirmed order has a linked quotation; all three stages are committed
  // atomically by the API's existing version-checked save.
  const q=execute(s,'createQuote',input);const sent=execute(q.state,'sendQuote',{quoteId:q.result.id});const converted=execute(sent.state,'convertQuote',{quoteId:q.result.id});s=converted.state;result=converted.result;break;
 }
 case 'planProduction': {const o=order();if(o.status!=='Open'||activePlan(s,o.id))fail('Production is already planned or the order is closed.');const p=find(s.products,o.productId,'Product');const qty=Math.max(0,o.quantity-availableForOrder(s,o));if(!qty)fail('Stock covers this order; proceed to delivery.');result=doc(s,'production','PRD',{orderId:o.id,productId:p.id,quantity:qty,status:'Planned'});break;}
 case 'createRequisition': {const p=find(s.production,input.productionId,'Production plan');if(p.status!=='Planned')fail('Production is already completed.');const lines=requisitionLines(s,p);if(!lines.length)fail('Materials are available or already requested; receive outstanding purchases before production.');result=doc(s,'requisitions','PR',{productionId:p.id,orderId:p.orderId,lines,status:'Requested'});break;}
 case 'createManualRequisition': {
  result=doc(s,'requisitions','PR',{productionId:null,orderId:null,requestType:'Stock replenishment',lines:manualLines(s,input),status:'Requested'});break;
 }
 case 'createManualPurchase': {
  const supplier=find(s.suppliers,input.supplierId,'Supplier');
  const request=execute(s,'createManualRequisition',{lines:input.lines});
  const purchase=execute(request.state,'createPurchaseOrder',{requisitionId:request.result.id,supplierId:supplier.id});
  s=purchase.state;result=purchase.result;break;
 }
 case 'createPurchaseOrder': {const pr=find(s.requisitions,input.requisitionId,'Requisition');if(pr.status!=='Requested')fail('A purchase order already exists.');const vendor=find(s.suppliers,input.supplierId,'Supplier');result=doc(s,'purchases','PO',{requisitionId:pr.id,orderId:pr.orderId,supplierId:vendor.id,lines:pr.lines,totalPaise:pr.lines.reduce((n,l)=>n+l.quantity*l.costPaise,0),status:'Ordered'});pr.status='Ordered';break;}
 case 'receiveGoods': {const po=find(s.purchases,input.purchaseId,'Purchase order');if(po.status!=='Ordered')fail('Goods have already been received.');result=doc(s,'receipts','GR',{purchaseId:po.id,orderId:po.orderId,lines:po.lines,status:'Received'});for(const l of po.lines)movement(s,find(s.materials,l.materialId,'Material'),l.quantity,result.id);po.status='Received';post(s,'Raw materials','Goods received clearing',po.totalPaise,result.id);break;}
 case 'supplierInvoice': {const po=find(s.purchases,input.purchaseId,'Purchase order');if(po.status!=='Received')fail('Receive goods first.');if(has(s.supplierInvoices,'purchaseId',po.id))fail('Supplier invoice already exists.');result=doc(s,'supplierInvoices','SI',{purchaseId:po.id,orderId:po.orderId,supplierId:po.supplierId,totalPaise:po.totalPaise,status:'Unpaid'});post(s,'Goods received clearing','Accounts payable',po.totalPaise,result.id);break;}
 case 'supplierPayment': {const inv=find(s.supplierInvoices,input.invoiceId,'Supplier invoice');if(inv.status!=='Unpaid')fail('This invoice is already paid.');if(bankBalance(s)<inv.totalPaise)fail('Insufficient bank balance.');result=doc(s,'payments','PAY',{invoiceId:inv.id,orderId:inv.orderId,direction:'Outgoing',totalPaise:inv.totalPaise,status:'Paid'});inv.status='Paid';post(s,'Accounts payable','Bank',inv.totalPaise,result.id);break;}
 case 'produce': {const p=find(s.production,input.productionId,'Production plan');if(p.status!=='Planned')fail('Production is already completed.');const required=shortages(s,p);if(required.some(m=>m.shortage))fail('Material shortage: receive the missing materials first.');const cost=required.reduce((n,m)=>n+m.required*m.costPaise,0);for(const m of required)movement(s,find(s.materials,m.id,'Material'),-m.required,p.id);movement(s,find(s.products,p.productId,'Product'),p.quantity,p.id);p.status='Completed';p.completedAt=new Date().toISOString();post(s,'Finished goods','Raw materials',cost,p.id);result=p;break;}
 case 'deliver': {const o=order();if(o.status!=='Open')fail('This order has already been delivered.');const p=find(s.products,o.productId,'Product');if(activePlan(s,o.id))fail('Complete the open production plan before delivery.');const available=availableForOrder(s,o);if(available<o.quantity)fail(`Only ${available} chairs available for this order. Plan and complete production first.`);result=doc(s,'deliveries','DL',{orderId:o.id,quantity:o.quantity,status:'Delivered'});movement(s,p,-o.quantity,result.id);o.status='Delivered';const unitCost=s.materials.reduce((n,m)=>n+m.perChair*m.costPaise,0);post(s,'Cost of goods sold','Finished goods',unitCost*o.quantity,result.id);break;}
 case 'customerInvoice': {const o=order();if(o.status!=='Delivered')fail('Deliver the order before invoicing.');if(has(s.invoices,'orderId',o.id))fail('Customer invoice already exists.');result=doc(s,'invoices','INV',{orderId:o.id,customerId:o.customerId,totalPaise:o.totalPaise,status:'Unpaid'});post(s,'Accounts receivable','Sales revenue',o.totalPaise,result.id);o.status='Invoiced';break;}
 case 'customerPayment': {const inv=find(s.invoices,input.invoiceId,'Customer invoice');if(inv.status!=='Unpaid')fail('This invoice is already paid.');result=doc(s,'payments','REC',{invoiceId:inv.id,orderId:inv.orderId,direction:'Incoming',totalPaise:inv.totalPaise,status:'Received'});inv.status='Paid';find(s.orders,inv.orderId,'Sales order').status='Paid';post(s,'Bank','Accounts receivable',inv.totalPaise,result.id);break;}
 case 'addCustomer':result=doc(s,'customers','C',{name:name(input.name)});break;
 case 'addSupplier':result=doc(s,'suppliers','V',{name:name(input.name)});break;
 case 'addEmployee':result=doc(s,'employees','E',{name:name(input.name),department:name(input.department),salaryPaise:whole(input.salaryPaise,100000000)});break;
 case 'recordAttendance': {find(s.employees,input.employeeId,'Employee');if(!/^\d{4}-\d{2}-\d{2}$/.test(input.date??'')||!Number.isFinite(Date.parse(input.date))||new Date(input.date).toISOString().slice(0,10)!==input.date)fail('Enter a valid attendance date.');if(!['Present','Absent','Leave'].includes(input.status))fail('Choose Present, Absent or Leave.');if(s.attendance.some(x=>x.employeeId===input.employeeId&&x.date===input.date))fail('Attendance already recorded for this date.');result=doc(s,'attendance','ATT',{employeeId:input.employeeId,date:input.date,status:input.status});break;}
 case 'runPayroll': {if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month??''))fail('Choose a valid payroll month.');if(has(s.payroll,'month',input.month))fail('Payroll already posted for this month.');const total=s.employees.reduce((n,e)=>n+e.salaryPaise,0);if(bankBalance(s)<total)fail('Insufficient bank balance.');result=doc(s,'payroll','SAL',{month:input.month,totalPaise:total,employees:s.employees.map(e=>({employeeId:e.id,salaryPaise:e.salaryPaise})),status:'Paid'});post(s,'Salary expense','Bank',total,result.id);break;}
 case 'loadSampleData':if(input.confirmation!=='LOAD SAMPLE DATA')fail('Type LOAD SAMPLE DATA to replace the classroom state with sample history.');s=buildSampleState({initialState,execute});result={id:uid(),code:'SAMPLE',status:'Ready'};break;
 case 'resetDemo':if(input.confirmation!=='RESET DEMO')fail('Type RESET DEMO to reset this simulation.');s=initialState();result={id:uid(),code:'RESET',status:'Ready'};break;
 }
 doc(s,'activity','EV',{action,documentId:result.id,documentCode:result.code,message:describe(action),department:department(action)});
 return {state:s,result};
}
export function department(a){return /Quote|convert|placeOrder|deliver|customer/.test(a)?'Sales':/Purchase|Requisition|Goods|supplier/.test(a)?'Procurement':/Production|produce/.test(a)?'Production':/Employee|Attendance|Payroll/.test(a)?'HR':'Workspace';}
export function describe(a){return ({createQuote:'Quotation created',sendQuote:'Quotation marked sent (simulation)',convertQuote:'Sales order created',placeOrder:'Confirmed sales order placed',planProduction:'Production planned',createRequisition:'Material shortage requisitioned',createManualRequisition:'Stock replenishment requisition created',createManualPurchase:'Stock replenishment purchase order created',createPurchaseOrder:'Purchase order issued',receiveGoods:'Materials received into inventory',supplierInvoice:'Supplier invoice posted',supplierPayment:'Supplier payment recorded',produce:'Chairs produced; materials consumed',deliver:'Customer delivery posted',customerInvoice:'Customer invoice posted',customerPayment:'Customer payment received',addCustomer:'Customer added',addSupplier:'Supplier added',addEmployee:'Employee added',recordAttendance:'Attendance recorded',runPayroll:'Payroll paid',resetDemo:'Demo reset; previous state archived',loadSampleData:'Sample history loaded; previous state archived'})[a]??a;}
export function nextSteps(s){
 const steps=[];const add=(action,input,label)=>steps.push({action,input,label,department:department(action)});
 for(const q of s.quotes){if(q.status==='Draft')add('sendQuote',{quoteId:q.id},`Send ${q.code}`);if(q.status==='Sent')add('convertQuote',{quoteId:q.id},`Convert ${q.code} to an order`);}
 for(const o of s.orders){const p=activePlan(s,o.id),product=s.products.find(x=>x.id===o.productId);if(o.status==='Open'&&product){if(p){if(shortages(s,p).some(x=>x.shortage)){if(requisitionLines(s,p).length)add('createRequisition',{productionId:p.id},`Request missing materials for ${p.code}`);}else add('produce',{productionId:p.id},`Produce ${p.quantity} chairs for ${o.code}`);}else if(availableForOrder(s,o)>=o.quantity)add('deliver',{orderId:o.id},`Deliver ${o.code}`);else add('planProduction',{orderId:o.id},`Plan shortage for ${o.code}`);}if(o.status==='Delivered')add('customerInvoice',{orderId:o.id},`Invoice ${o.code}`);}
 for(const pr of s.requisitions)if(pr.status==='Requested'&&s.suppliers.length)add('createPurchaseOrder',{requisitionId:pr.id,supplierId:s.suppliers[0].id},`Order materials for ${pr.code}`);
 for(const po of s.purchases){if(po.status==='Ordered')add('receiveGoods',{purchaseId:po.id},`Receive ${po.code}`);if(po.status==='Received'&&!has(s.supplierInvoices,'purchaseId',po.id))add('supplierInvoice',{purchaseId:po.id},`Post supplier invoice for ${po.code}`);}
 for(const inv of s.supplierInvoices)if(inv.status==='Unpaid')add('supplierPayment',{invoiceId:inv.id},`Pay ${inv.code}`);
 for(const inv of s.invoices)if(inv.status==='Unpaid')add('customerPayment',{invoiceId:inv.id},`Receive payment for ${inv.code}`);
 return steps;
}
export function propose(s,mode,message){
 const text=String(message??'').toLowerCase();const steps=nextSteps(s);const filtered=mode==='All departments'?steps:steps.filter(x=>x.department===mode||(mode==='Finance'&&/Invoice|Payment/.test(x.action))||(mode==='Inventory'&&['receiveGoods','produce','deliver'].includes(x.action)));
 if(/status|summary|stock|balance|help/.test(text))return {kind:'read',reply:`${s.orders.length} sales orders · ${s.products.find(p=>p.code==='FG-101')?.stock??0} chairs in stock · bank ₹${(bankBalance(s)/100).toLocaleString('en-IN')}. ${filtered.length?`Next: ${filtered[0].label}.`:'No pending actions in this mode.'}`};
 if((mode==='HR'||mode==='All departments')&&/payroll|salar/.test(text)){
  const month=text.match(/\b(\d{4}-(?:0[1-9]|1[0-2]))\b/)?.[1];
  if(!month)return {kind:'read',reply:'Specify the payroll month as YYYY-MM, for example: Run payroll for 2026-12.'};
  if(s.payroll.some(p=>p.month===month))return {kind:'read',reply:`Payroll for ${month} is already posted.`};
  return {kind:'proposal',action:'runPayroll',input:{month},label:`Pay all employee salaries for ${month}`};
 }
 let candidates=filtered;
 const intent=[[/place (?:a |an )?(?:sales |customer )?order|create (?:a |an )?sales order/,'placeOrder'],[/quot|offer/,'createQuote'],[/send/,'sendQuote'],[/convert|sales order/,'convertQuote'],[/plan|shortage/,'planProduction'],[/requisition|request material/,'createRequisition'],[/purchase order|buy|order material/,'createPurchaseOrder'],[/goods|receive material/,'receiveGoods'],[/supplier invoice/,'supplierInvoice'],[/pay supplier|pay si-/,'supplierPayment'],[/produce|manufacture|build/,'produce'],[/deliver|ship/,'deliver'],[/invoice/,'customerInvoice'],[/payment|collect/,'customerPayment']].find(([re])=>re.test(text));
 if(['createQuote','placeOrder'].includes(intent?.[1])&&(mode==='All departments'||mode==='Sales')){const qty=Number(text.match(/\b(\d+)\b/)?.[1]??100);const product=s.products.find(p=>p.code==='FG-101');if(!s.customers.length||!product)return {kind:'read',reply:'Add a customer and an Office Chair product first.'};return {kind:'proposal',action:intent[1],input:{customerId:s.customers[0].id,productId:product.id,quantity:qty,discount:0},label:`${intent[1]==='placeOrder'?'Place an order':'Create an offer'} for ${qty} chairs for ${s.customers[0].name}`};}
 if(intent)candidates=filtered.filter(x=>x.action===intent[1]);
 const selected=candidates[0];return selected?{kind:'proposal',...selected}:{kind:'read',reply:`No matching action is ready in ${mode}. ${filtered[0]?`Next available: ${filtered[0].label}.`:'Create a quotation to start, or choose another department.'}`};
}
