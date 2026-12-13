import {test} from 'node:test';
import assert from 'node:assert/strict';
import {authConfig,authenticated,sessionToken} from '../src/auth.js';
const env={VERCEL:'1',CLASSROOM_PASSWORD:'test-only-classroom-password',SESSION_SECRET:'test-only-signing-secret-more-than-32-characters'};
test('cloud deployments fail closed without configured sign-in',()=>{assert.equal(authConfig({VERCEL:'1'}).required,true);assert.equal(authenticated({headers:{}},{VERCEL:'1'}),false);assert.equal(authenticated({headers:{}},{}),true);});
test('session rejects tampering, expiry and password rotation',()=>{
 const now=Date.now(),token=sessionToken(env,now),req={headers:{cookie:`foundry_session=${token}`}};assert.equal(authenticated(req,env,now),true);assert.equal(authenticated(req,env,now+9*3600000),false);assert.equal(authenticated(req,{...env,CLASSROOM_PASSWORD:'a-different-test-password'},now),false);assert.equal(authenticated({headers:{cookie:`foundry_session=${token.slice(0,-1)}X`}},env,now),false);
});
