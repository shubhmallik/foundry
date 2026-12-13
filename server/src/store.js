import mongoose from 'mongoose';
import {initialState} from './simulation.js';
const State=mongoose.model('SimulationState',new mongoose.Schema({_id:String,version:{type:Number,required:true},data:mongoose.Schema.Types.Mixed},{timestamps:true}));
const Archive=mongoose.model('SimulationArchive',new mongoose.Schema({version:Number,data:mongoose.Schema.Types.Mixed},{timestamps:true}));
export const key='foundry-classroom-v1';
export async function load(){const row=await State.findById(key).lean();if(!row)throw Object.assign(new Error('Run npm run seed before starting the simulation.'),{status:503});return row;}
export async function save(row,data,archive=false){if(archive)await Archive.create({version:row.version,data:row.data});const updated=await State.findOneAndUpdate({_id:key,version:row.version},{$set:{data},$inc:{version:1}},{new:true}).lean();if(!updated)throw Object.assign(new Error('The workspace changed. Refresh and review the action again.'),{status:409});return updated;}
export async function seed(data=initialState()){await State.updateOne({_id:key},{$setOnInsert:{version:0,data}},{upsert:true});return load();}
let connectionPromise;
export async function connect(){
 if(mongoose.connection.readyState===1)return mongoose;
 if(!process.env.MONGODB_URI)throw new Error('Set MONGODB_URI in the server environment.');
 if(!connectionPromise)connectionPromise=mongoose.connect(process.env.MONGODB_URI,{dbName:process.env.DEMO_DB||'foundry_classroom',serverSelectionTimeoutMS:10000,maxPoolSize:5}).catch(e=>{connectionPromise=null;throw e;});
 await connectionPromise;
 if(mongoose.connection.readyState!==1){connectionPromise=null;return connect();}
 return mongoose;
}
const Proposal=mongoose.model('AgentProposal',new mongoose.Schema({_id:String,plan:mongoose.Schema.Types.Mixed,expiresAt:{type:Date,index:{expires:0}}}));
export async function putProposal(token,plan){await Proposal.create({_id:token,plan,expiresAt:new Date(Date.now()+300000)});}
export async function takeProposal(token){if(typeof token!=='string'||token.length>100)return null;return (await Proposal.findOneAndDelete({_id:token,expiresAt:{$gt:new Date()}}).lean())?.plan??null;}
export async function cancelProposal(token){if(typeof token==='string'&&token.length<100)await Proposal.deleteOne({_id:token});}
