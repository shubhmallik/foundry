# EC2 deployment (alternative)

The current deployment target is Vercel. Use [Vercel + S3](VERCEL.md) for the primary setup. These files remain available as an EC2 alternative.

The application is ready to run behind Nginx on an existing Ubuntu EC2 instance with Node.js 22+, npm, Nginx, rsync, apache2-utils and systemd. No AWS resources have been created by this project. EBS is the instance's normal application disk; MongoDB Atlas holds persistent ERP data. No additional EBS data volume is required for this classroom scope.

## Prepare

1. Use an existing EC2 host or choose an instance and budget before provisioning. Restrict SSH to your address. Keep the presentation HTTP/HTTPS ports restricted to the class network until HTTPS and login are configured. Do not open port 4000 or MongoDB ports publicly.
2. Upload this repository excluding `.git`, `node_modules`, `server/.env`, credential files and artifacts. Install Node and the listed host packages on the instance. Run `npm ci` on the Linux host; do not copy macOS node_modules.
3. In the uploaded directory, run `npm test` and `npm run build`, then `sudo bash deploy/install.sh`.
4. Edit `/etc/foundry/server.env` locally with `sudoedit`. Configure `MONGODB_URI` using your existing Atlas credentials, `DEMO_DB=foundry_classroom`, `HOST=127.0.0.1`, and `PORT=4000`. Add only the EC2 egress IP to Atlas access as needed. Keep the env file mode 640 and root:foundry ownership.
5. Create the classroom login using `sudo htpasswd -c /etc/nginx/foundry.htpasswd classroom`. Enter the password on the EC2 terminal; never put it in this repository or chat.
6. Seed once, preserving existing state:

   ```sh
   sudo systemd-run --wait --pipe --collect --unit=foundry-seed --property=User=foundry --property=Group=foundry --property=WorkingDirectory=/opt/foundry/server --property=EnvironmentFile=/etc/foundry/server.env /usr/bin/node src/seed.js
   ```

7. Set `server_name` in `/etc/nginx/sites-available/foundry` to your DNS name and ensure it is the selected virtual host. Review any existing default Nginx site before changing it.
8. Run `sudo nginx -t`, `sudo systemctl enable --now foundry`, and `sudo systemctl reload nginx`. Verify `curl http://127.0.0.1:4000/api/health` reports a connected database.
9. Configure HTTPS for your DNS name with a trusted certificate before sharing the classroom credentials outside a private/restricted demonstration network. The supplied Nginx file is the initial HTTP configuration. No certificate or public DNS has been provisioned.
10. Open the site through Nginx and verify login, database connection, quotation creation, refresh persistence, and the 100-chair cycle. `npm run verify` can also run on the host with MongoDB access; it uses a temporary isolated test database and local port 4001, then removes that test database.

## Update and recovery

Run tests/build on the host, rerun `deploy/install.sh`, then `sudo systemctl restart foundry`. The install script preserves the server environment and database. Service logs are available through `sudo journalctl -u foundry -n 100`. Agent proposals persist in MongoDB and remain valid across restarts until expiry or a workspace change. Demo reset archives the current simulation in MongoDB before replacing its active state. Use Atlas backups/export before making manual database edits.

The app intentionally uses one shared classroom workspace rather than production role-based accounts. Nginx classroom login and restricted EC2 network access are part of the deployment setup.
