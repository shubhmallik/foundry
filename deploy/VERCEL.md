# Vercel + private Amazon S3

Import `shubhmallik/foundry` into Vercel with the repository root as Root Directory. The supplied `vercel.json` builds the Vite app into `client/dist` and routes `/api/*` to one exported Express function. Node.js 22 is selected in package.json. Upload bodies travel directly to S3, not through Vercel Functions. The app reuses MongoDB connections and stores agent proposals in MongoDB, so approval survives a cold start or a different function instance.

## Environment variables

Add variables in Vercel → Project Settings → Environment Variables. Apply them to the deployment environments you intend to use, then redeploy. For local development use `server/.env` or `server/.env.local`; start from either `.env.example`. Neither real env file is committed.

| Name | Value |
| --- | --- |
| `MONGODB_URI` | Existing Atlas connection string; server-side only |
| `DEMO_DB` | `foundry_classroom` |
| `LEGACY_DB` | `test` (only relevant when running the seed script) |
| `APP_ORIGIN` | Exact deployed HTTPS origin, e.g. `https://your-project.vercel.app`, without a trailing slash |
| `CLASSROOM_PASSWORD` | A private classroom password of at least 12 characters |
| `SESSION_SECRET` | A random secret of at least 32 characters; generate locally, e.g. `openssl rand -hex 32` |
| `AWS_REGION` | `ap-southeast-2` |
| `AWS_BUCKET_NAME` | `erp-uploads-2026-ks` |
| `AWS_ACCESS_KEY_ID` | Your restricted IAM access key; never use a `VITE_` prefix |
| `AWS_SECRET_ACCESS_KEY` | Its secret key; never use a `VITE_` prefix |

AWS configuration is read only from these four AWS environment variables. There is no profile lookup, source-code credential, browser credential or bucket/region fallback. Placeholder credentials are rejected. Vercel/production requires configured classroom sign-in; an unconfigured deployment does not issue file links or expose workspace data. Sessions use an HttpOnly, SameSite=Strict cookie and expire after eight hours. HTTPS deployments use Secure cookies. This remains a single shared classroom workspace, not per-student permissions. All signed-in classroom users can access its files.

The existing local seed has already initialized `foundry_classroom`. When deploying to a different Atlas database, run `npm run seed` once locally against that database before use. Do not run seed as part of the Vercel build. Configure Atlas network access for the Vercel connection using the networking options available to your Vercel/Atlas accounts; do not assume an EC2 IP allowlist will also cover Vercel.

## S3 bucket setup

Keep all S3 **Block Public Access** settings enabled. Use bucket-owner-enforced Object Ownership and no public bucket policy or ACL. The application does not set any public ACL or make the bucket public.

1. Grant the IAM key `s3:PutObject` and `s3:GetObject` only for `arn:aws:s3:::erp-uploads-2026-ks/private/foundry/*`. `HeadObject` verification uses `s3:GetObject`. See `s3-iam-policy.example.json` and substitute the bucket name. If the bucket enforces a customer-managed KMS key, separately grant its required KMS access; default S3-managed encryption does not need a custom key configuration here.
2. In the bucket CORS configuration, use `s3-cors.production.json` for the current `https://foundry-seven-xi.vercel.app` production deployment, or use `s3-cors.example.json` and replace `https://YOUR_PROJECT.vercel.app` with the exact deployed origin. Merge other intentionally allowed origins instead of deleting them. Add `http://127.0.0.1:5173` only when testing uploads locally. Use exact origins rather than `*`. If using previews, include each permitted preview origin and set its `APP_ORIGIN` accordingly.
3. Redeploy after adding Vercel variables. Sign in, open **Files**, choose a permitted file under 10 MB, optionally link it to an ERP document, and upload. Confirm the register appears after refresh, then download the file. Inspect S3 to confirm the object remains private.

CORS and IAM templates are provided for review; no bucket policies, IAM permissions or S3 CORS settings have been changed automatically. AWS credentials were not present locally at implementation time, so an actual bucket upload/download still needs verification after configuring the environment and CORS.

## File protocol

- `POST /api/files/upload-url`: validates file name, allowed MIME type, declared size (1 byte–10 MB), SHA-256 checksum and optional document reference. It creates a unique `private/foundry/<uuid>` key and returns a server-signed, 24-hour verification ticket. It does not write a file record to MongoDB. The presigned PUT expires in five minutes and signs content length, content type, checksum and `If-None-Match: *`. The browser sends the approved headers and file body directly to S3. No overwrite is permitted.
- `POST /api/files/:id/complete`: reads metadata back from S3 with HeadObject and verifies size, content type and SHA-256 before inserting a Ready file record into MongoDB. The client includes its signed ticket in the request. It can be retried safely if the final request was interrupted; previously created legacy Pending records can also be completed.
- `GET /api/files`: returns completed metadata only, without object keys, signatures or AWS secrets.
- `POST /api/files/:id/download-url`: requires sign-in and a completed file in this workspace. The presigned GET expires in 60 seconds and forces an attachment download. A copied signed URL works until its short expiry, so treat it as a temporary access link.

Demo reset archives ERP records but preserves uploaded files and their original document labels. Unverified uploads are not shown in the file register. New attempts keep their verification ticket in the current page; if you reload before verification, you may need to upload again. Deletion and lifecycle cleanup are intentionally outside this feature; configure an S3 retention policy separately if desired.

## Verification

`npm test` covers the real AWS signer without network access, file validation, S3 metadata checks, attachment downloads, sessions, tampering, expiry and ERP logic. `npm run verify` checks the full ERP cycle and approvals across a process restart using a temporary MongoDB database. `npm run verify:files` checks authenticated file endpoints, verified-only metadata and approvals across two independent app instances with S3 transport mocked. These scripts do not change the configured S3 bucket. The optional `node server/scripts/verify-browser-upload.js` exercises real browser CORS and the raw PUT against a local S3-style endpoint (requires Chromium on PATH or `CHROMIUM_BIN`).

References: [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite), [Express on Vercel](https://vercel.com/docs/frameworks/backend/express), [AWS SDK S3 signing](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/javascript_s3_code_examples.html), [S3 conditional writes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html).

## Upload diagnosis

- Use the production alias `https://foundry-seven-xi.vercel.app`. Vercel deployment and preview aliases are different browser origins. S3 CORS must list each intentionally permitted origin exactly (scheme + hostname + optional port; no slash or path).
- Verify `APP_ORIGIN` in Vercel Production matches the alias, and `AWS_REGION=ap-southeast-2` matches the bucket. Do not change IAM policies or public access merely to resolve CORS.
- In Chrome Network, upload from the Files page and inspect the original S3 request. A browser tab opened directly on a presigned PUT URL makes a GET request; S3 must reject that method mismatch. The actual upload is a PUT with the raw File bytes. The browser supplies Content-Length; the client explicitly supplies Content-Type, If-None-Match, and x-amz-checksum-sha256. Do not wrap the file in FormData.
- On a browser transport failure, the frontend calls the authenticated `POST /api/files/cors-check` endpoint, which performs an unsigned S3 OPTIONS preflight from the server with the real origin and request headers. It never sends AWS credentials or a signed URL to the response. A denied preflight means the bucket CORS does not permit that origin/method/header set; an allowed preflight means the original PUT may still have another failure.
- If the PUT returns a readable XML error, the UI reports a safe error summary such as signature mismatch, expiration or access denial rather than displaying credentials/signatures. If the browser failed after S3 may have accepted the object, Retry verification checks S3 before writing the record. Discard attempt only clears local UI state; it does not delete objects.
- After deploying, upload a small PNG (under 10 MB) from the production origin, verify it appears in the register, refresh, download it and compare the bytes. In DevTools, check OPTIONS → PUT → complete → download-url → GET. Do not navigate to a PUT URL. Do not log or share signed URL query strings or secret keys.
