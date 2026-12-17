# FOUNDRY — S3 upload correction

Base source: the supplied `foundry-main.zip` (commit `640302558957a7913b34acb61d237f3e440d0ac0`). Unrelated ERP workflows and UI remain unchanged.

## Findings

The supplied frontend already used `fetch(..., {method:'PUT', body: File})` and separate signed GET downloads. The provided S3 XML recorded GET with a PutObject signature, which is expected when an upload URL is opened in a browser tab. It does not prove that the actual Files screen used GET. The actual live CORS preflight could not be confirmed from the development workspace: the unauthenticated OPTIONS request timed out. The new application diagnostic tests it from the deployed backend after a browser upload transport failure.

## Changes

- Keep upload URL signing bound to exact length, MIME type, SHA-256 and create-only `If-None-Match: *`; send raw File bytes with browser-managed length and no credentials, and refuse redirects/mismatched plans.
- Report safe AWS error summaries and diagnose blocked preflight from the authenticated API, without displaying signed URLs or secrets.
- Return a signed, workspace-scoped verification ticket instead of creating Pending metadata. Verify S3 object length, MIME and checksum before inserting a Ready record; completion is idempotent. Legacy Pending uploads can still be completed. Previously completed records remain available.
- Preserve private bucket, 10 MB limit, allowed MIME types, classroom session, restricted IAM prefix, and independent short-lived GET downloads. No dependencies changed; no production settings or data were altered.

## Deploy

1. Apply the supplied patch to the original repository, or overlay the corrected source files. Keep existing `.git` and `.env` files. Run `npm ci`, `npm test`, and `npm run build` in the repository root.
2. In AWS S3 > bucket > Permissions > CORS, apply or merge `deploy/s3-cors.production.json` for `https://foundry-seven-xi.vercel.app`. Use any other deliberately allowed origins only if needed. Keep Block Public Access enabled.
3. Ensure Vercel Production `APP_ORIGIN=https://foundry-seven-xi.vercel.app`, `AWS_REGION=ap-southeast-2`, and the existing bucket/credentials, classroom password and session secret. `SESSION_SECRET` must be configured and stable between Vercel instances; don't replace valid production secrets or add them to Git.
4. Commit and push to the connected Git main branch. Vercel should rebuild automatically. If needed redeploy the new commit—not the previous deployment—from Deployments. Use the stable production alias, not an unmatched preview URL.
5. Sign in, upload a small PNG, verify it appears in Files, refresh, and download. Inspect Chrome Network: `OPTIONS`, `PUT`, `POST .../complete`, then signed `GET` for download. Do not open the signed PUT URL directly. If the upload fails, the new UI displays whether S3 preflight allowed the production origin or whether PUT/connectivity/signing needs investigation. Redact signed URL query strings from screenshots.

## Test results

- `npm test`: 18 passing tests, including real AWS signing using fake credentials, mocked preflight, file validation, raw PUT request, signed-ticket tampering, verified-only metadata and separate GET URL. The file API test uses a local in-memory collection test double, not a real MongoDB connection.
- `npm run build`: passed.
- `node server/scripts/verify-browser-upload.js`: passed in real Chromium using a local mock S3 CORS endpoint. Verified actual preflight request headers, raw PUT bytes, browser-managed Content-Length and blocked-CORS reporting. Requires Chromium to run locally (`CHROMIUM_BIN` optional).
- Live S3 OPTIONS: timed out in the restricted development environment; live AWS and MongoDB credentials were not available and neither real bucket access nor production persistence was tested. Run the real production upload/download described above. `npm run verify:files` is available with a MongoDB connection for an isolated API integration test using mocked S3 transport.
