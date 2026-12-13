#!/usr/bin/env bash
# Run on your EC2 Ubuntu host from the uploaded project, after npm ci/build.
# This script updates app files and service config. It never resets demo data.
set -euo pipefail
if [ "$(id -u)" -ne 0 ]; then echo 'Run with sudo on the EC2 host.'; exit 1; fi
for program in node rsync nginx systemctl; do command -v "$program" >/dev/null || { echo "Missing $program"; exit 1; }; done
if [ ! -x /usr/bin/node ]; then echo 'The service expects Node at /usr/bin/node.'; exit 1; fi
source_dir=$(cd "$(dirname "$0")/.." && pwd)
if [ ! -f "$source_dir/client/dist/index.html" ]; then echo 'Build first with npm ci and npm run build.'; exit 1; fi
if [ ! -d "$source_dir/node_modules" ]; then echo 'Install dependencies first with npm ci.'; exit 1; fi
id foundry >/dev/null 2>&1 || useradd --system --home /opt/foundry --shell /usr/sbin/nologin foundry
install -d -o foundry -g foundry /opt/foundry
rsync -a --exclude '.git' --exclude '.env' --exclude '*credentials*' --exclude 'artifacts' "$source_dir/" /opt/foundry/
chown -R foundry:foundry /opt/foundry
install -d -m 750 -o root -g foundry /etc/foundry
if [ ! -f /etc/foundry/server.env ]; then
 install -m 640 -o root -g foundry "$source_dir/server/.env.example" /etc/foundry/server.env
 echo 'Set MONGODB_URI locally with sudoedit /etc/foundry/server.env.'
fi
install -m 644 "$source_dir/deploy/foundry.service" /etc/systemd/system/foundry.service
if [ ! -f /etc/nginx/sites-available/foundry ]; then
 install -m 644 "$source_dir/deploy/nginx.conf" /etc/nginx/sites-available/foundry
fi
ln -sfn /etc/nginx/sites-available/foundry /etc/nginx/sites-enabled/foundry
systemctl daemon-reload
if [ ! -f /etc/nginx/foundry.htpasswd ]; then
 echo 'Create a classroom login with: sudo htpasswd -c /etc/nginx/foundry.htpasswd classroom'
 echo 'Then follow deploy/README.md to seed and start.'
 exit 0
fi
nginx -t
# Enable/restart only after the environment and classroom access have been checked.
echo 'Files installed. Follow deploy/README.md to seed, start and enable HTTPS.'
