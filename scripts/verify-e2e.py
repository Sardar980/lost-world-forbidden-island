#!/usr/bin/env python3
"""
Live Headless Chromium WebGL E2E Verification & Screenshot Suite (v2.0)
Tests realistic seated boat rowing, left/right oars, turning/braking/exiting,
all 30 missions, 19 wildlife species, graphics upgrades, saves, and mobile touch UI.
"""
import os
import json
import time
import base64
import threading
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
SHOTS = os.path.join(ROOT, "docs", "screenshots")
os.makedirs(SHOTS, exist_ok=True)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_server(directory):
    handler = functools.partial(QuietHandler, directory=directory)
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    return server, port


def snap(page, filename, selector="#game-canvas"):
    b64 = page.evaluate("""(sel) => {
        const g = window.__LOST_WORLD__;
        if (g) {
            g['isRunning'] = false;
            g.renderer.render(g.scene, g.camera);
        }
        const c = document.querySelector(sel);
        if (!c) return null;
        return c.toDataURL('image/png').split(',')[1];
    }""", selector)
    if b64:
        with open(os.path.join(SHOTS, filename), "wb") as f:
            f.write(base64.b64decode(b64))
        print(f"[E2E] Captured live frame: docs/screenshots/{filename}")


def main():
    server, port = start_server(DIST)
    url = f"http://127.0.0.1:{port}/"
    report = {"tests": {}, "consoleErrors": [], "pageErrors": [], "stats": {}}

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=swiftshader",
                    "--enable-webgl",
                    "--ignore-gpu-blocklist",
                    "--no-sandbox",
                ],
            )
            page = browser.new_page(viewport={"width": 1280, "height": 720})
            page.on("console", lambda msg: report["consoleErrors"].append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda err: report["pageErrors"].append(str(err)))

            print(f"[E2E] Loading production v2.0 build at {url}")
            page.goto(url, wait_until="domcontentloaded", timeout=60000)

            page.wait_for_function(
                "() => window.__LOST_WORLD__ && document.querySelector('#lw-loading')?.classList.contains('hidden')",
                timeout=90000,
            )

            summary = page.evaluate("""() => {
                const g = window.__LOST_WORLD__;
                return {
                    assets: g.assets.getLoadedSummary(),
                    chunks: g.terrain.getActiveChunkCount(),
                    wildlifeTotal: g.wildlife.agents.length,
                    wildlifeSpeciesCount: Object.keys(g.wildlife.getSpeciesCensus()).length,
                    colliders: g.worldProps.colliders.length,
                    boats: g.boatSystem.boats.length,
                    ladders: g.worldProps.ladders.length,
                    ziplines: g.worldProps.ziplines.length,
                    missions: g.missions.missions.length
                };
            }""")
            report["stats"] = summary
            report["tests"]["asset_loading"] = "PASS" if summary["assets"]["models"] >= 30 and summary["assets"]["textureSets"] >= 9 else "FAIL"
            report["tests"]["wildlife_ecosystem_spawn"] = "PASS" if summary["wildlifeSpeciesCount"] == 19 and summary["wildlifeTotal"] >= 50 else "FAIL"
            report["tests"]["expanded_30_missions"] = "PASS" if summary["missions"] == 30 else "FAIL"
            print("[E2E] Engine summary:", json.dumps(summary))

            # Skip intro -> Main Menu
            if page.is_visible("#lw-intro"):
                page.evaluate("() => document.querySelector('#btn-skip-intro')?.click()")
                time.sleep(0.4)
            page.wait_for_selector("#lw-main-menu:not(.hidden)", timeout=20000)
            snap(page, "main-menu.png")
            report["tests"]["main_menu_render"] = "PASS" if page.is_visible("#lw-main-menu") else "FAIL"

            # Start New Expedition
            page.evaluate("() => document.querySelector('#mm-new')?.click()")
            time.sleep(0.5)
            snap(page, "coastal-beach.png")

            # === PRIORITY #1 TEST: REALISTIC SEATED BOAT BOARDING, ROWING, OARS, TURNING, BRAKING & EXITING ===
            boat_test = page.evaluate("""() => {
                const g = window.__LOST_WORLD__;
                const boat = g.boatSystem.boats.find(b => b.id === 'boat_coastal');
                // Place boat cleanly in open coastal water & board it
                boat.position.set(22, 0.08, 385);
                boat.yaw = 0.25;
                g.player.teleport(19, 383, 0);
                g.interactions.update(0.016, g.player.position);
                g.boatSystem.beginBoarding(boat, g.player.position);
                g.player.setActiveBoat(boat);

                // Complete entering transition
                let pose = null;
                for (let i = 0; i < 20; i++) {
                    pose = g.boatSystem.update(0.04, { throttle: 0, steer: 0, powerStroke: false, brake: false }, 0.35, g.worldProps.colliders);
                    if (pose) g.player.applyBoatSeatedPose(pose, 0.04);
                }
                const seatedState = boat.state;
                const seatedDistToBench = g.player.position.distanceTo(pose.seatWorldPos);

                // Row forward with power stroke -> verify oar immersion, displacement, and hull surge
                const startX = boat.position.x, startZ = boat.position.z;
                let leftDipped = false, rightDipped = false;
                for (let i = 0; i < 36; i++) {
                    pose = g.boatSystem.update(0.04, { throttle: 1, steer: 0, powerStroke: true, brake: false }, 0.35, g.worldProps.colliders);
                    if (pose) g.player.applyBoatSeatedPose(pose, 0.04);
                    if (boat.leftInWater) leftDipped = true;
                    if (boat.rightInWater) rightDipped = true;
                }
                const rowDist = Math.hypot(boat.position.x - startX, boat.position.z - startZ);
                const rowSpeed = boat.velocity.length();

                // Frame camera close to showcase player seated inside hull with oars actively mid-stroke!
                g.camCtrl.yaw = boat.yaw + Math.PI * 0.72;
                g.camCtrl.pitch = 0.30;
                g.camCtrl.distance = 5.0;
                g.camCtrl.snapToTarget(g.player.position);
                g.terrain.update(boat.position.x, boat.position.z);

                return { seatedState, seatedDistToBench, leftDipped, rightDipped, rowDist, rowSpeed, boatState: boat.state };
            }""")
            print("[E2E] Boat rowing test:", boat_test)
            snap(page, "boat-rowing.png")

            boat_turn_brake_exit = page.evaluate("""() => {
                const g = window.__LOST_WORLD__;
                const boat = g.boatSystem.activeBoat;
                const yaw0 = boat.yaw;
                for (let i = 0; i < 24; i++) {
                    const pose = g.boatSystem.update(0.04, { throttle: 0.3, steer: 1, powerStroke: false, brake: false }, 0.35, g.worldProps.colliders);
                    if (pose) g.player.applyBoatSeatedPose(pose, 0.04);
                }
                const turnDelta = Math.abs(boat.yaw - yaw0);
                const speedBeforeBrake = boat.velocity.length();
                for (let i = 0; i < 30; i++) {
                    const pose = g.boatSystem.update(0.04, { throttle: 0, steer: 0, powerStroke: false, brake: true }, 0.35, g.worldProps.colliders);
                    if (pose) g.player.applyBoatSeatedPose(pose, 0.04);
                }
                const speedAfterBrake = boat.velocity.length();

                // Smooth exit back onto shore/water
                g.boatSystem.beginExiting((p, y) => g.player.finishBoatExit(p, y));
                for (let i = 0; i < 18; i++) {
                    const pose = g.boatSystem.update(0.04, { throttle: 0, steer: 0, powerStroke: false, brake: false }, 0.35, g.worldProps.colliders);
                    if (pose) g.player.applyBoatSeatedPose(pose, 0.04);
                }
                return { turnDelta, speedBeforeBrake, speedAfterBrake, exitedCleanly: g.boatSystem.activeBoat === null && g.player.activeBoat === null };
            }""")
            print("[E2E] Boat turn/brake/exit:", boat_turn_brake_exit)

            report["tests"]["boat_seated_rowing"] = "PASS" if (
                boat_test["seatedState"] == "seated"
                and boat_test["seatedDistToBench"] < 0.05
                and boat_test["leftDipped"]
                and boat_test["rightDipped"]
                and boat_test["rowDist"] > 4.0
            ) else "FAIL"
            report["tests"]["boat_turn_brake_exit"] = "PASS" if (
                boat_turn_brake_exit["turnDelta"] > 0.15
                and boat_turn_brake_exit["speedAfterBrake"] < boat_turn_brake_exit["speedBeforeBrake"] * 0.55
                and boat_turn_brake_exit["exitedCleanly"]
            ) else "FAIL"

            # Verify Character On-Foot Movement + Sprint + Stamina
            move_res = page.evaluate("""() => {
                const g = window.__LOST_WORLD__;
                g.player.teleport(0, 336, Math.PI);
                const x0 = g.player.position.x, z0 = g.player.position.z;
                for (let i = 0; i < 40; i++) {
                    g.player.update(0.033, { moveX: 0, moveY: 1, sprint: true, crouch: false, jump: false }, g.camCtrl.yaw, g.worldProps.colliders);
                }
                const dist = Math.hypot(g.player.position.x - x0, g.player.position.z - z0);
                return { dist, stamina: g.survival.stats.stamina, action: g.player.actionState };
            }""")
            report["tests"]["character_movement"] = "PASS" if move_res["dist"] > 5.0 else "FAIL"

            # Verify Mission 1 + New Act III Mission 21/28 progression
            m_res = page.evaluate("""() => {
                const g = window.__LOST_WORLD__;
                g.player.teleport(16, 332, 0);
                g.interactions.update(0.016, g.player.position);
                g.ui['bridge'].triggerInteract();
                g.player.teleport(8, 348, 0);
                g.interactions.update(0.016, g.player.position);
                g.ui['bridge'].triggerInteract();

                // Test Act III Astrolabe Puzzle (Mission 28)
                g.missions.selectMission(28);
                g.missions.onPuzzleStep('celestial_astrolabe', 'puzzle_astrolabe_1');
                g.missions.onPuzzleStep('celestial_astrolabe', 'puzzle_astrolabe_2');
                const p3 = g.missions.onPuzzleStep('celestial_astrolabe', 'puzzle_astrolabe_3');
                g.missions.onItemCollected('artefact_astrolabe_chart');
                return { m1Done: g.missions.completedMissionIds.has(1), m28Done: g.missions.completedMissionIds.has(28), astroSolved: p3.solved };
            }""")
            report["tests"]["mission_progression_v2"] = "PASS" if m_res["m1Done"] and m_res["m28Done"] and m_res["astroSolved"] else "FAIL"
            page.evaluate("() => window.__LOST_WORLD__.ui.closeModal()")

            # Capture Upgraded Interactive World Map (with Atoll Lighthouse, Smuggler Cove, Observatory!)
            page.evaluate("() => window.__LOST_WORLD__.ui.openModal('map')")
            time.sleep(0.4)
            report["tests"]["world_map_ui"] = "PASS" if page.is_visible("#world-map-canvas") else "FAIL"
            snap(page, "world-map.png", "#world-map-canvas")
            page.evaluate("() => window.__LOST_WORLD__.ui.closeModal()")

            # Capture Emerald Atoll Lighthouse (New v2.0 Offshore Area!)
            page.evaluate("""() => {
                const g = window.__LOST_WORLD__;
                g.player.teleport(145, 428, 0.8);
                g.camCtrl.yaw = -2.35;
                g.camCtrl.pitch = 0.14;
                g.camCtrl.distance = 6.0;
                g.camCtrl.snapToTarget(g.player.position);
                g.terrain.update(150, 435);
                g.worldProps.update(0.016, 1.0, 0.3, g.player.position);
            }""")
            snap(page, "emerald-atoll.png")

            # Capture Ancient Temple Ruins
            page.evaluate("""() => {
                const g = window.__LOST_WORLD__;
                g.fastTravel('ancient_temple_ruins');
                g.player.teleport(185, -75, Math.PI);
                g.camCtrl.yaw = 0;
                g.camCtrl.pitch = 0.22;
                g.camCtrl.snapToTarget(g.player.position);
                g.terrain.update(185, -75);
                g.worldProps.update(0.016, 1.0, 0.3, g.player.position);
            }""")
            snap(page, "temple-ruins.png")

            # Capture Waterfall Territory
            page.evaluate("""() => {
                const g = window.__LOST_WORLD__;
                g.fastTravel('waterfall_territory');
                g.player.teleport(-30, -112, Math.PI);
                g.camCtrl.yaw = 0;
                g.camCtrl.pitch = 0.16;
                g.camCtrl.snapToTarget(g.player.position);
                g.terrain.update(-30, -112);
                g.worldProps.update(0.016, 1.0, 0.3, g.player.position);
            }""")
            snap(page, "waterfall-territory.png")

            # Verify Save & Load Persistence
            save_ok = page.evaluate("""() => {
                const g = window.__LOST_WORLD__;
                g.saveGame('slot_1', false);
                const loaded = g.saves.loadSlot('slot_1');
                return !!(loaded && loaded.completedMissionIds.includes(28) && loaded.discoveredBiomes.length >= 2);
            }""")
            report["tests"]["save_load_persistence"] = "PASS" if save_ok else "FAIL"

            # Verify Mobile Landscape Touch Controls
            page.set_viewport_size({"width": 844, "height": 390})
            page.evaluate("""() => {
                const g = window.__LOST_WORLD__;
                g.settings.controls.showTouchControls = 'always';
                g.applySettings(g.settings);
            }""")
            time.sleep(0.3)
            report["tests"]["mobile_touch_controls"] = "PASS" if page.is_visible("#touch-joy") and page.is_visible("#tbtn-jump") else "FAIL"
            snap(page, "mobile-landscape.png")

            report["tests"]["zero_page_errors"] = "PASS" if len(report["pageErrors"]) == 0 else "FAIL"
            browser.close()
    finally:
        server.shutdown()

    with open(os.path.join(ROOT, "docs", "e2e-report.json"), "w") as f:
        json.dump(report, f, indent=2)

    print("\n=== LIVE E2E VERIFICATION RESULTS (v2.0) ===")
    for k, v in report["tests"].items():
        print(f"  {k}: {v}")
    print(f"  Console errors: {len(report['consoleErrors'])}, Page errors: {len(report['pageErrors'])}")
    if report["pageErrors"]:
        print("  Page errors:", report["pageErrors"])


if __name__ == "__main__":
    main()
