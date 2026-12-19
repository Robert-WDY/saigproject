#!/bin/bash
set -euo pipefail
cd /root/saig32-install
test -s /etc/public-projects/saig32.key
node --check server.mjs
node --check worker.mjs
svc=/srv/public-projects/services/saig32
install -d -m 0755 "$svc"
install -m 0644 server.mjs worker.mjs "$svc/"
install -d -m755 "$svc/saig_core" "$svc/saig_core/data"
install -m644 saig_core/*.py saig_core/bridge.mjs "$svc/saig_core/"
install -m644 saig_core/data/hotel.json "$svc/saig_core/data/"
install -m 0644 guest-saig32.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable guest-saig32.service
systemctl restart guest-saig32.service
for try in {1..12}; do
  if curl -fsS http://127.0.0.1:19332/health >/dev/null 2>&1; then break; fi
  sleep 1
done
curl -fsS -o /dev/null http://127.0.0.1:19332/health
conf=/etc/caddy/public-projects/saig32.caddy
if ! cmp -s saig32.caddy "$conf"; then
  if [ -e "$conf" ]; then cp "$conf" saig32.previous; fi
  install -m 0644 saig32.caddy "$conf"
  if ! caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile > caddy-validate.log 2>&1 || ! systemctl reload caddy; then
    tail -8 caddy-validate.log
    if [ -f saig32.previous ]; then cp saig32.previous "$conf"; else mv "$conf" saig32.rejected; fi
    exit 1
  fi
fi
systemctl is-active guest-saig32.service caddy cloudcli selfpp-ceo
curl --max-time 15 -sS -w ' STATUS %{http_code}\n' -H 'Origin: https://projects.wuduoyi.cn' -H 'Content-Type: application/json' --resolve projects.wuduoyi.cn:443:127.0.0.1 -d '{"q":"Can I stash my luggage before my room is ready?"}' https://projects.wuduoyi.cn/saig32/api/route
