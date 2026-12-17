// Default/--preview: offline only. --apply requires an explicit database name.
// No URI, credentials or document contents are printed.
import mongoose from 'mongoose';
import {initialState,execute,bankBalance} from '../src/simulation.js';
import {buildSampleState,sampleSummary} from '../src/demo-data.js';
import {connect,load,save} from '../src/store.js';

const args=process.argv.slice(2);
const dbArg=args.find(arg=>arg.startsWith('--db='));
const apply=args.includes('--apply');
const target=process.env.DEMO_DB||'foundry_classroom';
try{
  if(args.some(arg=>!['--apply','--preview',dbArg].includes(arg))||
     (args.includes('--preview')&&apply)||args.filter(arg=>arg.startsWith('--db=')).length>1){
    throw new Error('Usage: --preview OR --apply --db=foundry_classroom');
  }
  if(!apply){
    const demo=buildSampleState({initialState,execute});
    console.log(JSON.stringify({mode:'preview (no database writes)',...sampleSummary(demo,bankBalance)},null,2));
  }else{
    if(dbArg!=='--db='+target)throw new Error('Confirm the database using --apply --db=<configured DEMO_DB>.');
    await connect();
    if(mongoose.connection.name!==target)throw new Error('Unexpected connected database; no state changed.');
    const row=await load(); // never initialize or modify an unrelated database
    const {state}=execute(row.data,'loadSampleData',{confirmation:'LOAD SAMPLE DATA'});
    const saved=await save(row,state,true);
    console.log(JSON.stringify({mode:'applied',database:target,version:saved.version,previousStateArchived:true,...sampleSummary(saved.data,bankBalance)},null,2));
  }
}catch(error){
  const usage=error.message?.startsWith('Usage:')||error.message?.startsWith('Confirm the database')||error.message?.startsWith('Unexpected connected');
  console.error(usage?error.message:'Unable to load demo data. Check the configured MongoDB connection, permissions, initialized classroom workspace and concurrent changes. No credentials are logged.');
  process.exitCode=1;
}finally{await mongoose.disconnect();}
