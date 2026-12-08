import mongoose from 'mongoose';
import {Customer,Product} from './models.js';
if(!process.env.MONGODB_URI)throw new Error('Set MONGODB_URI in server/.env.');
await mongoose.connect(process.env.MONGODB_URI);
try{
 await Promise.all([Customer.init(),Product.init()]);
 const customers=['Reliance Retail (demo)','Flipkart Wholesale (demo)','Local Traders Co-op','Northstar Offices','Oak & Co.','Metro Workspaces','Urban Interiors','Westside Furnishings','Cedar Studio','Civic Offices'];
 const products=[['Office Chair',2000,60],['Office Desk',5000,24],['Storage Cabinet',7500,15],['Bookshelf',3500,32],['Meeting Table',12000,8]];
 for(const [i,name] of customers.entries())await Customer.updateOne({code:`C-${2001+i}`},{$setOnInsert:{name}},{upsert:true});
 for(const [i,[name,price,stock]] of products.entries())await Product.updateOne({code:`FG-${101+i}`},{$setOnInsert:{name,pricePaise:price*100,stock}},{upsert:true});
 console.log('Seed complete: 10 customers and 5 products. Existing records preserved.');
}finally{await mongoose.disconnect();}
