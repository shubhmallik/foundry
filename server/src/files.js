import mongoose from 'mongoose';
import {randomUUID} from 'node:crypto';
import {createStorage,storageConfig,MAX_BYTES,allowedTypes} from './storage.js';
import {createUploadTicket,readUploadTicket} from './upload-ticket.js';
import {key,load} from './store.js';
const File=mongoose.model('WorkspaceFile',new mongoose.Schema({_id:String,workspace:{type:String,index:true},key:{type:String,select:false},name:String,contentType:String,size:Number,checksum:{type:String,select:false},status:{type:String,enum:['Pending','Ready']},documentId:String,documentCode:String},{timestamps:true}));
const publicFile=f=>({id:f._id,name:f.name,contentType:f.contentType,size:f.size,documentId:f.documentId,documentCode:f.documentCode,createdAt:f.createdAt});
export function installFileRoutes(app,storage=createStorage(),{model=File,loadWorkspace=load,env=process.env}={}){
 app.get('/api/files/config',(_,res)=>res.json({...storageConfig(env),maxBytes:MAX_BYTES,allowedTypes:[...allowedTypes]}));
 app.get('/api/files',async(_,res)=>res.json(await model.find({workspace:key,status:'Ready'}).sort('-createdAt').lean().then(rows=>rows.map(publicFile))));
 app.post('/api/files/cors-check',async(req,res)=>{
  const origin=req.get('origin')||env.APP_ORIGIN||`${req.protocol}://${req.get('host')}`;
  res.json(await storage.checkCors(origin));
 });
 app.post('/api/files/upload-url',async(req,res)=>{
  const input=req.body??{};let documentCode='';
  if(input.documentId){const {data}=await loadWorkspace();const doc=['quotes','orders','production','requisitions','purchases','receipts','supplierInvoices','deliveries','invoices','payments','payroll'].flatMap(k=>data[k]??[]).find(x=>x.id===input.documentId);if(!doc)return res.status(400).json({message:'Choose an existing workspace document.'});documentCode=doc.code;}
  const upload=await storage.upload(input);
  const file={_id:randomUUID(),workspace:key,key:upload.key,name:upload.name,contentType:upload.contentType,size:upload.size,checksum:upload.checksum,documentId:input.documentId||'',documentCode};
  // A signed ticket holds the approved plan; MongoDB gets no file record until S3 verifies it.
  const ticket=createUploadTicket(file,{env});
  res.json({file:publicFile(file),ticket,url:upload.url,method:'PUT',headers:upload.headers,expiresIn:upload.expiresIn});
 });
 app.post('/api/files/:id/complete',async(req,res)=>{
  const id=req.params.id;
  const existing=await model.findOne({_id:id,workspace:key}).select('+key +checksum').lean();
  if(existing?.status==='Ready')return res.json(publicFile(existing));
  // Accept older pending records so an in-progress pre-deploy upload can still finish.
  const file=existing??readUploadTicket(req.body?.ticket,id,key,{env});
  await storage.verify(file);
  let ready;
  if(existing){
   ready=await model.findOneAndUpdate({_id:id,workspace:key,status:'Pending'},{$set:{status:'Ready'}},{new:true,runValidators:true}).lean();
   ready??=await model.findOne({_id:id,workspace:key,status:'Ready'}).lean();
  }else{
   try{ready=await model.findOneAndUpdate({_id:id,workspace:key},{$setOnInsert:{...file,status:'Ready'}},{new:true,upsert:true,runValidators:true}).lean();}
   catch(e){if(e.code!==11000)throw e;ready=await model.findOne({_id:id,workspace:key,status:'Ready'}).lean();}
  }
  if(!ready||ready.status!=='Ready')throw Object.assign(new Error('Could not save the verified file. Retry verification.'),{status:409});
  res.json(publicFile(ready));
 });
 app.post('/api/files/:id/download-url',async(req,res)=>{
  const file=await model.findOne({_id:req.params.id,workspace:key,status:'Ready'}).select('+key').lean();if(!file)return res.status(404).json({message:'File not found.'});res.json(await storage.download(file));
 });
}
