# Dashboard analytics

The Dashboard now calculates four KPIs directly from the authenticated ERP state: bank balance, posted sales revenue, sales-order count and finished-chair stock. Clicking a KPI opens the relevant business module.

- Cash movement: grouped bars of actual debit/credit postings to Bank, grouped by posting day or Monday-start posting week in India. Totals cover all records; the plot displays at most the eight latest posting periods (periods without postings are omitted). Select a bar group to see exact receipts and payments. No fictional analytics are created by the chart.
- Order status: counts by actual sales-order status, plus proportion paid.
- Accounts receivable/payable: balances calculated from unpaid invoices.
- Materials: real raw-material quantities and the number of chairs each material could support under the current BOM; the minimum is the limiting capacity.
- Sales document flow: counts of quotations, orders, deliveries, customer invoices and incoming payments, not monetary amounts.

These visuals are read-only and require no chart package, API change, database migration or extra credentials. Resetting the challenge gives honest empty charts until transactions are completed. If the sample-history patch is installed, load sample business history in Demo settings and open Dashboard to see the populated charts.

Apply, test, build and push through the normal Vercel workflow.
