# Foundry — ERP classroom simulation / foundation 0.1

This first slice provides an animated SVG homepage, navigation, shared customer/product master data, read-only inventory, live counts and the MongoDB-backed quotation → mark sent → sales order workflow. All other navigation pages are explicitly labelled planned. The animation is conceptual and does not depict actual transaction traffic yet. No AI API, agent console implementation, procurement, production, fulfilment, invoices, payments, authentication or demo reset is included in this slice.

## Run locally
Requirements: Node.js 22+, npm, an accessible MongoDB server (Atlas or local). Use a dedicated demo database. From the project root:

```sh
npm install
cp server/.env.example server/.env
# Edit server/.env and set MONGODB_URI to your own MongoDB connection string.
npm run seed
npm run dev
```
Open http://127.0.0.1:5173. If Vite selects another port, use the URL it prints. The Express API listens on localhost:4000. If you change PORT, also change the Vite proxy target. For Windows PowerShell use `Copy-Item server/.env.example server/.env` instead of cp if needed. For Atlas, create a database user, configure permitted IP access, URL-encode special password characters, and keep the connection string out of Git. No credentials are included.

## Demo
1. Open the homepage and click Sales in the animated network.
2. Select a dummy customer and Office Chair, quantity 100.
3. Create a quotation; the backend calculates the total in integer paise.
4. Mark sent (simulated, no actual email) and convert to a sales order.
5. Open Sales order and Dashboard; the record and count persist after refresh.

Conversion is designed to be idempotent through a unique quote reference and an upsert. Order creation does not reserve or deduct stock, recognise revenue, or create accounting entries. Those actions belong to later workflows. Seed is non-destructive and does not reset existing data. All company names and records are classroom illustrations; no affiliation implied.

## Checks
`npm test` runs dependency-free business-logic unit tests. The build and database integration require the packages and MongoDB connection. No browser or live integration test was performed in the generation environment, where npm registry access and MongoDB were unavailable.

## EC2 later
For a classroom deployment, use an EC2 instance with EBS, MongoDB Atlas (or separately configured MongoDB), Node.js, and Nginx. Build with `npm run build`, then `npm start` to serve the React build and API together on localhost. Put Nginx in front of it with HTTPS, restrict access to authorised classmates, and keep MongoDB private. This starter has no login or access controls; do not publicly expose it until authentication or equivalent access restrictions are in place. Deployment, infrastructure provisioning, and AWS costs are not included.

## Next slices
1. Order-to-cash delivery, invoice and simulated payment.
2. Procure-to-pay and stock movements.
3. Plan-to-produce, BOM, HR and basic finance.
4. Agent console with shared backend tools, explicit approval and deterministic fallback.
5. Actual transaction-linked animations, audit/document flow, demo reset and deployment.
