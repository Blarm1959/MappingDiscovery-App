#!/usr/bin/env bash
# Import a private catalogue supplied locally; never fetch personal data from the public app repo.
set -Eeuo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root in the MappingDiscovery LXC." >&2; exit 1; }
DATA=/var/lib/mappingdiscovery
install -d -m 0755 "$DATA"
if ! command -v jq >/dev/null; then
    apt-get update
    apt-get install -y --no-install-recommends jq
    apt-get clean
fi
umask 077
TMP=$(mktemp "$DATA/.locations.XXXXXX")
trap 'rm -f -- "$TMP"; unset CATALOGUE' EXIT
read -rsp "Paste the single-line private location catalogue, then press Enter: " CATALOGUE
echo
[[ ${#CATALOGUE} -le 262144 ]] || { echo "Catalogue is too large; not changed." >&2; exit 1; }
printf '%s\n' "$CATALOGUE" > "$TMP"
unset CATALOGUE
if ! jq -e '
  def str($n): type=="string" and length<=$n;
  def number_between($min;$max): type=="number" and . >= $min and . <= $max;
  def date: type=="string" and test("^[1-9][0-9]{3}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$") and
    (. as $d | try (strptime("%Y-%m-%d")|mktime|strftime("%Y-%m-%d")==$d) catch false);
  .schemaVersion==1 and (.locations|type=="array" and length>=1 and length<=1000) and
  (all(.locations[];
    (.id|type=="string" and test("^[a-z0-9][a-z0-9-]{0,79}$") and .!="corbridge") and
    (.name|str(80) and test("\\S")) and (.lat|number_between(49;61)) and
    (.lon|number_between(-9;3)) and (.radius|number_between(1;20)) and
    ((.description//"")|str(200)) and ((.what3words//"")|str(200)) and
    (.fromDate|date) and (.fromDayKnown|type=="boolean") and
    (.fromDayKnown or (.fromDate|endswith("-01"))) and
    (if .toDate==null then .toDayKnown==null else
       (.toDate|date) and .toDate>=.fromDate and (.toDayKnown|type=="boolean") and
       (.toDayKnown or (.toDate|endswith("-01"))) end)
  )) and ([.locations[].id]|length==(unique|length)) and
  ([.locations[].name|ascii_downcase]|length==(unique|length)) and
  (.defaultId as $d | any(.locations[]; .id==$d))
' "$TMP" >/dev/null; then
    echo "Invalid location catalogue. Existing catalogue not changed." >&2
    exit 1
fi
# Preserve the previous valid file for recovery; atomically replace the active copy.
if [[ -f "$DATA/study-locations.json" ]]; then
    install -o root -g root -m 0600 "$DATA/study-locations.json" "$DATA/study-locations.previous.json"
fi
chown root:www-data "$TMP"
chmod 0640 "$TMP"
mv -f "$TMP" "$DATA/study-locations.json"
printf 'Shared catalogue installed: %s location(s). Refresh the app.\n' "$(jq '.locations|length' "$DATA/study-locations.json")"
