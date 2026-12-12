#!/usr/bin/env python3
"""Import the seven owner-approved artworks into a clean checkout; no deploy."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import zipfile

ASSETS = {
    "assets/art/heroes/izzy-odin-desperto.webp": "983e29ab4c5937778ea80ccd3c9579706bbcbf35356909c206fce1698b92c12f",
    "assets/art/heroes/izzy-thor-ragnarok.webp": "c98259ecbe59be2fcea0ab29323543c5cc93436f8155856836df2582c735a3a6",
    "assets/art/heroes/izzy-freya-vanir.webp": "439aad4a5ed902b90577dd10113eb3075edb3fb8b7692c6c6a9c630ddfcd1d15",
    "assets/art/heroes/izzy-loki-caos.webp": "6045e837d81f4dfc6938ad3f95fcfa08b940d4f155a5574f21bd1c4bb61e727e",
    "assets/art/heroes/izzy-rei-valhalla.webp": "ebfcb795a58dff55b620e711fdd2ee40d09d4cac029b4c14fdcbfbe43a3ae57e",
    "assets/art/maps/izzy-mapa-mundial-oficial.webp": "1d046742896e6bc376073c886076c5bf69098e285da7cc16fe74ee96f550a653",
    "assets/art/castle/izzy-trono-imperial.webp": "fd4375a44941af3011039ac3df108364aafe90ff51a5ca4a7425d32375c8e2fd",
}
HEROES = dict(zip(("odin_awakened", "thor_ragnarok", "freya_vanir", "loki_chaos", "valhalla_king"), list(ASSETS)[:5]))

def once(s, old, new):
    if s.count(old) != 1:
        raise ValueError("Source changed; review manually: " + old[:100])
    return s.replace(old, new, 1)

def plan(root, archive):
    changes = {}
    with zipfile.ZipFile(archive) as z:
        if len(z.namelist()) != len(set(z.namelist())):
            raise ValueError("Duplicate ZIP paths")
        for path, digest in ASSETS.items():
            info = z.getinfo(path)
            if not 0 < info.file_size < 500000:
                raise ValueError("Unexpected size: " + path)
            data = z.read(info)
            if data[:4] != b"RIFF" or data[8:12] != b"WEBP" or hashlib.sha256(data).hexdigest() != digest:
                raise ValueError("Invalid approved asset: " + path)
            if (root / path).exists() and (root / path).read_bytes() != data:
                raise ValueError("Different existing artwork; review before replacing: " + path)
            changes[path] = data
    def read(path):
        return (root / path).read_text(encoding="utf-8")
    def put(path, data):
        changes[path] = data.encode("utf-8")
    p = "hero-catalog.js"
    s = read(p)
    mapping = json.dumps({k: "/" + v for k,v in HEROES.items()}, indent=2)
    anchor = "const SEASONAL_PORTRAITS = Object.freeze({"
    s = once(s, anchor, "const SEASONAL_PAINTED_PORTRAITS = Object.freeze(" + mapping + ");\n\n" + anchor)
    s = once(s, "  const resolvedPortrait = resolveHeroPortrait(template);",
             '  const resolvedPortrait = resolveHeroPortrait(template || (Object.hasOwn(SEASONAL_PAINTED_PORTRAITS, heroKey) ? {portrait_webp: SEASONAL_PAINTED_PORTRAITS[heroKey], portrait: SEASONAL_PORTRAITS[heroKey]} : undefined));')
    put(p, s)
    p = "assets/3d/manifest.json"
    s = read(p)
    m = json.loads(s)
    for key, path in HEROES.items():
        old = m["entityArt"]["heroes"][key]["canvas2d"]
        if not old.get("atlas") or not old.get("symbol") or old.get("src"):
            raise ValueError("Unexpected manifest entry: " + key)
        pattern = r'("' + re.escape(key) + r'"\s*:\s*\{\s*"canvas2d"\s*:\s*)\{[^{}]+\}'
        s, n = re.subn(pattern, lambda match: match[1] + '{\n     "src": "' + path.removeprefix("assets/") + '"\n    }', s)
        if n != 1:
            raise ValueError("Ambiguous manifest entry: " + key)
    validated = json.loads(s)
    for key, path in HEROES.items():
        if validated["entityArt"]["heroes"][key]["canvas2d"]["src"] != path.removeprefix("assets/"):
            raise ValueError("Manifest mismatch: " + key)
    put(p, s)
    p = "tests/kingdom-entity-art.test.js"
    s = once(read(p), 'import {HERO_TEMPLATES} from "../hero-catalog.js";',
             'import {HERO_TEMPLATES,heroView} from "../hero-catalog.js";')
    s = once(s, '       const hero=HERO_TEMPLATES[key];\n       assert.equal(asset.src,hero.portrait_webp||hero.art);',
             '       assert.equal(asset.src,heroView({hero_key:key}).portrait_webp,key);')
    s = once(s, 'keys.filter(key=>controller.getHeroPortrait(key).kind==="image").length,77',
             'keys.filter(key=>controller.getHeroPortrait(key).kind==="image").length,82')
    put(p, s)
    for p in ("sw.js", "tests/world-map-visual-quality.test.js", "tests/auditoria-falhas-idiotas.test.js"):
        put(p, once(read(p), "clash-of-izzy-shell-v197", "clash-of-izzy-shell-v198"))
    return changes

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--apply", action="store_true", help="write after every check passes; default is dry-run")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    if subprocess.check_output(["git","status","--porcelain"],cwd=root,text=True).strip():
        raise SystemExit("Checkout must be clean; put ZIP outside repository.")
    changes = plan(root, args.archive)
    for path, data in changes.items():
        print(hashlib.sha256(data).hexdigest(), len(data), path)
    if args.apply:
        for path, data in changes.items():
            dest = root / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
        print("Applied locally. Run CI and review diff. No commit, push, or deployment performed.")
    else:
        print("Dry-run passed; no changes written.")
    print("World map and Imperial Throne are staged reference candidates only. Validate canonical terrain, collision, coordinates and throne renderer before activating either.")

if __name__ == "__main__":
    main()
