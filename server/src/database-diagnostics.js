// Return fixed messages only. Never send database URLs, hosts or raw driver errors.
export function databaseDiagnostic(error,env=process.env){
 const uri=env.MONGODB_URI;
 if(typeof uri!=='string'||!uri.trim())return {code:'DATABASE_ENV_MISSING',message:'MONGODB_URI is missing from this deployment. Add it to Vercel Production environment variables and redeploy.'};
 if(uri!==uri.trim()||!/^mongodb(?:\+srv)?:\/\//.test(uri)||/[<>]/.test(uri)||/USERNAME:PASSWORD|YOUR_CLUSTER|replace_with/i.test(uri))return {code:'DATABASE_URI_INVALID',message:'MONGODB_URI is incomplete or incorrectly formatted. Use the complete Atlas connection string without quotes, spaces or placeholder text, then redeploy.'};
 const items=[error,error?.cause,error?.reason,...(error?.reason?.servers instanceof Map?[...error.reason.servers.values()].map(x=>x.error):[])].filter(Boolean);
 const auth=items.some(e=>e.code===18||e.codeName==='AuthenticationFailed'||/authentication failed|bad auth/i.test(e.message??''));
 if(auth)return {code:'DATABASE_AUTH_FAILED',message:'Atlas rejected the database credentials. Check the database user and URL-encoded password in MONGODB_URI, then redeploy.'};
 if(items.some(e=>e.name==='MongoParseError'||e.name==='MongoInvalidArgumentError'))return {code:'DATABASE_URI_INVALID',message:'MONGODB_URI could not be parsed. Check the Atlas connection string and URL-encode special characters in the database password, then redeploy.'};
 if(items.some(e=>['ENOTFOUND','ENODATA','ESERVFAIL'].includes(e.code)))return {code:'DATABASE_DNS_FAILED',message:'The database hostname could not be resolved. Check the cluster address in MONGODB_URI and confirm that the Atlas cluster is running.'};
 if(items.some(e=>/ServerSelection/.test(e.name??'')||['ECONNREFUSED','ETIMEDOUT'].includes(e.code)))return {code:'DATABASE_UNREACHABLE',message:'Vercel cannot reach the Atlas cluster. Check Atlas Network Access, cluster availability and the cluster address in MONGODB_URI.'};
 return {code:'DATABASE_CONNECTION_FAILED',message:'Database connection unavailable. Check the server environment and Atlas access.'};
}
