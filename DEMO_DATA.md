# Sample business history

This optional classroom scenario fills the dashboard and all business registers using fictional records. It does not change the default 100-chair challenge.

## Recommended: use the deployed website

1. Apply the patch, run tests/build, commit and push to the Vercel production branch.
2. After the new deployment is Ready, sign in and open **Demo settings**.
3. In **Sample business history**, type `LOAD SAMPLE DATA`, select **Review sample data load**, then approve the action.
4. Visit Dashboard, Sales, Procurement, Production, Inventory, Finance, People, Document flow, Activity log and Agent console. Refresh to confirm persistence.
5. Before the scripted presentation, choose **The 100-chair challenge**, type `RESET DEMO` and confirm. This restores 60 chairs, raw materials [80, 20, 20], ₹2,50,000 and the original two employees. The original example still produces a ₹12,000 purchase and ₹4,38,000 bank balance after customer payment, before payroll.

Both operations archive the prior state in MongoDB's existing simulationarchives collection and replace only the shared active classroom simulation. They do not modify the original starter collections or uploaded S3 objects/file metadata. Documents associated with uploaded files can belong to an archived scenario. Do not switch scenarios mid-presentation; everyone sharing the classroom login sees the active state.

## Optional terminal seed

From your repo root, preview the sample data without connecting to MongoDB:

```sh
npm run seed:demo -w server -- --preview
```

To apply from the terminal instead of the website, configure `server/.env` or `server/.env.local` privately with the same `MONGODB_URI` and `DEMO_DB` used by your Vercel application. Do not commit these files or paste their contents into chat. Local network access and the restricted MongoDB account must allow creating an archive and updating the dedicated state. The original `npm run seed` must have initialized that state.

```sh
npm run seed:demo -w server -- --apply --db=foundry_classroom
```

If you use a different configured DEMO_DB, replace the final argument with that exact database. The command refuses to write without explicit confirmation. It archives the existing state and uses the normal version-checked update. Preview and apply output counts only, never connection strings.

## Expected sample data

- 10 customers, 5 suppliers, 1 supported finished product, 10 employees and 100 attendance records.
- 12 quotations, 10 sales orders (9 paid, 1 ready for delivery), five production plans completed.
- Five linked requisitions, purchase orders, receipts and supplier invoices, all paid.
- Nine customer deliveries and invoices, 14 incoming/outgoing business payments and one payroll for the previous month.
- 44 stock movements, 48 journal entries; 45 chairs and ₹3,07,000 bank balance on initial sample load. Two quotations and one order have actionable next steps.
- Historical dates refer to the previous calendar month, and all records are fictional. UUIDs are generated anew per load. The load itself adds an activity-log entry.
- No S3 files are fabricated or created by this generator. Upload supporting files through the existing verified private upload workflow.

The generator intentionally keeps one production SKU; additional functional products would require changes to the BOM and production rules.
