import mongoose from 'mongoose';
import {randomUUID} from 'node:crypto';
import {createStorage,storageConfig,MAX_BYTES,allowedTypes} from './storage.js';
import {key,load} from './store.js';
const File=mongoose.model('WorkspaceFile',new mongoose.Schema({_id:String,workspace:{type:String,index:true},key:{type:String,select:false},name:String,contentType:String,size:Number,checksum:{type:String,select:false},status:{type:String,enum:['Pending','Ready']},documentId:String,documentCode:String},{timestamps:true}));
const publicFile=f=>({id:f._id,name:f.name,contentType:f.contentType,size:f.size,documentId:f.documentId,documentCode:f.documentCode,createdAt:f.createdAt});
export function installFileRoutes(app,storage=createStorage()){
 app.get('/api/files/config',(_,res)=>res.json({...storageConfig(),maxBytes:MAX_BYTES,allowedTypes:[...allowedTypes]}));
 app.get('/api/files',async(_,res)=>res.json(await File.find({workspace:key,status:'Ready'}).sort('-createdAt').lean().then(rows=>rows.map(publicFile))));
 app.post('/api/files/upload-url',async(req,res)=>{
  const input=req.body??{};let documentCode='';
  if(input.documentId){const {data}=await load();const doc=['quotes','orders','production','requisitions','purchases','receipts','supplierInvoices','deliveries','invoices','payments','payroll'].flatMap(k=>data[k]).find(x=>x.id===input.documentId);if(!doc)return res.status(400).json({message:'Choose an existing workspace document.'});documentCode=doc.code;}
  const upload=await storage.upload(input);const file=await File.create({_id:randomUUID(),workspace:key,key:upload.key,name:upload.name,contentType:upload.contentType,size:upload.size,checksum:upload.checksum,status:'Pending',documentId:input.documentId||'',documentCode});
  res.json({file:publicFile(file),url:upload.url,headers:upload.headers,expiresIn:upload.expiresIn});
 });
 app.post('/api/files/:id/complete',async(req,res)=>{
  const file=await File.findOne({_id:req.params.id,workspace:key}).select('+key +checksum').lean();if(!file)return res.status(404).json({message:'Upload not found.'});
  if(file.status!=='Ready'){await storage.verify(file);await File.updateOne({_id:file._id,status:'Pending'},{$set:{status:'Ready'}});}
  res.json(publicFile(file));
 });
 app.post('/api/files/:id/download-url',async(req,res)=>{
  const file=await File.findOne({_id:req.params.id,workspace:key,status:'Ready'}).select('+key').lean();if(!file)return res.status(404).json({message:'File not found.'});res.json(await storage.download(file));
 });
}
