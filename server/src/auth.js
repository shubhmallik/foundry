import {createHash,createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import mongoose from 'mongoose';
const Attempt=mongoose.model('LoginAttempt',new mongoose.Schema({_id:String,count:Number,expiresAt:{type:Date,index:{expires:0}}}));
const cookieName='foundry_session';
const age=8*60*60;
const hash=value=>createHash('sha256').update(value).digest();
export function authConfig(env=process.env){
 const required=Boolean(env.VERCEL||env.NODE_ENV==='production'||env.CLASSROOM_PASSWORD);
 const configured=typeof env.CLASSROOM_PASSWORD==='string'&&env.CLASSROOM_PASSWORD.length>=12&&typeof env.SESSION_SECRET==='string'&&env.SESSION_SECRET.length>=32&&!/^(replace_|your_|<)/i.test(env.CLASSROOM_PASSWORD)&&!/^(replace_|your_|<)/i.test(env.SESSION_SECRET);
 return {required,configured};
}
function signature(value,env){return createHmac('sha256',env.SESSION_SECRET).update(value).update(hash(env.CLASSROOM_PASSWORD)).digest('base64url');}
export function sessionToken(env=process.env,now=Date.now()){
 if(!authConfig(env).configured)throw Error('Configure classroom access before issuing sessions.');
 const payload=`${Math.floor(now/1000)+age}.${randomUUID()}`;return `${payload}.${signature(payload,env)}`;
}
export function authenticated(req,env=process.env,now=Date.now()){
 const config=authConfig(env);if(!config.required)return true;if(!config.configured)return false;
 const token=String(req.headers.cookie??'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
 if(!token||token.length>250)return false;const [expires,nonce,sig,...rest]=token.split('.');if(rest.length||!nonce||!/^\d+$/.test(expires)||Number(expires)<=Math.floor(now/1000)||Number(expires)>Math.floor(now/1000)+age)return false;
 const expected=signature(`${expires}.${nonce}`,env);return typeof sig==='string'&&sig.length===expected.length&&timingSafeEqual(Buffer.from(sig),Buffer.from(expected));
}
export function requireSession(req,res,next){const config=authConfig();if(config.required&&!config.configured)return res.status(503).json({message:'Classroom sign-in needs to be configured before this deployment is available.'});if(!authenticated(req))return res.status(401).json({message:'Sign in to the classroom workspace.'});next();}
export function installSessionRoutes(app){
 app.get('/api/session',(req,res)=>{const config=authConfig();res.json({...config,authenticated:authenticated(req)});});
 app.post('/api/session',async(req,res)=>{
  if(!authConfig().configured)return res.status(503).json({message:'Classroom sign-in is not configured.'});
  if(typeof req.body?.password!=='string'||req.body.password.length>1024)return res.status(400).json({message:'Enter the classroom password.'});
  const window=Math.floor(Date.now()/600000),id=hash(`${req.ip}:${window}`).toString('hex');
  const attempt=await Attempt.findOneAndUpdate({_id:id},{$inc:{count:1},$setOnInsert:{expiresAt:new Date(Date.now()+660000)}},{upsert:true,new:true}).lean();
  if(attempt.count>15)return res.status(429).json({message:'Too many sign-in attempts. Try again in 10 minutes.'});
  if(!timingSafeEqual(hash(req.body.password),hash(process.env.CLASSROOM_PASSWORD)))return res.status(401).json({message:'Incorrect classroom password.'});
  await Attempt.deleteOne({_id:id});res.cookie(cookieName,sessionToken(),{httpOnly:true,sameSite:'strict',secure:Boolean(process.env.VERCEL||req.secure),maxAge:age*1000,path:'/'});res.json({authenticated:true});
 });
 app.delete('/api/session',(_,res)=>{res.clearCookie(cookieName,{httpOnly:true,sameSite:'strict',secure:Boolean(process.env.VERCEL),path:'/'});res.json({authenticated:false});});
}
