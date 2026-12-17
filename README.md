# FOUNDRY — the enterprise lab

A lightweight MERN ERP simulation for a 1.5-credit course. Astra Furniture's 100-chair order links sales, supply, production, stock and finance. The homepage uses an animated SVG enterprise map with live document counts. Moving dots illustrate the process; the latest recorded department is highlighted.

## Run

Requires Node.js 22+ and access to MongoDB Atlas. Existing local credentials belong in `server/.env` (ignored by Git). Never paste connection strings or passwords into chat.

```sh
npm ci
# If this is a fresh checkout, copy server/.env.example to server/.env and edit locally.
npm run seed
npm run dev
```

Open http://127.0.0.1:5173. The backend listens on 127.0.0.1:4000. For a built app, use `npm run build` then `npm start`; Express serves the build and API together on port 4000.

`DEMO_DB` defaults to `foundry_classroom`. Seed initializes a dedicated simulation only when it does not already exist. It reads customers, products, quotations and orders from `LEGACY_DB` (default `test`) and preserves the original starter collections. Subsequent seed runs do not overwrite active demo state. The migration is a one-time snapshot; new simulation writes live in `simulationstates`, not the old collections. The original Downloads folder and Git history are retained.

## Presentation: 100 chairs

1. Sales: choose Northstar Offices, Office Chair, 100 units, no discount. Review/create quotation, mark it sent, convert to order.
2. Production: plan the shortage of 40 chairs. The BOM requires 160 wood components, 40 upholstery kits and 40 hardware kits. Opening raw stock covers half; request the missing 80 / 20 / 20.
3. Procurement: create purchase order, receive goods, post the ₹12,000 supplier invoice and record payment.
4. Production: manufacture 40 chairs. Materials are consumed and finished stock becomes 100.
5. Sales: deliver all 100 chairs, create the ₹2,00,000 invoice and receive payment.
6. Finance: bank closes at ₹4,38,000 from an opening ₹2,50,000. Receivables and payables are zero. Material COGS is ₹60,000; revenue is ₹2,00,000. Amounts exclude tax and labour/overhead absorption.
7. Document flow and Activity log show the linked documents and postings. Demo settings archives the current state and starts a fresh scenario after typed confirmation and review.

Dashboard exposes ready actions across departments. Master data supports adding customers and suppliers; People supports employees, attendance and monthly full-salary payroll. Attendance does not prorate payroll. The manufacturing workflow operates on Office Chair / FG-101 with a fixed single-level BOM. Other imported products remain reference inventory.

## Agent console

One deterministic agent has Sales, Procurement, Production, Inventory, Finance and HR modes, plus All departments. It reads actual shared state and uses the same backend command functions as manual screens. It proposes a single ready action, then requires approval before writing. Cancellation makes no changes. Proposals expire in five minutes, are single-use and are rejected if the workspace changes. Proposals are persisted in MongoDB and survive restarts or independent Vercel function instances.

Examples: `Show stock summary`, `Create a quotation for 100 chairs`, `Plan production`, `Request materials`, `Receive goods`, `Produce chairs`, `Deliver the order`, `Create invoice`, `Collect payment`, `Run payroll for 2026-12`. The agent follows fixed intent rules with a next-step fallback; it does not call an external language model or require an API key. Department modes filter suggested tools; they are a classroom aid rather than an access-control system.

## Integrity and verification

Business actions update a single MongoDB aggregate using an optimistic version check. Each successful action saves its document, stock movement, journal and activity record atomically. Duplicate and out-of-order actions are rejected. Concurrent clients cannot overwrite each other's changes. The intentionally small aggregate is suitable for short classroom runs; reset/archive between demonstrations instead of accumulating production-scale history.

```sh
npm test        # pricing, full scenario, transition guards, agent and HR checks
npm run build   # React production build
npm run verify  # isolated live MongoDB/API scenario, restart, approvals and concurrency
npm run verify:files # authenticated file API checks with S3 transport mocked
# Optional real browser smoke test (Chromium required):
node server/scripts/verify-browser-upload.js
```

The integration check creates a uniquely named `foundry_verify_*` database, starts a temporary API on port 4001, verifies the full workflow, then removes only that test database. It does not reset the active classroom demo. MongoDB credentials need permission to create/use that temporary database.

Classroom scope: one shared workspace, whole-order fulfilment, full invoice settlement, one-level BOM, simulated sending/payments, no real banking or email, no tax engine, no accounting close and no production identity/permissions system. Vercel deployments use the shared classroom sign-in described below.

## Vercel and private uploads

Vercel is the current deployment target. See [Vercel + S3 setup](deploy/VERCEL.md) for project import, environment variables, Atlas access and bucket CORS/IAM templates. The **Files** screen uploads directly to private S3 using presigned URLs, verifies the received object before writing its metadata to MongoDB, and issues separate short-lived authenticated download links. Failed browser requests trigger a specific S3 CORS diagnostic. Files can be linked to ERP documents. AWS credentials stay on the server.

Copy `.env.example` to `server/.env` or `server/.env.local` for local configuration, or enter values in Vercel project settings. The example contains placeholders for secrets and your requested nonsecret S3 region and bucket name. `.env`, `.env.local` and environment variants are ignored by Git. No live AWS credentials are present in the repository.

The earlier [EC2 deployment files](deploy/README.md) are retained as an alternative and are not used by Vercel. No cloud resources have been provisioned automatically.

## Optional populated demonstration

See [DEMO_DATA.md](DEMO_DATA.md) to load fictional, linked business history from Demo settings or preview/apply the separate seed script. The original 100-chair challenge remains available by resetting.

## Sales and independent procurement

See [ORDER_WORKFLOWS.md](ORDER_WORKFLOWS.md) for direct order placement, standalone purchasing, linked accounting and the complete classroom sequence.
