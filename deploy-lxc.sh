#!/usr/bin/env bash
# Install/update the public static application on a dedicated Debian LXC.
set -Eeuo pipefail

TAG="${1:-}"
[[ $EUID -eq 0 ]] || { echo "Run as root in the target LXC." >&2; exit 1; }
[[ $TAG =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Usage: bash deploy-lxc.sh vX.Y.Z" >&2; exit 1; }
BASE=/opt/mappingdiscovery
CONFIG=/etc/mappingdiscovery
DATA=/var/lib/mappingdiscovery
REPO=https://github.com/Blarm1959/MappingDiscovery-App.git
PORT=8183
install -d -m 0755 "$BASE" "$BASE/releases" "$CONFIG" "$DATA"
if [[ -n ${MAPPINGDISCOVERY_BIND_ADDRESS:-} ]]; then
    BIND=$MAPPINGDISCOVERY_BIND_ADDRESS
elif [[ -f "$CONFIG/bind-address" ]]; then
    read -r BIND < "$CONFIG/bind-address"
else
    BIND=127.0.0.1
fi
if [[ ! $BIND =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
    echo "Invalid IPv4 bind address." >&2; exit 1
fi
IFS=. read -r a b c d <<<"$BIND"
for octet in "$a" "$b" "$c" "$d"; do
    [[ $octet =~ ^(0|[1-9][0-9]{0,2})$ ]] && (( 10#$octet <= 255 )) || { echo "Invalid IPv4 octet." >&2; exit 1; }
done
# Require a locally configured address, unless using loopback.
if [[ $BIND != 127.0.0.1 ]] && ! ip -o -4 addr show | awk '{split($4,a,"/");print a[1]}' | grep -Fxq "$BIND"; then
    echo "Bind address $BIND is not assigned locally." >&2; exit 1
fi
NEW_NGINX=0
command -v nginx >/dev/null || NEW_NGINX=1
if ! command -v git >/dev/null || (( NEW_NGINX )) || ! command -v curl >/dev/null || ! command -v python3 >/dev/null; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get update
    apt-get install -y --no-install-recommends ca-certificates git curl nginx-light python3
    apt-get clean
fi
# Remove only the default site on a fresh installation in this dedicated LXC.
if (( NEW_NGINX )) && [[ -L /etc/nginx/sites-enabled/default ]]; then
    unlink /etc/nginx/sites-enabled/default
fi
TMP=$(mktemp -d "$BASE/.deploy.XXXXXX")
cleanup(){ rm -rf -- "$TMP"; }
trap cleanup EXIT
git clone --quiet --depth 1 --branch "$TAG" --single-branch "$REPO" "$TMP/repo"
git -C "$TMP/repo" describe --tags --exact-match HEAD | grep -Fxq "$TAG"
for f in saved-places-api.py index.html styles.css app.js historical.js deep-time.js archive.js archive-scans.json sources.json vendor/leaflet/leaflet.js vendor/leaflet/leaflet.css vendor/leaflet/LEAFLET-LICENSE.txt; do
    [[ -s "$TMP/repo/$f" ]] || { echo "Release missing $f" >&2; exit 1; }
done
mkdir "$TMP/site"
cp "$TMP/repo/"{index.html,styles.css,app.js,historical.js,deep-time.js,archive.js,archive-scans.json,sources.json} "$TMP/site/"
cp -a "$TMP/repo/vendor" "$TMP/site/"
# Create the served version marker from the checked-out tag, not the mirrored metadata.
printf '{"version":"%s"}\n' "${TAG#v}" > "$TMP/site/release.json"
chmod -R a+rX "$TMP/site"
DEST="$BASE/releases/$TAG"
if [[ -e $DEST ]]; then
    diff -qr "$TMP/site" "$DEST" >/dev/null || { echo "Existing version directory differs from tagged release; refusing overwrite." >&2; exit 1; }
else
    mv "$TMP/site" "$DEST"
fi
if [[ -e "$BASE/www" && ! -L "$BASE/www" ]]; then
    echo "$BASE/www exists and is not a symbolic link; refusing overwrite." >&2; exit 1
fi
# Persistent, small, LAN-only named points. Keep their data outside the web root.
install -d -m 0750 -o www-data -g www-data "$DATA/saved-places"
python3 -c 'import ast,sys; ast.parse(open(sys.argv[1],encoding="utf-8").read())' "$TMP/repo/saved-places-api.py"
install -m 0644 "$TMP/repo/saved-places-api.py" "$BASE/saved-places-api.py"
cat > "$TMP/places.service" <<UNIT
[Unit]
Description=MappingDiscovery saved world points
After=network.target
[Service]
Type=simple
User=www-data
Group=www-data
UMask=0077
NoNewPrivileges=yes
ExecStart=/usr/bin/python3 $BASE/saved-places-api.py --data $DATA/saved-places/places.json --houses $DATA/study-locations.json --origin http://$BIND:$PORT
Restart=on-failure
RestartSec=2
[Install]
WantedBy=multi-user.target
UNIT
install -m 0644 "$TMP/places.service" /etc/systemd/system/mappingdiscovery-places.service
systemctl daemon-reload
systemctl enable mappingdiscovery-places.service
systemctl restart mappingdiscovery-places.service
# systemctl restart returns before a Type=simple process binds its socket.
catalogue_ready=0
for attempt in {1..20}; do
    if curl -fsS --max-time 2 http://127.0.0.1:18183/api/saved-places >/dev/null 2>&1; then
        catalogue_ready=1; break
    fi
    sleep 1
done
if (( ! catalogue_ready )); then
    echo "Saved places service did not become ready. Inspect: journalctl -u mappingdiscovery-places -n 30 --no-pager" >&2
    exit 1
fi

CONF=/etc/nginx/conf.d/mappingdiscovery.conf
[[ ! -f $CONF ]] || cp "$CONF" "$TMP/previous.conf"
cat > "$TMP/nginx.conf" <<CONF
server {
    listen $BIND:$PORT;
    server_name _;
    root $BASE/www;
    index index.html;
    access_log off;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header X-Content-Type-Options "nosniff" always;
    location = /api/status {
        default_type application/json;
        return 200 '{"status":"ok","version":"${TAG#v}"}';
    }
    # The restricted browser API key is configured separately, never in the Git checkout.
    location = /api/maptiler-config {
        alias $CONFIG/maptiler.json;
        default_type application/json;
        add_header Cache-Control "no-store" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    }
    # Private shared locations are loaded from persistent local data, not the release.
    location = /api/study-locations {
        alias $DATA/study-locations.json;
        default_type application/json;
        limit_except GET { deny all; }
        add_header Cache-Control "no-store" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    }
    location = /api/saved-places {
        client_max_body_size 128k;
        proxy_pass http://127.0.0.1:18183;
        proxy_set_header Host 127.0.0.1;
        proxy_set_header Origin \$http_origin;
        proxy_connect_timeout 3s;
        proxy_read_timeout 10s;
        add_header Cache-Control "no-store" always;
        add_header X-Content-Type-Options "nosniff" always;
    }
    location / { try_files \$uri \$uri/ =404; }
    location ~ /\\. { deny all; }
}
CONF
install -m 0644 "$TMP/nginx.conf" "$CONF"
if ! nginx -t; then
    if [[ -f "$TMP/previous.conf" ]]; then install -m 0644 "$TMP/previous.conf" "$CONF"; else rm -f "$CONF"; fi
    exit 1
fi
ln -s "$DEST" "$TMP/www"
mv -Tf "$TMP/www" "$BASE/www"
printf '%s\n' "$BIND" > "$CONFIG/bind-address"
systemctl enable --now nginx
systemctl reload nginx
# Nginx reload is asynchronous: old workers can still briefly serve the old
# release and lack the new API route. Only accept the requested version.
expected=$(printf '{"status":"ok","version":"%s"}' "${TAG#v}")
ready=0
for attempt in {1..20}; do
    status=$(curl -fsS --max-time 2 "http://$BIND:$PORT/api/status" 2>/dev/null) || status=""
    if [[ "$status" == "$expected" ]] &&
        curl -fsS --max-time 3 "http://$BIND:$PORT/" >/dev/null 2>&1 &&
        curl -fsS --max-time 3 "http://$BIND:$PORT/api/saved-places" >/dev/null 2>&1; then
        ready=1; break
    fi
    sleep 1
done
if (( ! ready )); then
    echo "Deployment verification did not reach $TAG with a working saved-places route. Check Nginx and mappingdiscovery-places.service." >&2
    exit 1
fi
printf '%s\n' "$status"
printf 'MappingDiscovery %s deployed: http://%s:%s/\n' "$TAG" "$BIND" "$PORT"
df -h /
