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
if ! command -v git >/dev/null || (( NEW_NGINX )) || ! command -v curl >/dev/null; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get update
    apt-get install -y --no-install-recommends ca-certificates git curl nginx-light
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
for f in index.html styles.css app.js historical.js archive.js archive-scans.json sources.json vendor/leaflet/leaflet.js vendor/leaflet/leaflet.css vendor/leaflet/LEAFLET-LICENSE.txt; do
    [[ -s "$TMP/repo/$f" ]] || { echo "Release missing $f" >&2; exit 1; }
done
mkdir "$TMP/site"
cp "$TMP/repo/"{index.html,styles.css,app.js,historical.js,archive.js,archive-scans.json,sources.json} "$TMP/site/"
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
curl --fail --silent --show-error --max-time 15 "http://$BIND:$PORT/api/status"
echo
curl --fail --silent --show-error --max-time 15 "http://$BIND:$PORT/" >/dev/null
printf 'MappingDiscovery %s deployed: http://%s:%s/\n' "$TAG" "$BIND" "$PORT"
df -h /
