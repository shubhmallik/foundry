import express from 'express';
import mongoose from 'mongoose';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
import {Customer,Product,Quote,Order} from './models.js';
import {quoteTotal,validateQuote} from './domain.js';
const app=express(); app.use(express.json({limit:'32kb'}));
const id=(prefix)=>`${prefix}-${randomUUID().slice(0,8).toUpperCase()}`;
const http=(status,message)=>Object.assign(new Error(message),{status});
const validId=(value)=>{if(!mongoose.isObjectIdOrHexString(value))throw http(400,'Invalid document ID.');return value;};
const populated=(query)=>query.populate('customer product');
app.get('/api/health',(_,res)=>res.json({database:mongoose.connection.readyState===1?'connected':'disconnected'}));
app.get('/api/master',async(_,res)=>{const [customers,products]=await Promise.all([Customer.find().sort('code').lean(),Product.find().sort('code').lean()]);res.json({customers,products});});
app.get('/api/quotes',async(_,res)=>{const [quotes,orders]=await Promise.all([populated(Quote.find().sort('-createdAt')).lean(),Order.find().select('quote code').lean()]);const byQuote=new Map(orders.map(o=>[String(o.quote),o.code]));res.json(quotes.map(q=>({...q,status:byQuote.has(String(q._id))?'Converted':q.status,orderCode:byQuote.get(String(q._id))})));});
app.get('/api/orders',async(_,res)=>res.json(await populated(Order.find().sort('-createdAt')).populate('quote','code').lean()));
app.post('/api/quotes',async(req,res)=>{const {customerId,productId,quantity,discount=0}=req.body??{};try{validateQuote(quantity,discount);}catch(e){throw http(400,e.message);}const [customer,product]=await Promise.all([Customer.findById(validId(customerId)),Product.findById(validId(productId))]);if(!customer||!product)throw http(404,'Customer or product not found.');const q=await Quote.create({code:id('SQ'),customer:customer._id,product:product._id,quantity,discount,unitPricePaise:product.pricePaise,totalPaise:quoteTotal(product.pricePaise,quantity,discount)});res.status(201).json(q);});
app.post('/api/quotes/:id/send',async(req,res)=>{const q=await Quote.findByIdAndUpdate(validId(req.params.id),{$set:{status:'Sent'}},{new:true});if(!q)throw http(404,'Quotation not found.');res.json(q);});
app.post('/api/quotes/:id/convert',async(req,res)=>{const q=await Quote.findById(validId(req.params.id));if(!q)throw http(404,'Quotation not found.');if(q.status!=='Sent')throw http(409,'Send the quotation before converting.');const {customer,product,quantity,discount,unitPricePaise,totalPaise}=q;let order;try{order=await Order.findOneAndUpdate({quote:q._id},{$setOnInsert:{code:id('SO'),quote:q._id,customer,product,quantity,discount,unitPricePaise,totalPaise,status:'Open'}},{upsert:true,new:true,runValidators:true,setDefaultsOnInsert:true});}catch(e){if(e.code!==11000)throw e;order=await Order.findOne({quote:q._id});if(!order)throw e;}res.json(order);});
app.use('/api',(_,res)=>res.status(404).json({message:'API route not found.'}));
const dist=fileURLToPath(new URL('../../client/dist/',import.meta.url));if(existsSync(dist)){app.use(express.static(dist));app.get('/{*path}',(_,res)=>res.sendFile(dist+'index.html'));}
app.use((err,req,res,next)=>{console.error(err.message);res.status(err.status??(err.name==='ValidationError'?400:500)).json({message:err.status||err.name==='ValidationError'?err.message:'Server error. Check the server logs.'});});
if(!process.env.MONGODB_URI){console.error('Set MONGODB_URI in server/.env first.');process.exit(1);}
await mongoose.connect(process.env.MONGODB_URI);await Promise.all([Customer.init(),Product.init(),Quote.init(),Order.init()]);app.listen(Number(process.env.PORT)||4000,'127.0.0.1',()=>console.log('Foundry API ready on localhost.'));
