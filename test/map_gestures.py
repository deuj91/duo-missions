"""The map is free: two fingers turn and tilt it, the compass puts north back; during guidance a finger takes the
camera at once, « Recentrer » gives it back, and north is up again when guidance ends.
Run after `npm run build`:  python3 test/map_gestures.py"""
import asyncio, math, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
errors = []
def step(t): print("•", t)
LAT0, LNG0 = 35.170, 33.360
dLat = 1 / 111195; dLng = 1 / (111195 * math.cos(math.radians(LAT0)))
COORDS = [[LNG0 + i * 10 * dLng, LAT0] for i in range(61)]  # 600 m due east
ROUTE = {"mode": "driving", "distance": 600, "duration": 60, "coords": COORDS,
         "steps": [{"text": "Continue tout droit", "type": "depart", "modifier": "", "name": "", "at": COORDS[0], "distance": 600, "duration": 60},
                   {"text": "Tu es arrivé", "type": "arrive", "modifier": "", "name": "", "at": COORDS[-1], "distance": 0, "duration": 0}]}
CAM = "(() => { const m = document.querySelector('.mapview .map')._map, c = m.getCenter(); return { z: m.getZoom(), b: m.getBearing(), p: m.getPitch(), lat: c.lat, lng: c.lng, pad: m.getPadding().top }; })()"

async def main():
    port = 5198; URL = f"http://localhost:{port}"
    env = {**os.environ, "PORT": str(port), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
        except Exception: time.sleep(0.2)
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR",
                                       permissions=["geolocation"], geolocation={"latitude": LAT0, "longitude": LNG0})
            await mock_ofm(ctx)
            await ctx.route(re.compile(r"nominatim|commons\.wikimedia|overpass|open-meteo"), lambda r: r.fulfill(json={}))
            await ctx.route(re.compile(r"/api/route\?"), lambda r: r.fulfill(json=ROUTE))
            p = await ctx.new_page()
            p.on("pageerror", lambda e: errors.append(str(e)))
            await p.goto(f"{URL}/demo?key=k")
            await expect(p.locator(".mapview .map")).to_have_attribute("data-ready", "1", timeout=20000)
            await p.wait_for_timeout(2500)
            cdp = await ctx.new_cdp_session(p)
            async def touch(kind, pts): await cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(pts)]})
            async def gesture(path, n=16):
                await touch("touchStart", path(0))
                for i in range(1, n + 1):
                    await touch("touchMove", path(i / n)); await p.wait_for_timeout(25)
                await p.wait_for_timeout(120); await touch("touchEnd", []); await p.wait_for_timeout(700)
            CX, CY = 170, 420
            turn = lambda deg: (lambda k: [(CX + 70 * math.cos(math.radians(a + deg * k)), CY + 70 * math.sin(math.radians(a + deg * k))) for a in (0, 180)])
            tilt = lambda dy: (lambda k: [(CX - 50, CY + dy * k), (CX + 50, CY + dy * k)])
            north = p.get_by_test_id("map-north")

            step("Tourner avec deux doigts")
            a = await p.evaluate(CAM); assert abs(a["b"]) < 1, a
            await gesture(turn(80)); b = await p.evaluate(CAM)
            assert abs(b["b"]) > 35, b
            await expect(north).to_have_class(re.compile(r"\bon\b"))
            await p.screenshot(path=str(SHOTS / "map_turned.png"))
            step(f"cap {b['b']:.0f}°, boussole visible")
            step("Incliner avec deux doigts")
            await gesture(tilt(110)); c = await p.evaluate(CAM)
            assert abs(c["p"] - b["p"]) > 8, (b, c); step(f"inclinaison {b['p']:.0f}° → {c['p']:.0f}°")
            step("Boussole : le nord revient")
            await north.click(); await p.wait_for_timeout(900)
            d = await p.evaluate(CAM); assert abs(d["b"]) < 1, d
            await expect(north).not_to_have_class(re.compile(r"\bon\b"))

            step("Guidage : la carte suit")
            await p.evaluate(f"window.dispatchEvent(new CustomEvent('dm-navigate', {{ detail: {{ lat: {LAT0}, lng: {COORDS[-1][0]}, name: 'Chez Lyna' }} }}))")
            await expect(p.get_by_test_id("navi-turn")).to_be_visible(); await p.wait_for_timeout(2500)
            e = await p.evaluate(CAM); assert 75 < e["b"] % 360 < 105 and e["pad"] > 100, e
            await expect(north).not_to_have_class(re.compile(r'\bon\b'))
            rec = p.locator(".navi-recenter"); await expect(rec).to_have_count(0)
            step("Un simple toucher ne coupe pas le suivi")
            await touch("touchStart", [(60, 560)]); await p.wait_for_timeout(60); await touch("touchEnd", []); await p.wait_for_timeout(500)
            await expect(rec).to_have_count(0)
            for name, g in (("déplacer à un doigt", lambda k: [(CX + 20, CY - 40 + 170 * k)]), ("tourner à deux doigts", turn(80)), ("écarter les doigts", lambda k: [(CX - 30 - 90 * k, CY), (CX + 30 + 90 * k, CY)])):
                e = await p.evaluate(CAM)
                await gesture(g); f = await p.evaluate(CAM)
                moved = math.hypot((f["lat"] - e["lat"]) / dLat, (f["lng"] - e["lng"]) / dLng)
                turned = abs((f["b"] - e["b"] + 540) % 360 - 180)
                step(f"{name} : {moved:.0f} m, {turned:.0f}°, zoom {e['z']:.1f} → {f['z']:.1f}")
                assert (moved > 15 if "déplacer" in name else turned > 35 if "tourner" in name else abs(f["z"] - e["z"]) > .7), (name, e, f)
                await expect(rec).to_be_visible()
                # a new position comes in: the camera stays where I put it
                await ctx.set_geolocation({"latitude": LAT0, "longitude": LNG0 + (30 + len(name)) * dLng, "accuracy": 8}); await p.wait_for_timeout(1500)
                h = await p.evaluate(CAM)
                assert math.hypot((h["lat"] - f["lat"]) / dLat, (h["lng"] - f["lng"]) / dLng) < 1 and abs(h["b"] - f["b"]) < .5, (f, h)
                if "tourner" in name: await p.screenshot(path=str(SHOTS / "nav_free.png"))
                await rec.click(); await p.wait_for_timeout(1500)
                i = await p.evaluate(CAM); assert 75 < i["b"] % 360 < 105, i
                await expect(rec).to_have_count(0)
            step("Fin du guidage : nord en haut")
            await p.get_by_test_id("navi-stop").click(); await p.wait_for_timeout(1200)
            z = await p.evaluate(CAM); assert abs(z["b"]) < 1 and z["pad"] < 1, z
            await br.close()
    finally:
        srv.terminate()
    assert not errors, errors
    print("\nOK : carte libre, boussole, guidage que l'on peut déplacer puis recentrer.")

asyncio.run(main())
