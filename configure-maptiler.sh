#!/usr/bin/env bash
# One-time configuration; the restricted browser key is kept outside Git.
set -Eeuo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root in the MappingDiscovery LXC." >&2; exit 1; }
CONFIG=/etc/mappingdiscovery
install -d -m 0755 "$CONFIG"
read -rsp "Paste your restricted MapTiler API key, then press Enter: " KEY
echo
[[ $KEY =~ ^[A-Za-z0-9_-]{10,200}$ ]] || { echo "Invalid key format. No existing configuration changed." >&2; exit 1; }
umask 077
TMP=$(mktemp "$CONFIG/.maptiler.XXXXXX")
trap 'rm -f -- "$TMP"; unset KEY' EXIT
printf '{"key":"%s"}\n' "$KEY" > "$TMP"
chown root:www-data "$TMP"
chmod 0640 "$TMP"
mv -f "$TMP" "$CONFIG/maptiler.json"
unset KEY
echo "MapTiler key configured. Refresh MappingDiscovery and choose a map edition."
if [[ -s "$CONFIG/bind-address" ]]; then
    read -r BIND < "$CONFIG/bind-address"
    if curl -fsS --max-time 10 "http://$BIND:8183/api/maptiler-config" >/dev/null; then
        echo "Local configuration endpoint is available."
    else
        echo "Local configuration endpoint not yet available. Deploy v1.0.3 or newer and retry." >&2
    fi
fi
