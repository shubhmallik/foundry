import app from './index.js';
import mongoose from 'mongoose';
import {connect,load} from './store.js';
try{await connect();await load();app.listen(Number(process.env.PORT)||4000,process.env.HOST||'127.0.0.1',()=>console.log('FOUNDRY ready: http://127.0.0.1:'+(Number(process.env.PORT)||4000)));}catch(e){console.error('Startup failed:',e.name,'Check MongoDB connectivity and run npm run seed.');await mongoose.disconnect();process.exitCode=1;}
