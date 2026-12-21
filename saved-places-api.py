#!/usr/bin/env python3
"""LAN-only unified place catalogue. Imported residences remain a recovery source."""
import argparse
import datetime
import json
import math
import os
import tempfile
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

MAX_POINTS = 1000
MAX_BODY = 131072
LOCK = threading.Lock()
OWNER_ID = "user-owner"
SCHEMA_VERSION = 3


def valid_id(value):
    return isinstance(value, str) and 1 <= len(value) <= 100 and all(c in "abcdefghijklmnopqrstuvwxyz0123456789-" for c in value)


def default_identity():
    # Single trusted-LAN profile until real authentication is designed.
    # No credentials or named family accounts are created.
    return {
        "users": [{"id": OWNER_ID, "displayName": "Owner", "role": "administrator", "enabled": True}],
        "groups": [],
        "userGroups": [],
        "importedHouseOwnerId": OWNER_ID,
    }


def identity_records(state):
    """Validate stable user/group IDs and many-to-many membership records."""
    users, groups, memberships = state.get("users"), state.get("groups"), state.get("userGroups")
    if not all(isinstance(x, list) and len(x) <= MAX_POINTS for x in (users, groups, memberships)):
        raise ValueError("Invalid identity catalogue.")
    def index(records, name):
        if not all(isinstance(r, dict) and valid_id(r.get("id")) for r in records):
            raise ValueError("Invalid " + name + " ID.")
        result = {r["id"]: r for r in records}
        if len(result) != len(records):
            raise ValueError("Duplicate " + name + " ID.")
        return result
    u, g, m = index(users, "user"), index(groups, "group"), index(memberships, "membership")
    def good_name(value):
        return isinstance(value, str) and bool(value.strip()) and len(value) <= 80 and not any(ord(c)<32 for c in value)
    if not all(good_name(r.get("displayName")) and r.get("role") in ("administrator", "user")
               and type(r.get("enabled")) is bool for r in u.values()):
        raise ValueError("Invalid user.")
    if not all(good_name(r.get("name")) for r in g.values()):
        raise ValueError("Invalid group.")
    if len({r["name"].casefold() for r in g.values()}) != len(g):
        raise ValueError("Duplicate group name.")
    if not all(r.get("userId") in u and r.get("groupId") in g for r in m.values()):
        raise ValueError("Invalid group membership.")
    if len({(r["userId"], r["groupId"]) for r in m.values()}) != len(m):
        raise ValueError("Duplicate group membership.")
    if (OWNER_ID not in u or u[OWNER_ID]["role"] != "administrator" or not u[OWNER_ID]["enabled"]
            or state.get("importedHouseOwnerId") not in u):
        raise ValueError("Missing local owner or residence owner.")
    return u, g, m


def own_rows(rows, user_id):
    return [p for p in rows if p["userId"] == user_id]


def admin_cleanup_targets(state, rows, actor_id, *, authenticated=False, group_id=None, include_permanent=False):
    """Future policy helper only; it is deliberately not an HTTP action.
    A real login must establish actor_id and authenticated server-side.
    """
    users, groups, membership = identity_records(state)
    actor = users.get(actor_id)
    if not authenticated or not actor or actor["role"] != "administrator" or not actor["enabled"]:
        raise PermissionError("Authenticated administrator required.")
    if group_id is not None and group_id not in groups:
        raise ValueError("Unknown group.")
    allowed = {r["userId"] for r in membership.values() if r["groupId"] == group_id} if group_id is not None else set(users)
    # Protected regardless of group membership or the include-permanent option.
    allowed = {i for i in allowed if i != actor_id and users[i]["role"] == "user"}
    return {p["id"] for p in rows if p["userId"] in allowed and (include_permanent or not p["permanent"])}



def point_fields(value):
    if not isinstance(value, dict):
        raise ValueError("Invalid place.")
    name = value.get("name")
    if not isinstance(name, str) or not name.strip() or len(name.strip()) > 80 or any(ord(c) < 32 for c in name):
        raise ValueError("Enter a name of 1–80 characters.")
    lat, lon = value.get("lat"), value.get("lon")
    for coordinate, limit in ((lat, 90), (lon, 180)):
        if (isinstance(coordinate, bool) or not isinstance(coordinate, (int, float))
                or not -limit <= coordinate <= limit or not math.isfinite(coordinate)):
            raise ValueError("Invalid coordinates.")
    return {"name": name.strip(), "lat": lat, "lon": lon}


def check_date(value):
    if not isinstance(value, str) or datetime.date.fromisoformat(value).isoformat() != value:
        raise ValueError("Invalid residence date.")
    return value


def place(value, *, kind=None, identifier=None, default_permanent=False):
    p = point_fields(value)
    identifier = identifier or value.get("id")
    if not valid_id(identifier):
        raise ValueError("Invalid place ID.")
    kind = kind or value.get("kind", "place")
    if kind not in ("house", "place"):
        raise ValueError("Invalid place type.")
    perm = value.get("permanent", default_permanent)
    if type(perm) is not bool:
        raise ValueError("Invalid permanent flag.")
    user_id = value.get("userId")
    if not valid_id(user_id):
        raise ValueError("Invalid or missing owner ID.")
    p.update(id=identifier, kind=kind, permanent=perm, userId=user_id)
    if kind == "house":
        start = check_date(value.get("fromDate"))
        end = value.get("toDate")
        if end is not None and check_date(end) < start:
            raise ValueError("Residence end precedes start.")
        p.update(fromDate=start, toDate=end, fromDayKnown=value.get("fromDayKnown") is not False,
                 toDayKnown=None if end is None else value.get("toDayKnown") is not False,
                 radius=value.get("radius", 5), description=str(value.get("description", ""))[:200],
                 what3words=str(value.get("what3words", ""))[:200])
        if not 1 <= p["radius"] <= 20:
            raise ValueError("Invalid residence radius.")
    return p


def json_file(path, default):
    if not path or not path.exists():
        return default
    if path.stat().st_size > 1024 * 1024:
        raise ValueError("Catalogue too large.")
    return json.loads(path.read_text(encoding="utf-8"))


def load_catalogue(path, houses):
    base = json_file(houses, {"schemaVersion": 1, "locations": []})
    if not isinstance(base, dict) or base.get("schemaVersion") != 1 or not isinstance(base.get("locations"), list):
        raise ValueError("Invalid residence recovery catalogue.")
    original = json_file(path, {"schemaVersion": SCHEMA_VERSION, "places": [], "houseOverrides": {}, "deletedHouseIds": [], **default_identity()})
    if not isinstance(original, dict) or not isinstance(original.get("places"), list):
        raise ValueError("Invalid saved places file.")
    if original.get("schemaVersion") == 1:
        rows = [place(dict(p, userId=OWNER_ID), identifier="place-"+uuid.uuid5(uuid.NAMESPACE_URL, json.dumps(point_fields(p), sort_keys=True)).hex) for p in original["places"]]
        original = {"schemaVersion": 2, "places": rows, "houseOverrides": {}, "deletedHouseIds": []}
    if original.get("schemaVersion") == 2:
        original = {**original, **default_identity(), "schemaVersion": SCHEMA_VERSION,
                    "places": [dict(p, userId=OWNER_ID) for p in original["places"]]}
    if original.get("schemaVersion") != SCHEMA_VERSION:
        raise ValueError("Invalid saved places file.")
    users, _, _ = identity_records(original)
    imported = [place(dict(h, userId=original["importedHouseOwnerId"]), kind="house", default_permanent=True) for h in base["locations"]]
    rows = [place(p) for p in original["places"]]
    overrides, deleted = original.get("houseOverrides"), original.get("deletedHouseIds")
    if not isinstance(overrides, dict) or not all(valid_id(k) and type(v) is bool for k,v in overrides.items()) or not isinstance(deleted, list) or not all(valid_id(i) for i in deleted):
        raise ValueError("Invalid house metadata.")
    state = {**original, "schemaVersion": SCHEMA_VERSION, "places": rows, "houseOverrides": overrides, "deletedHouseIds": deleted}
    combined = [dict(h, permanent=overrides.get(h["id"], True)) for h in imported if h["id"] not in deleted] + rows
    if (any(p["userId"] not in users for p in combined) or len(combined)>MAX_POINTS
            or len({p["id"] for p in combined})!=len(combined)
            or len({(p["userId"],p["name"].casefold()) for p in combined})!=len(combined)):
        raise ValueError("Unknown owner, duplicate or excessive entries in catalogue.")
    return state, combined, {h["id"] for h in imported}, base.get("defaultId")


def save_state(path, state):
    fd, tmp = tempfile.mkstemp(prefix=".places-", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(state, f, ensure_ascii=False, allow_nan=False)
            f.write("\n")
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def ensure_schema(path, houses):
    """Persist an initial or migrated catalogue, preserving the original bytes once."""
    state, _, _, _ = load_catalogue(path, houses)
    existing = json_file(path, None)
    if existing is None or existing.get("schemaVersion") != SCHEMA_VERSION:
        if existing is not None:
            backup = path.with_name(path.stem + ".pre-v3.json")
            # Exclusive creation: an earlier backup MUST not be replaced.
            try:
                fd = os.open(backup, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            except FileExistsError:
                pass
            else:
                with os.fdopen(fd, "wb") as f:
                    f.write(path.read_bytes())
                    f.flush()
                    os.fsync(f.fileno())
        save_state(path, state)


def response_data(rows, default, state):
    rows = own_rows(rows, OWNER_ID)
    return {"schemaVersion": SCHEMA_VERSION, "places": rows,
            "defaultId": default if any(p["id"] == default for p in rows) else None,
            "currentUserId": OWNER_ID, "profileMode": "local-single-user"}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def reply(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False, allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path != "/api/saved-places":
            return self.reply(404, {"error": "Not found."})
        try:
            with LOCK:
                state, rows, _, default = load_catalogue(self.server.data_path, self.server.houses)
            self.reply(200, response_data(rows, default, state))
        except (OSError, ValueError, TypeError):
            self.reply(500, {"error": "Catalogue cannot be read. Existing data has not been changed."})

    def do_POST(self):
        if self.path != "/api/saved-places":
            return self.reply(404, {"error": "Not found."})
        if self.headers.get("Origin") != self.server.origin:
            return self.reply(403, {"error": "Only the local MappingDiscovery application can change places."})
        if self.headers.get_content_type() != "application/json":
            return self.reply(415, {"error": "Expected JSON."})
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if not 0 < length <= MAX_BODY:
            return self.reply(413, {"error": "Invalid request size."})
        try:
            body = json.loads(self.rfile.read(length))
            if not isinstance(body, dict):
                raise ValueError()
        except (UnicodeError, ValueError):
            return self.reply(400, {"error": "Invalid request."})
        try:
            with LOCK:
                state, rows, base_ids, default = load_catalogue(self.server.data_path, self.server.houses)
                action = body.get("action", "add")
                # No browser-supplied identities, group IDs, roles or impersonation.
                if any(key in body for key in ("userId", "groupId", "userGroupId", "role", "actorId")):
                    return self.reply(403, {"error":"User and group identities cannot be selected by this local application."})
                if any(key in body for key in ("scope", "admin", "targetUserId")):
                    return self.reply(403, {"error":"Cross-user operations require a future authenticated administrator login."})
                visible = own_rows(rows, OWNER_ID)
                existing = {p["id"]:p for p in visible}
                def remove(ids):
                    for identifier in ids:
                        if identifier in base_ids:
                            if identifier not in state["deletedHouseIds"]:
                                state["deletedHouseIds"].append(identifier)
                            state["houseOverrides"].pop(identifier, None)
                    state["places"] = [p for p in state["places"] if p["id"] not in ids]
                if action == "add":
                    try:
                        kind = body.get("kind", "place")
                        item = place(dict(body, userId=OWNER_ID), kind=kind, identifier=("house-" if kind=="house" else "place-")+uuid.uuid4().hex, default_permanent=kind=="house")
                    except (ValueError, TypeError):
                        return self.reply(400, {"error": "Enter valid name, coordinates and residence dates where applicable."})
                    duplicate = next((p for p in visible if p["name"].casefold()==item["name"].casefold()), None)
                    if duplicate:
                        return self.reply(409, {"error": "That name is already saved. Choose a different name."})
                    if len(rows)>=MAX_POINTS:
                        return self.reply(409, {"error": "The places list is full."})
                    state["places"].append(item)
                elif action == "permanent":
                    identifier, permanent = body.get("id"), body.get("permanent")
                    if not isinstance(identifier,str) or identifier not in existing or type(permanent) is not bool:
                        return self.reply(409, {"error":"Place has changed or is missing. Refresh the list."})
                    if identifier in base_ids:
                        state["houseOverrides"][identifier]=permanent
                    else:
                        next(p for p in state["places"] if p["id"]==identifier)["permanent"]=permanent
                elif action == "delete":
                    identifier = body.get("id")
                    if not isinstance(identifier,str) or identifier not in existing or body.get("confirmed") is not True:
                        return self.reply(409, {"error":"Explicit confirmation and an existing place are required."})
                    if body.get("permanent") is not existing[identifier]["permanent"]:
                        return self.reply(409, {"error":"This place has changed. Refresh before deleting."})
                    remove({identifier})
                elif action == "tidy":
                    include = body.get("includePermanent", False)
                    if type(include) is not bool:
                        return self.reply(400, {"error":"Invalid include-permanent option."})
                    if include and body.get("confirmedPermanent") is not True:
                        return self.reply(409, {"error":"Explicit confirmation to remove permanent places is required."})
                    current = {p["id"] for p in visible if include or not p["permanent"]}
                    ids = body.get("ids")
                    if (body.get("confirmed") is not True or not isinstance(ids,list)
                            or not all(isinstance(i,str) for i in ids) or set(ids)!=current):
                        return self.reply(409, {"error":"The selected list has changed. Refresh before deleting."})
                    remove(current)
                else:
                    return self.reply(400, {"error":"Unknown catalogue action."})
                save_state(self.server.data_path, state)
                updated_state, updated, _, default = load_catalogue(self.server.data_path, self.server.houses)
            self.reply(201 if action=="add" else 200,response_data(updated,default,updated_state))
        except (OSError, ValueError, TypeError):
            self.reply(500, {"error":"Catalogue could not be updated. Check the LXC service."})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", required=True, type=Path)
    parser.add_argument("--houses", type=Path)
    parser.add_argument("--origin", required=True)
    parser.add_argument("--port", default=18183, type=int)
    args = parser.parse_args()
    ensure_schema(args.data, args.houses)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    server.data_path, server.houses, server.origin = args.data, args.houses, args.origin
    server.serve_forever()


if __name__ == "__main__":
    main()
