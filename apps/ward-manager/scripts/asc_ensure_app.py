#!/usr/bin/env python3
"""Create Bundle ID and App Store Connect app record for PocketSuite if missing."""
import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

import certifi
import jwt  # PyJWT

SSL_CTX = ssl.create_default_context(cafile=certifi.where())


def load_env():
    path = os.path.expanduser("~/.appstoreconnect/handover.env")
    env = {}
    if os.path.isfile(path):
        with open(path) as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip()
    for key in ("ASC_KEY_ID", "ASC_ISSUER_ID", "ASC_KEY_PATH"):
        if key not in env:
            env[key] = os.environ.get(key, "")
    if not all(env.get(k) for k in ("ASC_KEY_ID", "ASC_ISSUER_ID", "ASC_KEY_PATH")):
        print("Missing ASC_KEY_ID, ASC_ISSUER_ID, or ASC_KEY_PATH", file=sys.stderr)
        sys.exit(1)
    return env


def token(env):
    with open(env["ASC_KEY_PATH"]) as f:
        key = f.read()
    return jwt.encode(
        {"iss": env["ASC_ISSUER_ID"], "exp": int(time.time()) + 1200, "aud": "appstoreconnect-v1"},
        key,
        algorithm="ES256",
        headers={"kid": env["ASC_KEY_ID"]},
    )


def api(env, method, path, body=None):
    url = "https://api.appstoreconnect.apple.com" + path
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", f"Bearer {token(env)}")
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, context=SSL_CTX) as res:
            return res.status, json.loads(res.read().decode())
    except urllib.error.HTTPError as e:
        err = e.read().decode()
        try:
            err = json.loads(err)
        except json.JSONDecodeError:
            pass
        return e.code, err


BUNDLE = "com.drshamiyah.pocketsuite"
APP_NAME = "PocketSuite"
SKU = "pocketsuite-ward"


def main():
    env = load_env()
    status, body = api(env, "GET", f"/v1/apps?filter[bundleId]={urllib.parse.quote(BUNDLE)}&limit=1")
    if status == 200 and body.get("data"):
        print(f"App record exists: {body['data'][0]['id']}")
        return 0
    if status != 200:
        print(f"Could not list apps ({status}): {body}", file=sys.stderr)
        return 1

    status, bids = api(env, "GET", f"/v1/bundleIds?filter[identifier]={urllib.parse.quote(BUNDLE)}&limit=1")
    bundle_id = None
    if status == 200 and bids.get("data"):
        bundle_id = bids["data"][0]["id"]
        print(f"Bundle ID exists: {bundle_id}")
    else:
        create = {
            "data": {
                "type": "bundleIds",
                "attributes": {
                    "identifier": BUNDLE,
                    "name": APP_NAME,
                    "platform": "IOS",
                },
            }
        }
        status, created = api(env, "POST", "/v1/bundleIds", create)
        if status not in (200, 201):
            print(f"Failed to create bundle ID ({status}): {created}", file=sys.stderr)
            return 1
        bundle_id = created["data"]["id"]
        print(f"Created bundle ID: {bundle_id}")

    create_app = {
        "data": {
            "type": "apps",
            "attributes": {
                "bundleId": BUNDLE,
                "name": APP_NAME,
                "sku": SKU,
                "primaryLocale": "en-GB",
            },
            "relationships": {
                "bundleId": {"data": {"type": "bundleIds", "id": bundle_id}},
            },
        }
    }
    status, app = api(env, "POST", "/v1/apps", create_app)
    if status in (200, 201):
        print(f"Created App Store Connect app: {app['data']['id']}")
        return 0
    if status == 403:
        print(
            "No App Store Connect app record yet, and this API key cannot create one.\n"
            "One-time in a browser: App Store Connect → Apps → + → New App\n"
            f"  Name: {APP_NAME}\n"
            f"  Bundle ID: {BUNDLE}\n"
            f"  SKU: {SKU}\n"
            "Then run: npm run ios:upload -w apps/ward-manager",
            file=sys.stderr,
        )
        return 2
    print(f"Failed to create app ({status}): {app}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())