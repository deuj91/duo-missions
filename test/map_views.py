"""Map views: satellite photos (vector map and simple map) and Street View (from a tap on the map, and from a place card).
Run after `npm run build`:  python3 test/map_views.py"""
import asyncio, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
errors = []

def step(t): print("•", t)

async def run(port, key):
    URL = f"http://localhost:{port}"
    env = {**os.environ, "PORT": str(port), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k", "GOOGLE_EMBED_KEY": key}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
        except Exception: time.sleep(0.2)
    sat = []
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR", permissions=["geolocation"], geolocation={"latitude": 35.176, "longitude": 33.36})
            await mock_ofm(ctx)
            await ctx.route(re.compile(r"nominatim|commons\.wikimedia|overpass"), lambda r: r.fulfill(json={}))
            await ctx.route(re.compile(r"server\.arcgisonline\.com"), lambda r: (sat.append(r.request.url), r.fulfill(path=str(ROOT / "client/public/icon-192.png")))[1])
            await ctx.route(re.compile(r"www\.google\.com/maps/embed"), lambda r: r.fulfill(body="<html><body>street view</body></html>", content_type="text/html"))
            p = await ctx.new_page()
            p.on("pageerror", lambda e: errors.append(str(e)))
            await p.goto(f"{URL}/demo?key=k")
            m = p.locator(".mapview .map")
            await expect(m).to_have_attribute("data-ready", "1", timeout=20000)

            step("Satellite : photos aériennes, puis retour au plan")
            await p.get_by_role("button", name="Vue satellite").click()
            await expect(m).to_have_attribute("data-sat", "1")
            for _ in range(40):
                if sat: break
                await p.wait_for_timeout(100)
            assert sat and "World_Imagery" in sat[0], sat[:2]
            vis = await p.evaluate("document.querySelector('.mapview .map')._map.getLayoutProperty('sat', 'visibility')")
            assert vis == "visible", vis
            await p.screenshot(path=str(SHOTS / "mv1-satellite.png"))
            await p.reload(); await expect(m).to_have_attribute("data-sat", "1", timeout=20000)  # remembered
            await p.get_by_role("button", name="Vue satellite (revenir au plan)").click()
            await expect(m).to_have_attribute("data-sat", "0")

            step("Street View : bouton, puis un tap sur la carte")
            await p.get_by_role("button", name=re.compile("Vue de la rue")).click()
            await expect(p.locator(".pickbar")).to_contain_text("voir la rue")
            box = await m.bounding_box()
            await p.mouse.click(box["x"] + 120, box["y"] + 420)
            sv = p.get_by_test_id("streetview")
            await expect(sv).to_be_visible()
            if key:
                await expect(sv.locator("iframe")).to_have_attribute("src", re.compile(r"maps/embed/v1/streetview\?key=" + key + r"&location=35\.\d+,33\.\d+"))
            else:
                hrefs = [await a.get_attribute("href") for a in await sv.locator(".navapps a").all()]
                assert hrefs and all("map_action=pano" in h or "pano" in h for h in hrefs), hrefs
            await p.screenshot(path=str(SHOTS / f"mv2-streetview{'-cle' if key else ''}.png"))
            await sv.get_by_role("button", name="Fermer la vue de la rue").click()
            await expect(sv).to_have_count(0)
    finally:
        srv.terminate()

async def main():
    await run(3996, "")
    await run(3997, "CLE-PUBLIQUE")
    assert not errors, errors
    print("map_views OK")
    return True

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
