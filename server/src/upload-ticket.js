import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';

const devSecret=randomBytes(32);
const TICKET_LIFETIME=24*60*60*1000;
const fail=(message)=>Object.assign(new Error(message),{status:400});
function secret(env){
 const value=env.SESSION_SECRET;
 if(typeof value==='string'&&value.length>=32&&!/^(replace_|your_|<)/i.test(value))return value;
 if(env.VERCEL||env.NODE_ENV==='production')throw Object.assign(new Error('Configure SESSION_SECRET before issuing upload tickets.'),{status:503});
 // Local, single-process development only. Production always uses the shared configured secret.
 return devSecret;
}
function sign(payload,env){return createHmac('sha256',secret(env)).update('foundry:upload:v1:').update(payload).digest('base64url');}
export function createUploadTicket(file,{env=process.env,now=Date.now()}={}){
 const payload=Buffer.from(JSON.stringify({version:1,file,expiresAt:now+TICKET_LIFETIME})).toString('base64url');
 return `${payload}.${sign(payload,env)}`;
}
export function readUploadTicket(ticket,id,workspace,{env=process.env,now=Date.now()}={}){
 if(typeof ticket!=='string'||ticket.length>8192||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(ticket))throw fail('Upload verification ticket is missing or invalid. Start a new upload.');
 const [payload,signature]=ticket.split('.');
 if(!timingSafeEqual(Buffer.from(signature),Buffer.from(sign(payload,env))))throw fail('Upload verification ticket is invalid. Start a new upload.');
 let plan;try{plan=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));}catch{throw fail('Upload verification ticket is invalid. Start a new upload.');}
 if(plan?.version!==1||plan.file?._id!==id||plan.file?.workspace!==workspace)throw fail('Upload verification ticket does not match this workspace or file.');
 if(!Number.isSafeInteger(plan.expiresAt)||plan.expiresAt<=now)throw fail('Upload verification ticket expired. Start a new upload.');
 return plan.file;
}
