#!/usr/bin/env python3
"""
Asset Downloader & Inventory Generator for LOST WORLD: THE FORBIDDEN ISLAND
Downloads genuine CC0 / MIT / CC-BY licensed PBR textures, HDRIs, 3D GLB/GLTF models,
and real-world recorded OGG/WAV/MP3 audio files.
"""
import os
import json
import urllib.request
import urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC_ASSETS = os.path.join(BASE_DIR, "public", "assets")
UA = "LostWorldForbiddenIslandDev/1.0 (https://github.com/Sardar980/lost-world-forbidden-island)"

inventory = []

def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))

def download_file(url, dest_path, meta):
    os.makedirs(os.path.dirname(dest_path), exist_ok=True)
    if os.path.exists(dest_path) and os.path.getsize(dest_path) > 256:
        size = os.path.getsize(dest_path)
        return {**meta, "path": os.path.relpath(dest_path, BASE_DIR), "bytes": size, "status": "cached"}
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    if len(data) < 256:
        raise ValueError(f"File too small ({len(data)} bytes): {url}")
    with open(dest_path, "wb") as f:
        f.write(data)
    return {**meta, "path": os.path.relpath(dest_path, BASE_DIR), "bytes": len(data), "status": "downloaded"}

def gather_tasks():
    tasks = []

    # 1. Poly Haven CC0 PBR Textures (1K Diffuse, Normal GL, Roughness)
    textures = [
        "aerial_grass_rock",
        "brown_mud_leaves_01",
        "aerial_beach_01",
        "aerial_rocks_02",
        "brick_moss_001",
        "byzantine_stone_wall",
        "bark_brown_01",
        "brown_planks_09",
        "box_profile_metal_sheet",
    ]
    for tid in textures:
        try:
            finfo = fetch_json(f"https://api.polyhaven.com/files/{tid}")
            for map_key, suffix in [("Diffuse", "diff"), ("nor_gl", "nor_gl"), ("Rough", "rough")]:
                entry = finfo.get(map_key, {}).get("1k", {}).get("jpg")
                if entry and entry.get("url"):
                    dest = os.path.join(PUBLIC_ASSETS, "textures", tid, f"{tid}_{suffix}_1k.jpg")
                    tasks.append((entry["url"], dest, {
                        "category": "PBR Texture",
                        "name": f"{tid} ({suffix} 1K)",
                        "source": f"Poly Haven (https://polyhaven.com/a/{tid})",
                        "license": "CC0 1.0 Public Domain",
                    }))
        except Exception as e:
            print(f"[WARN] Poly Haven texture {tid}: {e}")

    # 2. Poly Haven CC0 HDRI (1K)
    for hid in ["syferfontein_1d_clear_puresky", "kiara_1_dawn"]:
        try:
            finfo = fetch_json(f"https://api.polyhaven.com/files/{hid}")
            entry = finfo.get("hdri", {}).get("1k", {}).get("hdr")
            if entry and entry.get("url"):
                dest = os.path.join(PUBLIC_ASSETS, "hdri", f"{hid}_1k.hdr")
                tasks.append((entry["url"], dest, {
                    "category": "HDRI Environment",
                    "name": f"{hid} (1K HDR)",
                    "source": f"Poly Haven (https://polyhaven.com/a/{hid})",
                    "license": "CC0 1.0 Public Domain",
                }))
        except Exception as e:
            print(f"[WARN] Poly Haven HDRI {hid}: {e}")

    # 3. Poly Haven CC0 Photogrammetry 3D Models (1K GLTF + bin + referenced textures)
    ph_models = [
        "island_tree_01",
        "pine_tree_01",
        "jacaranda_tree",
        "fern_02",
        "shrub_01",
        "boulder_01",
        "rock_moss_set_01",
        "wooden_crate_01",
        "wooden_barrels_01",
        "wooden_ladder",
        "antique_ceramic_vase_01",
    ]
    for mid in ph_models:
        try:
            finfo = fetch_json(f"https://api.polyhaven.com/files/{mid}")
            g = finfo.get("gltf", {}).get("1k", {}).get("gltf")
            if g and g.get("url"):
                model_dir = os.path.join(PUBLIC_ASSETS, "models", "polyhaven", mid)
                main_name = os.path.basename(urllib.parse.urlparse(g["url"]).path)
                tasks.append((g["url"], os.path.join(model_dir, main_name), {
                    "category": "3D Model (Photogrammetry GLTF)",
                    "name": mid,
                    "source": f"Poly Haven (https://polyhaven.com/a/{mid})",
                    "license": "CC0 1.0 Public Domain",
                }))
                for rel_path, inc in (g.get("include") or {}).items():
                    if inc.get("url"):
                        tasks.append((inc["url"], os.path.join(model_dir, rel_path), {
                            "category": "3D Model Resource",
                            "name": f"{mid}/{rel_path}",
                            "source": f"Poly Haven (https://polyhaven.com/a/{mid})",
                            "license": "CC0 1.0 Public Domain",
                        }))
        except Exception as e:
            print(f"[WARN] Poly Haven model {mid}: {e}")

    # 4. Three.js Official & Khronos Rigged Animated GLB Models
    direct_glbs = [
        ("characters/Soldier.glb", "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Soldier.glb", "Three.js Official Examples (Mixamo Soldier)", "MIT / Mixamo"),
        ("wildlife/Fox.glb", "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Fox/glTF-Binary/Fox.glb", "Khronos glTF-Sample-Assets (Fox)", "CC-BY 4.0 (PixelMannen / Tom Mignone)"),
        ("wildlife/Parrot.glb", "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Parrot.glb", "Three.js Official Examples (Parrot)", "MIT / Mirada"),
        ("wildlife/Flamingo.glb", "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Flamingo.glb", "Three.js Official Examples (Flamingo)", "MIT / Mirada"),
        ("wildlife/Stork.glb", "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Stork.glb", "Three.js Official Examples (Stork)", "MIT / Mirada"),
        ("wildlife/Horse.glb", "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Horse.glb", "Three.js Official Examples (Horse)", "MIT / Mirada"),
    ]
    for rel, url, src, lic in direct_glbs:
        tasks.append((url, os.path.join(PUBLIC_ASSETS, "models", rel), {
            "category": "3D Animated Character/Wildlife GLB",
            "name": os.path.basename(rel),
            "source": src,
            "license": lic,
        }))

    # 5. Curated Non-Blocky CC0-1.0 GLB Models from mintdotgg/free-low-poly-models
    mint_base = "https://raw.githubusercontent.com/mintdotgg/free-low-poly-models/main/glb/"
    mint_models = [
        ("props/backpack.glb", "survival-hiking-backpack.glb"),
        ("props/rowboat.glb", "pirate-rowboat.glb"),
        ("props/canoe.glb", "canoe.glb"),
        ("props/tent.glb", "canvas-tent.glb"),
        ("props/campfire.glb", "campfire-in-a-stone-ring.glb"),
        ("props/stone_statue.glb", "stone-head-statue.glb"),
        ("props/wooden_bridge.glb", "small-wooden-bridge.glb"),
        ("props/palm_tree.glb", "curved-palm-tree.glb"),
        ("props/torch.glb", "survival-flaming-torch.glb"),
        ("props/treasure_chest.glb", "closed-treasure-chest.glb"),
        ("props/lantern.glb", "glass-lantern.glb"),
        ("wildlife/deer.glb", "reindeer.glb"),
        ("wildlife/wolf.glb", "wolf.glb"),
        ("wildlife/eagle.glb", "eagle.glb"),
    ]
    for rel, fname in mint_models:
        tasks.append((mint_base + fname, os.path.join(PUBLIC_ASSETS, "models", rel), {
            "category": "3D Model (GLB)",
            "name": fname,
            "source": f"mintdotgg/free-low-poly-models ({fname})",
            "license": "CC0 1.0 Public Domain",
        }))

    # 6. Genuine Real-World Recorded Audio (Wikimedia Commons CC-BY / CC-BY-SA / CC0)
    wiki_titles = [
        ("rain_steady.ogg", "File:Sound of rain.ogg"),
        ("rain_storm.ogg", "File:Rain and thunder (1).ogg"),
        ("thunder.ogg", "File:Booming Thunder 2023-10-09 2-07-34 am.ogg"),
        ("waterfall_birds.wav", "File:Waterfall and birds sounds.wav"),
        ("ocean_waves.wav", "File:Sea waves.wav"),
        ("rainforest_bird1.ogg", "File:Singing-in-the-Rain-Forest-How-a-Tropical-Bird-Song-Transfers-Information-pone.0001580.s002.ogg"),
        ("rainforest_bird2.ogg", "File:Singing-in-the-Rain-Forest-How-a-Tropical-Bird-Song-Transfers-Information-pone.0001580.s004.ogg"),
        ("owl_hoot.wav", "File:Maghreb owl hooting.wav"),
        ("parrot_call.ogg", "File:Australian Ringneck Parrot.ogg"),
        ("monkey_call.ogg", "File:Campbell's-Monkeys-Use-Affixation-to-Alter-Call-Meaning-pone.0007808.s005.ogg"),
        ("elephant_call.ogg", "File:Elephant voice - trumpeting.ogg"),
        ("music_exploration.mp3", "File:Epic Drone Shots 001 by Sascha Ende.mp3"),
        ("music_danger.mp3", "File:Cj Aist - Epic battle.mp3"),
    ]
    titles_str = "|".join(t for _, t in wiki_titles)
    title_to_local = {t: local for local, t in wiki_titles}
    api_url = (
        "https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo"
        "&iiprop=url|size|mime|extmetadata&format=json&titles="
        + urllib.parse.quote(titles_str)
    )
    try:
        res = fetch_json(api_url)
        norm = {n["to"]: n["from"] for n in res.get("query", {}).get("normalized", [])}
        for page in res.get("query", {}).get("pages", {}).values():
            title = page.get("title", "")
            orig_title = norm.get(title, title)
            local = title_to_local.get(orig_title) or title_to_local.get(title)
            ii = (page.get("imageinfo") or [{}])[0]
            url = ii.get("url")
            if local and url:
                meta = ii.get("extmetadata", {})
                lic = meta.get("LicenseShortName", {}).get("value", "CC-BY / Wikimedia Commons")
                author = meta.get("Artist", {}).get("value", "Wikimedia Commons contributor")
                # strip html from author
                import re
                author_clean = re.sub(r"<[^>]+>", "", author).strip()[:80]
                tasks.append((url, os.path.join(PUBLIC_ASSETS, "audio", local), {
                    "category": "Audio Recording",
                    "name": local,
                    "source": f"Wikimedia Commons: {title} ({author_clean})",
                    "license": lic,
                }))
            else:
                print(f"[WARN] Wikimedia audio missing URL for {title}")
    except Exception as e:
        print(f"[WARN] Wikimedia batch fetch error: {e}")

    return tasks

def main():
    print("Gathering licensed asset tasks...")
    tasks = gather_tasks()
    print(f"Downloading {len(tasks)} verified asset files...")
    results = []
    errors = []
    with ThreadPoolExecutor(max_workers=8) as ex:
        fut_map = {ex.submit(download_file, url, dest, meta): (url, dest, meta) for url, dest, meta in tasks}
        for fut in as_completed(fut_map):
            url, dest, meta = fut_map[fut]
            try:
                res = fut.result()
                results.append(res)
            except Exception as e:
                errors.append((meta["name"], url, str(e)))
                print(f"  [FAIL] {meta['name']}: {e}")

    results.sort(key=lambda x: (x["category"], x["path"]))
    total_bytes = sum(r["bytes"] for r in results)
    print(f"\nDONE! {len(results)} files succeeded ({total_bytes / (1024*1024):.2f} MB), {len(errors)} errors.")

    # Write JSON manifest for runtime / docs
    manifest_path = os.path.join(BASE_DIR, "public", "assets", "manifest.json")
    with open(manifest_path, "w") as f:
        json.dump({
            "totalFiles": len(results),
            "totalBytes": total_bytes,
            "totalMB": round(total_bytes / (1024*1024), 2),
            "assets": results,
        }, f, indent=2)

    # Write ASSET_INVENTORY.md
    inv_path = os.path.join(BASE_DIR, "ASSET_INVENTORY.md")
    with open(inv_path, "w") as f:
        f.write("# Asset Inventory & Licensing — LOST WORLD: THE FORBIDDEN ISLAND\n\n")
        f.write("CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS\n\n")
        f.write(f"**Total Verified Assets:** {len(results)} files  \n")
        f.write(f"**Total Asset Size:** {total_bytes / (1024*1024):.2f} MB ({total_bytes:,} bytes)\n\n")
        f.write("| Category | Asset | Local Path | Size | Source | License |\n")
        f.write("|---|---|---|---:|---|---|\n")
        for r in results:
            kb = r["bytes"] / 1024
            size_str = f"{kb/1024:.2f} MB" if kb >= 1024 else f"{kb:.1f} KB"
            f.write(f"| {r['category']} | {r['name']} | `{r['path']}` | {size_str} | {r['source']} | {r['license']} |\n")
        if errors:
            f.write("\n## Failed Downloads\n")
            for n, u, err in errors:
                f.write(f"- {n}: {err}\n")

if __name__ == "__main__":
    main()
