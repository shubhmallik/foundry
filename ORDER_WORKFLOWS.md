# FOUNDRY complete workflow update

This release combines the optional sample-history generator, Dashboard analytics, dynamic homepage and complete direct Sales and Procurement entry flows. It does not change the S3 upload implementation, credentials or live database on installation.

## Place a customer order

1. Select **+ New sales order** on Overview (or Sales in the navigation).
2. Select a customer and Office Chair. Enter the quantity, optional negotiated unit price in rupees and discount.
3. Click **Place sales order**, review the total, and confirm. The backend creates an accepted quotation and its linked open sales order atomically. Alternatively, choose **Create quotation**, then **Send quotation**, then **Accept & create order** for the original three-step demonstration.
4. Under **Available actions**, plan production if finished stock is insufficient. Stock is allocated to earlier open sales orders first.
5. Request missing materials; in Procurement select a supplier and create the PO, receive goods, record supplier invoice, and pay it. Complete production when materials are available. If another production order consumed shared components, request the additional shortfall.
6. In Sales, deliver the order, create the customer invoice and receive payment.
7. Open Dashboard, Inventory, Finance and Document flow to observe the real results. The agent also supports "Place a sales order for 100 chairs" with review and approval.

## Standalone procurement

1. Go to Procurement (or select **+ Purchase materials** on Overview).
2. Enter quantities against the available raw materials. Select a supplier.
3. Select **Raise requisition** for a separate request, or **Create purchase order** to generate a linked requisition and purchase order immediately.
4. Confirm the transaction; receive goods, post the supplier invoice then pay. Prices are read from the raw-material master on the server. No customer order is required.
5. Document flow includes a Purchase document flow section for both stock replenishment and production-linked purchasing.

## Sample history or original presentation

Demo settings offers **LOAD SAMPLE DATA**, which produces linked example orders, payments, employees, attendance and finance records, and **RESET DEMO**, which restores the original 100-chair classroom setup. Both archive the prior active simulation. Do not reset or load sample history when another presenter is using the shared classroom workspace.

For the prepared presentation, reset the challenge, use Northstar Offices, 100 Office Chairs, ₹2,000 per chair (master price) and no discount. Use the quotation route if presenting the three separate quotation stages. The expected production shortage is 40 chairs, the material procurement is ₹12,000, and bank balance after payment from the customer is ₹4,38,000 before payroll.

The richer history mode is useful for demonstrating filled dashboards, document flows and MongoDB, but has different stock and balances. Additional inventory tracking supports one finished manufacturing SKU, and all transactions are simulated. No actual purchases, messages to suppliers or money transfers occur.

## Deployment and checks

Apply the bundled update suited to your current revision, then run npm ci (if needed), npm test and npm run build. Commit and push the staged patch to your Vercel production branch. This release requires no additional database credentials or third-party chart libraries.
