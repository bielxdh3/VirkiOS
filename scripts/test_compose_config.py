#!/usr/bin/env python3
"""Checks docker-compose.yml without building anything: resource limits on every service, the configurable
BentoPDF origin and the proxy settings. Usage: python3 scripts/test_compose_config.py"""
import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
failures = []


def compose(file="docker-compose.yml", profiles=(), **env):
    full = {k: v for k, v in os.environ.items() if not k.startswith("VIRKI_")}
    full.update(env)
    out = subprocess.run(
        ["docker", "compose", *[a for p in profiles for a in ("--profile", p)], "-f", str(ROOT / file), "config", "--format", "json"],
        capture_output=True, text=True, env=full, cwd=ROOT,
    )
    if out.returncode != 0:
        print(out.stderr)
        sys.exit(2)
    return json.loads(out.stdout)["services"]


def check(label, ok):
    print(("ok   " if ok else "FAIL ") + label)
    if not ok:
        failures.append(label)


def to_bytes(value):
    return int(value) if value is not None else None


default = compose()
for name, service in default.items():
    mem = to_bytes(service.get("mem_limit"))
    cpus = service.get("cpus")
    check(f"{name}: memory limit set ({mem})", bool(mem) and mem > 0)
    check(f"{name}: cpu limit set ({cpus})", bool(cpus) and float(cpus) > 0)

check("portal default limit is 512 MiB", to_bytes(default["virki-os"].get("mem_limit")) == 512 * 1024 * 1024)
check("api default limit is 256 MiB", to_bytes(default["virki-api"].get("mem_limit")) == 256 * 1024 * 1024)
api_stats = default["virki-api"]
check("API reads the stats database URL from a secret file",
      api_stats.get("environment", {}).get("STATS_DATABASE_URL_FILE") == "/run/secrets/virki_stats_database_url"
      and any(secret.get("source") == "virki_stats_database_url" for secret in api_stats.get("secrets", [])))
check("API reaches stats PostgreSQL only on the default and internal stats networks",
      set(api_stats.get("networks", {})) == {"default", "stats-db"})

bento = lambda services: services["bentopdf"]["build"]["args"]["WASM_ORIGIN"]
check("WASM_ORIGIN defaults to the local port", bento(default) == "http://127.0.0.1:8473")
check("WASM_ORIGIN follows VIRKI_PORT", bento(compose(VIRKI_PORT="9000")) == "http://127.0.0.1:9000")
check("WASM_ORIGIN can be set to a public origin",
      bento(compose(VIRKI_WASM_ORIGIN="https://util.example.test")) == "https://util.example.test")

tuned = compose(VIRKI_OS_MEM_LIMIT="1g", VIRKI_API_CPUS="2")
check("portal memory limit is overridable", to_bytes(tuned["virki-os"].get("mem_limit")) == 1024 * 1024 * 1024)
check("api cpu limit is overridable", float(tuned["virki-api"].get("cpus") or 0) == 2.0)

portal_env = default["virki-os"].get("environment", {})
check("portal trusts no proxy by default", portal_env.get("TRUSTED_PROXY_CIDR", "") == "")
check("API believes the portal's X-Real-IP", default["virki-api"]["environment"].get("TRUSTED_PROXY") == "1")
proxied = compose(VIRKI_TRUSTED_PROXY_CIDR="172.18.0.0/16")["virki-os"]["environment"]
check("trusted proxy range reaches the portal", proxied.get("TRUSTED_PROXY_CIDR") == "172.18.0.0/16")

for name, service in default.items():
    check(f"{name}: healthcheck defined", bool(service.get("healthcheck", {}).get("test")))
    options = (service.get("logging") or {}).get("options", {})
    check(f"{name}: log rotation configured", bool(options.get("max-size")) and bool(options.get("max-file")))

digests = {f"VIRKI_{n}_DIGEST": "sha256:" + str(i) * 64 for i, n in enumerate(["PORTAL", "API", "BENTOPDF", "CYBERCHEF", "OMNITOOLS", "WHISPER"])}
digests["VIRKI_AUTH_DIGEST"] = "sha256:" + "9" * 64
prod = compose("docker-compose.prod.yml", **digests, VIRKI_PUBLIC_ORIGIN="https://util.example.test", VIRKI_OIDC_CLIENT_ID="virkios_client_1")
check("production compose has the six services plus sign-in", sorted(prod) == sorted([*default, "virki-auth", "virki-db"]))
for name, service in prod.items():
    image = service.get("image", "")
    check(f"{name} (prod): image pinned by digest", "@sha256:" in image and ":latest" not in image)
    check(f"{name} (prod): nothing is built", "build" not in service)
    check(f"{name} (prod): healthcheck, log rotation and limits",
          bool(service.get("healthcheck", {}).get("test")) and bool((service.get("logging") or {}).get("options", {}).get("max-size"))
          and bool(service.get("mem_limit")) and bool(service.get("cpus")))
check("production portal stays on loopback", prod["virki-os"]["ports"][0].get("host_ip") == "127.0.0.1")
missing = subprocess.run(["docker", "compose", "-f", str(ROOT / "docker-compose.prod.yml"), "config", "--quiet"],
                         capture_output=True, text=True, cwd=ROOT,
                         env={k: v for k, v in os.environ.items() if not k.startswith("VIRKI_")})
check("production compose refuses to start without digests", missing.returncode != 0)

# ---- sign-in (virki-auth + its own PostgreSQL) ----
SECRETS = {"VIRKI_PUBLIC_ORIGIN": "https://util.example.test", "VIRKI_OIDC_CLIENT_ID": "virkios_client_1"}
auth = compose(profiles=["auth"], **SECRETS)
check("auth services exist only with the auth profile", "virki-auth" not in default and "virki-db" not in default and {"virki-auth", "virki-db"} <= set(auth))
for name in ("virki-auth", "virki-db"):
    service = auth[name]
    check(f"{name}: no published port", not service.get("ports"))
    check(f"{name}: limits, healthcheck and log rotation",
          bool(service.get("mem_limit")) and bool(service.get("cpus")) and bool(service.get("healthcheck", {}).get("test"))
          and bool((service.get("logging") or {}).get("options", {}).get("max-size")))
db = auth["virki-db"]
check("auth service uses auth-db while virki-db also joins stats-db",
      set(db.get("networks", {})) == {"auth-db", "stats-db"}
      and "auth-db" in auth["virki-auth"].get("networks", {}))
check("stats database shares virki-db on a separate internal network",
      set(db.get("networks", {})) == {"auth-db", "stats-db"}
      and "auth-db" not in api_stats.get("networks", {}))
check("database data lives in a named volume", any(v.get("type") == "volume" and v.get("target") == "/var/lib/postgresql/data" for v in db.get("volumes", [])))
check("database mounts the idempotent stats bootstrap and schema",
      {"/docker-entrypoint-initdb.d/10-tool-stats.sh", "/docker-entrypoint-initdb.d/20-tool-stats.sql.template"}
      <= {v.get("target") for v in db.get("volumes", [])})
check("database password comes from a secret file", "POSTGRES_PASSWORD_FILE" in db.get("environment", {}) and "POSTGRES_PASSWORD" not in db.get("environment", {}))
check("stats database URL is a secret in both API and database containers",
      all(any(secret.get("source") == "virki_stats_database_url" for secret in auth[name].get("secrets", [])) for name in ("virki-api", "virki-db")))
check("database image is pinned by digest", "@sha256:" in db["image"])
env = auth["virki-auth"]["environment"]
check("auth secrets come from files, never from plain variables",
      all(k in env for k in ("OIDC_CLIENT_SECRET_FILE", "RP_ENCRYPTION_KEY_HEX_FILE", "RP_DB_PASSWORD_FILE"))
      and not any(k in env for k in ("OIDC_CLIENT_SECRET", "RP_ENCRYPTION_KEY_HEX", "RP_DB_PASSWORD")))
check("auth redirect URI is the public origin + /auth/callback", env.get("OIDC_REDIRECT_URI") == "https://util.example.test/auth/callback" and env.get("RP_ORIGIN") == "https://util.example.test")
check("the issuer defaults to the main Virki", env.get("OIDC_ISSUER") == "https://portal.biel.dev.br")
raw = subprocess.run(["docker", "compose", "--profile", "auth", "-f", str(ROOT / "docker-compose.yml"), "config"], capture_output=True, text=True, cwd=ROOT,
                     env={**{k: v for k, v in os.environ.items() if not k.startswith("VIRKI_")}, **SECRETS}).stdout
check("auth-db network is declared internal", "auth-db:" in raw and "internal: true" in raw)
check("stats-db network is declared internal", "stats-db:" in raw and "internal: true" in raw)

prod_auth = prod_with_auth = compose("docker-compose.prod.yml", **{**digests, "VIRKI_AUTH_DIGEST": "sha256:" + "9" * 64, **SECRETS})
check("production stack has auth and database too", {"virki-auth", "virki-db"} <= set(prod_with_auth))
check("production auth image is pinned by digest and nothing is built", "@sha256:" in prod_with_auth["virki-auth"]["image"] and "build" not in prod_with_auth["virki-auth"])
check("production database has no published port and uses auth-db plus stats-db",
      not prod_with_auth["virki-db"].get("ports")
      and set(prod_with_auth["virki-db"].get("networks", {})) == {"auth-db", "stats-db"})
check("production stats API and database use the separate internal stats network",
      set(prod_with_auth["virki-api"].get("networks", {})) == {"default", "stats-db"}
      and set(prod_with_auth["virki-db"].get("networks", {})) == {"auth-db", "stats-db"}
      and any(secret.get("source") == "virki_stats_database_url" for secret in prod_with_auth["virki-api"].get("secrets", [])))
check("the portal CSP is told the issuer origin (dev and production)",
      auth["virki-os"]["environment"].get("OIDC_ISSUER_ORIGIN") == "https://portal.biel.dev.br"
      and prod_with_auth["virki-os"]["environment"].get("OIDC_ISSUER_ORIGIN") == "https://portal.biel.dev.br")
check("a custom issuer reaches the portal CSP setting",
      compose(profiles=["auth"], VIRKI_OIDC_ISSUER="https://portal.example.test", **SECRETS)["virki-os"]["environment"].get("OIDC_ISSUER_ORIGIN") == "https://portal.example.test")

if failures:
    print(f"{len(failures)} compose check(s) failed")
    sys.exit(1)
print("all compose checks passed")
