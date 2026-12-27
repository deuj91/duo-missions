"""Guidance camera: once a route is launched, the map closes in on me, turns with the road, and I glide
smoothly between GPS fixes; a vehicle can stand for me instead of my photo.
Run after `npm run build`:  python3 test/nav_follow.py"""
import asyncio, math, os, re, subprocess, tempfile, time, urllib.request, json
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
errors = []
def step(t): print("•", t)

# an L-shaped route: 300 m north, then 300 m east
LAT0, LNG0 = 35.170, 33.360
dLat = 1 / 111195; dLng = 1 / (111195 * math.cos(math.radians(LAT0)))
COORDS = [[LNG0, LAT0 + i * 10 * dLat] for i in range(31)] + [[LNG0 + i * 10 * dLng, LAT0 + 300 * dLat] for i in range(1, 31)]
ROUTE = {"mode": "driving", "distance": 600, "duration": 60, "coords": COORDS,
         "steps": [{"text": "Continue tout droit", "type": "depart", "modifier": "", "name": "", "at": COORDS[0], "distance": 300, "duration": 30},
                   {"text": "Tourne à droite", "type": "turn", "modifier": "right", "name": "", "at": COORDS[30], "distance": 300, "duration": 30},
                   {"text": "Tu es arrivé", "type": "arrive", "modifier": "", "name": "", "at": COORDS[-1], "distance": 0, "duration": 0}]}
def at(s):  # point s metres along the route
    if s <= 300: return LAT0 + s * dLat, LNG0
    return LAT0 + 300 * dLat, LNG0 + (s - 300) * dLng

async def main():
    port = 5197; URL = f"http://localhost:{port}"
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
            m = p.locator(".mapview .map")
            await expect(m).to_have_attribute("data-ready", "1", timeout=20000)
            # a handle on the map, for checking the camera
            await p.wait_for_function("!!document.querySelector('.mapview .map')")
            step("Lancer un itinéraire")
            tgt = at(600)
            await p.evaluate(f"window.dispatchEvent(new CustomEvent('dm-navigate', {{ detail: {{ lat: {tgt[0]}, lng: {tgt[1]}, name: 'Chez Lyna' }} }}))")
            await expect(p.get_by_test_id("navi")).to_be_visible()
            go = p.get_by_role("button", name=re.compile("Démarrer|Lancer|C'est parti", re.I))
            if await go.count(): await go.first.click()
            await p.wait_for_timeout(1500)
            cam = "(() => { const m = document.querySelector('.mapview .map')._map; return m ? { z: m.getZoom(), b: m.getBearing(), c: m.getCenter() } : null; })()"
            c0 = await p.evaluate(cam)
            assert c0, "carte introuvable (document.querySelector('.mapview .map')._map)"
            step(f"Départ : zoom {c0['z']:.1f}, cap {c0['b']:.0f}°")
            assert c0["z"] > 17.6, c0
            assert abs(((c0["b"] + 540) % 360) - 180) < 15, c0  # facing north, the way of the road

            step("Rouler 15 m/s, une position GPS par seconde, et mesurer la fluidité image par image")
            await p.evaluate("""() => { window.__trace = []; const m = document.querySelector('.mapview .map')._map;
              const f = () => { const c = m.getCenter(); window.__trace.push([performance.now(), c.lng, c.lat, m.getBearing()]); if (window.__trace.length < 4000) requestAnimationFrame(f); }; requestAnimationFrame(f); }""")
            s = 0
            for i in range(40):
                s = min(600, s + 15)
                la, ln = at(s)
                await ctx.set_geolocation({"latitude": la, "longitude": ln, "accuracy": 8})
                await p.wait_for_timeout(1000)
                if i == 12:
                    await p.screenshot(path=str(SHOTS / "nav_follow_road.png"))
                if s >= 450: break
            tr = await p.evaluate("window.__trace")
            # per-frame steps in metres: smooth means no frame jumps far more than its neighbours
            stepsm = []
            for a, b in zip(tr, tr[1:]):
                dx = (b[1] - a[1]) / dLng; dy = (b[2] - a[2]) / dLat
                stepsm.append(math.hypot(dx, dy))
            moving = [d for d in stepsm[60:] if d > 0.01]
            big = max(stepsm[60:])
            mean = sum(moving) / max(1, len(moving))
            step(f"{len(tr)} images, pas moyen {mean:.2f} m, plus grand pas {big:.2f} m")
            assert len(moving) > len(stepsm[60:]) * 0.6, "la carte s'arrête entre deux positions"
            assert big < 6 * mean + 0.5, "saut visible entre deux images"
            end = await p.evaluate(cam)
            step(f"Après le virage : cap {end['b']:.0f}°, zoom {end['z']:.1f}")
            assert 60 < (end["b"] % 360) < 120, end  # turned with the road: now facing east

            step("Choisir une voiture à la place de ma photo")
            await p.get_by_test_id("navi-me").click()
            await expect(p.get_by_test_id("navi-icons")).to_be_visible()
            await p.get_by_test_id("navi-icon-car").click()
            await expect(p.locator(".me-veh svg")).to_be_visible()
            assert await p.evaluate("localStorage.getItem('dm_nav_icon')") == "car"
            await p.wait_for_timeout(800)
            await p.screenshot(path=str(SHOTS / "nav_follow_car.png"))
            for k in ["scooter", "moto", "bike", "walk", "arrow"]:
                await p.get_by_test_id("navi-me").click()
                await p.get_by_test_id(f"navi-icon-{k}").click()
                await expect(p.locator(".me-veh svg")).to_be_visible()
            await p.get_by_test_id("navi-me").click(); await p.get_by_test_id("navi-icon-photo").click()
            await expect(p.locator(".me-veh")).to_have_count(0)
            await p.get_by_test_id("navi-stop").click()
            await br.close()
    finally:
        srv.terminate()
    assert not errors, errors
    print("\nOK : guidage zoomé, tourné dans le sens de la route, fluide ; icône personnalisée.")

asyncio.run(main())
