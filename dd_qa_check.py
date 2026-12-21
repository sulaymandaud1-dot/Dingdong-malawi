#!/usr/bin/env python3
"""
DingDong Malawi — Automated Pre-Deploy QA & Functionality Check (dd_qa_check.py)
Run before EVERY GitHub push:
    python3 dd_qa_check.py

Checks:
1. JS syntax check via `node --check` on every inline <script> in index.html + sw.js
2. Local relative ./ asset existence check (images, manifest, icons, legal pages)
3. Dead/empty onClick handler detection
4. Silent empty catch {} block count
5. Duplicate HTML id="..." detection
6. Supabase table inventory & sw.js cache version check
"""
import os
import re
import sys
import subprocess
from collections import Counter

TARGET_DIR = os.path.dirname(os.path.abspath(__file__))
INDEX_PATH = os.path.join(TARGET_DIR, "index.html")
SW_PATH = os.path.join(TARGET_DIR, "sw.js")

PASS = True
def fail(msg):
    global PASS
    PASS = False
    print(f"  [FAIL] {msg}")

def warn(msg):
    print(f"  [WARN] {msg}")

def ok(msg):
    print(f"  [PASS] {msg}")

print("=" * 64)
print("  DingDong Malawi — Automated Pre-Deploy QA Audit")
print("=" * 64)

if not os.path.exists(INDEX_PATH):
    print(f"ERROR: index.html not found in {TARGET_DIR}")
    sys.exit(2)

with open(INDEX_PATH, "r", encoding="utf-8") as f:
    html = f.read()

print(f"\n1) JS Syntax Check (node --check)")
scripts = re.findall(r'<script(?:\s+[^>]*)?>(.*?)</script>', html, flags=re.S)
checked = 0
for i, s in enumerate(scripts):
    if len(s.strip()) > 20:
        tmp = f"/tmp/dd_qa_script_{i}.js"
        with open(tmp, "w", encoding="utf-8") as tf:
            tf.write(s)
        r = subprocess.run(["node", "--check", tmp], capture_output=True, text=True)
        os.remove(tmp)
        if r.returncode != 0:
            fail(f"index.html script #{i}: {r.stderr.strip()}")
        else:
            checked += 1
if checked:
    ok(f"All {checked} inline <script> blocks in index.html passed syntax check.")

if os.path.exists(SW_PATH):
    r = subprocess.run(["node", "--check", SW_PATH], capture_output=True, text=True)
    if r.returncode != 0:
        fail(f"sw.js syntax error: {r.stderr.strip()}")
    else:
        with open(SW_PATH, "r", encoding="utf-8") as sf:
            sw = sf.read()
        m = re.search(r"CACHE_NAME\s*=\s*'([^']+)'", sw)
        ok(f"sw.js passed syntax check (CACHE_NAME = {m.group(1) if m else 'unknown'}).")
else:
    warn("sw.js not found in target folder.")

print("\n2) Local Relative Asset Links (./*)")
refs = sorted(set(re.findall(r'["\']\./([A-Za-z0-9._-]+)["\']', html)))
missing = [r for r in refs if not os.path.exists(os.path.join(TARGET_DIR, r))]
if missing:
    for m in missing:
        fail(f"Missing local asset: ./{m}")
else:
    ok(f"All {len(refs)} local ./ asset references exist on disk.")

print("\n3) Dead / Empty Click Handlers")
dead_clicks = re.findall(
    r'onClick:\s*\(\)\s*=>\s*\{\s*\}|onClick:\s*null|onClick:\s*undefined|onClick:\s*\(\)\s*=>\s*void 0',
    html
)
if dead_clicks:
    warn(f"Found {len(dead_clicks)} empty/no-op onClick handler(s).")
else:
    ok("Zero empty/no-op onClick handlers found.")

print("\n4) Silent Empty catch {} Blocks")
silent = len(re.findall(r'catch\s*\([^)]*\)\s*\{\s*\}', html))
if silent > 0:
    warn(f"{silent} empty catch {{}} block(s) still present (non-blocking, recommended to reduce over time).")
else:
    ok("Zero silent empty catch {} blocks.")

print("\n5) Duplicate Static HTML id=\"...\" Attributes")
ids = re.findall(r'\bid="([^"]+)"', html)
dups = {k: v for k, v in Counter(ids).items() if v > 1}
if dups:
    for k, v in list(dups.items())[:10]:
        warn(f"Duplicate id=\"{k}\" appears {v} times.")
else:
    ok(f"Zero duplicate static HTML IDs ({len(ids)} checked).")

print("\n6) Supabase Tables & LocalStorage Inventory")
tables = sorted(set(re.findall(r'sb\.from\(["\']([^"\']+)["\']', html)))
ls_keys = sorted(set(re.findall(r'localStorage\.(?:getItem|setItem|removeItem)\(["\']([^"\']+)["\']', html)))
ok(f"Supabase tables referenced ({len(tables)}): {', '.join(tables)}")
ok(f"localStorage keys referenced ({len(ls_keys)})")

print("\n7) Key Legal & Brand Checks")
for fn in ["terms.html", "privacy.html", "manifest.json"]:
    p = os.path.join(TARGET_DIR, fn)
    if os.path.exists(p):
        ok(f"{fn} present ({os.path.getsize(p):,} bytes).")
    else:
        fail(f"{fn} missing!")

print("\n" + "=" * 64)
if PASS:
    print("  RESULT: ALL CRITICAL CHECKS PASSED — SAFE TO DEPLOY")
    sys.exit(0)
else:
    print("  RESULT: CRITICAL FAILURE(S) DETECTED — FIX BEFORE DEPLOY")
    sys.exit(1)
