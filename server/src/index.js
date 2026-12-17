import express from 'express';
import mongoose from 'mongoose';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
import {connect,load,save,putProposal,takeProposal,cancelProposal} from './store.js';
import {requireSession,installSessionRoutes} from './auth.js';
import {installFileRoutes} from './files.js';
import {databaseDiagnostic} from './database-diagnostics.js';
import {execute,nextSteps,bankBalance,propose,describe} from './simulation.js';
export function createApp({storage}={}){
const app=express();app.set('trust proxy',process.env.VERCEL?1:'loopback');app.disable('x-powered-by');app.use(express.json({limit:'32kb'}));
const modes=['All departments','Sales','Procurement','Production','Inventory','Finance','HR'];

app.use('/api',(req,res,next)=>{
 res.set('Cache-Control','no-store');res.set('Referrer-Policy','no-referrer');
 if(!['GET','HEAD','OPTIONS'].includes(req.method)){
  const origin=req.get('origin');const expected=process.env.APP_ORIGIN||`${req.protocol}://${req.get('host')}`;
  const local=!process.env.VERCEL&&process.env.NODE_ENV!=='production'&&['http://127.0.0.1:5173','http://localhost:5173'].includes(origin);
  if(origin&&origin!==expected&&!local)return res.status(403).json({message:'Origin not allowed.'});
 }
 next();
});
app.use('/api',async(req,res,next)=>{try{await connect();next();}catch(error){const diagnostic=databaseDiagnostic(error);console.error('Database connection failed:',diagnostic.code);res.status(503).json(diagnostic);}});
installSessionRoutes(app);
app.get('/api/health',(_,res)=>res.status(mongoose.connection.readyState===1?200:503).json({database:mongoose.connection.readyState===1?'connected':'disconnected',storage:'MongoDB',simulation:'classroom'}));
app.use('/api',requireSession);
installFileRoutes(app,storage);
function response(row){return {version:row.version,...row.data,nextSteps:nextSteps(row.data),bankPaise:bankBalance(row.data)};}
app.get('/api/state',async(_,res)=>res.json(response(await load())));
async function commit(action,input,version){const row=await load();if(!Number.isInteger(version)||row.version!==version)throw Object.assign(new Error('The workspace changed. Refresh and review the action again.'),{status:409});const {state,result}=execute(row.data,action,input);const saved=await save(row,state,['resetDemo','loadSampleData'].includes(action));return {state:response(saved),document:result,message:describe(action)};}
app.post('/api/actions',async(req,res)=>{const {action,input,version}=req.body??{};res.json(await commit(action,input,version));});
app.post('/api/agent/propose',async(req,res)=>{
 const {mode='All departments',message=''}=req.body??{};
 if(!modes.includes(mode)||typeof message!=='string'||message.length>1000)return res.status(400).json({message:'Choose a department and enter up to 1,000 characters.'});
 const row=await load(),plan=propose(row.data,mode,message);
 if(plan.kind==='proposal'){
  execute(row.data,plan.action,plan.input);const token=randomUUID();await putProposal(token,{...plan,version:row.version});
  res.json({...plan,token,version:row.version,reply:`Approval required: ${plan.label}. No records have changed.`,engine:'Deterministic classroom agent'});
 }else res.json({...plan,engine:'Deterministic classroom agent'});
});
app.post('/api/agent/approve',async(req,res)=>{const p=await takeProposal(req.body?.token);if(!p)return res.status(409).json({message:'Proposal expired or already used. Request a new proposal.'});res.json(await commit(p.action,p.input,p.version));});
app.post('/api/agent/cancel',async(req,res)=>{await cancelProposal(req.body?.token);res.json({message:'Proposal cancelled. No records changed.'});});
app.use('/api',(_,res)=>res.status(404).json({message:'API route not found.'}));
const dist=fileURLToPath(new URL('../../client/dist/',import.meta.url));if(existsSync(dist)){app.use(express.static(dist));app.get('/{*path}',(_,res)=>res.sendFile(dist+'index.html'));}
app.use((err,req,res,next)=>{const status=err.status??(err.type==='entity.parse.failed'?400:500);if(status===500)console.error('Request failed:',err.name);res.status(status).json({message:status===500?'Server error. Check the local server logs.':err.message});});
return app;
}
export default createApp();
