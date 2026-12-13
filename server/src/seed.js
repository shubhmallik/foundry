import mongoose from 'mongoose';
import {connect,seed} from './store.js';
import {initialState} from './simulation.js';
try{
 await connect();
 // Read the original starter database. Never change or clear its collections.
 const legacy=mongoose.connection.getClient().db(process.env.LEGACY_DB||'test');
 const s=initialState();
 const [customers,products,quotes,orders]=await Promise.all(['customers','products','quotes','orders'].map(n=>legacy.collection(n).find({}).toArray()));
 const remap=x=>{const o={...x,id:String(x._id)};delete o._id;delete o.__v;for(const field of ['customer','product','quote'])if(o[field]){o[field+'Id']=String(o[field]);delete o[field];}return o;};
 if(customers.length)s.customers=customers.map(remap);
 if(products.length)s.products=products.map(remap);
 s.quotes=quotes.map(remap);s.orders=orders.map(remap);
 for(const q of s.quotes)if(s.orders.some(o=>o.quoteId===q.id))q.status='Converted';
 const row=await seed(s);
 console.log(JSON.stringify({database:mongoose.connection.name,version:row.version,customers:row.data.customers.length,products:row.data.products.length,quotes:row.data.quotes.length,orders:row.data.orders.length,message:'Dedicated simulation ready. Existing simulation and original starter records preserved.'}));
}catch(e){console.error('Seed failed:',e.name,e.code??'Check local MongoDB configuration and network access.');process.exitCode=1;}finally{await mongoose.disconnect();}
