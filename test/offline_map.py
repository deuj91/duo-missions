"""The map without internet: once seen online, the map around me (and home) is kept on the phone and still shows
offline, with a clear « Hors connexion » banner. Run after `npm run build`:  python3 test/offline_map.py"""
import asyncio, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm, REQUESTS
ROOT = Path(__file__).resolve().parent.parent
PORT, URL = 3985, "http://localhost:3985"
def step(t): print("•", t)
async def until(page, js, timeout=20000):
    t0 = time.time()
    while time.time() - t0 < timeout / 1000:
        if await page.evaluate(js): return True
        await asyncio.sleep(0.3)
    raise AssertionError(f"jamais vrai : {js}")
MAPN = "caches.open('loove-map-1').then(c => c.keys()).then(k => k.length)"
async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
        except Exception: time.sleep(0.2)
    errs = []; ok = False
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR",
                                       permissions=["geolocation"], geolocation={"latitude": 35.1725, "longitude": 33.3640})
            await mock_ofm(ctx)
            p = await ctx.new_page(); p.on("pageerror", lambda e: errs.append(str(e)))
            step("En ligne : la carte autour de moi est gardée sur le téléphone, en avance")
            await p.goto(f"{URL}/demo?key=k")
            await expect(p.locator(".pin-wrap .pin:not(.draft)")).to_have_count(5, timeout=20000)
            await p.wait_for_function("navigator.serviceWorker.controller !== null", timeout=10000)
            await p.reload()  # now the service worker sees the map's requests
            await expect(p.locator(".pin-wrap .pin:not(.draft)")).to_have_count(5, timeout=20000)
            await until(p, "!!localStorage.getItem('loove_offline_map')", 40000)
            n = await p.evaluate(MAPN)
            seen = len([u for u in REQUESTS if "/mock/" in u])
            print(f"  {n} morceaux de carte gardés ({seen} demandés)")
            assert n >= 20, n
            assert await p.evaluate("caches.match('https://tiles.openfreemap.org/styles/positron').then(r => !!r)")

            step("Sans internet : l'app s'ouvre, la carte s'affiche avec ses rues, bandeau « Hors connexion »")
            await ctx.set_offline(True)
            await p.reload()
            await expect(p.locator(".tabs")).to_be_visible(timeout=8000)
            await expect(p.locator(".waking.offline")).to_contain_text("Hors connexion", timeout=8000)
            await until(p, "(() => { const e = [...document.querySelectorAll('*')].find(e => e._map); const m = e && e._map; return !!m && m.isStyleLoaded() && m.areTilesLoaded() && m.querySourceFeatures('openmaptiles', { sourceLayer: 'transportation' }).length > 0 && m.querySourceFeatures('openmaptiles', { sourceLayer: 'building' }).length > 0; })()", 20000)
            await p.wait_for_timeout(800); await p.screenshot(path="/tmp/offline_map.png")
            await expect(p.locator(".pin-wrap .pin:not(.draft)")).to_have_count(5)
            assert await p.locator(".waking.stuck").count() == 0

            step("Le réseau revient : le bandeau disparaît")
            await ctx.set_offline(False)
            await p.evaluate("window.dispatchEvent(new Event('online'))")
            await expect(p.locator(".waking.offline")).to_have_count(0, timeout=8000)
            assert not errs, errs
            ok = True
            print("offline_map OK")
            await br.close()
    finally:
        srv.terminate()
    return ok
if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
