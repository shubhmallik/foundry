import {test} from 'node:test';
import assert from 'node:assert/strict';
import {databaseDiagnostic} from '../src/database-diagnostics.js';
const env={MONGODB_URI:'mongodb+srv://unit:secret@private.invalid/'};
test('database setup failures are actionable without exposing credentials or hostnames',()=>{
 assert.equal(databaseDiagnostic(Error('private error'),{}).code,'DATABASE_ENV_MISSING');
 assert.equal(databaseDiagnostic(Error(),{MONGODB_URI:'<connection string>'}).code,'DATABASE_URI_INVALID');
 const cases=[[{code:18,message:'private credentials'},'DATABASE_AUTH_FAILED'],[{code:'ENOTFOUND',message:'private host'},'DATABASE_DNS_FAILED'],[{name:'MongooseServerSelectionError',message:'private details'},'DATABASE_UNREACHABLE'],[Error('mongodb+srv://secret:password@hidden.invalid'),'DATABASE_CONNECTION_FAILED']];
 for(const [error,code] of cases){const result=databaseDiagnostic(error,env);assert.equal(result.code,code);assert.doesNotMatch(JSON.stringify(result),/private\.invalid|hidden\.invalid|secret:password|private details/);}
});
