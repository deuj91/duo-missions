"""Opening the installed app while the server sleeps: it must show at once from the phone, with the last data,
and switch to fresh data when the server answers. Run after `npm run build`:  python3 test/slow_start.py"""
import asyncio, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent; HERE = Path(__file__).resolve().parent
PORT, URL = 3989, "http://localhost:3989"
def start(dbdir):
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": dbdir, "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k"}
    p = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); return p
        except Exception: time.sleep(0.2)
async def main():
    dbdir = tempfile.mkdtemp(); srv = start(dbdir); ok = True; errs = []
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR",
                                       permissions=["geolocation"], geolocation={"latitude": 35.1725, "longitude": 33.3640})
            await mock_ofm(ctx)
            p = await ctx.new_page(); p.on("pageerror", lambda e: errs.append(str(e)))
            await p.goto(f"{URL}/demo?key=k")                                  # first visit: everything gets stored on the phone
            await expect(p.locator(".pin-wrap .pin:not(.draft)")).to_have_count(5, timeout=20000)
            await p.wait_for_function("navigator.serviceWorker.controller !== null", timeout=10000)
            await p.wait_for_timeout(1500)

            # 1) the server takes 8 s to wake up
            async def sleepy(route):
                await asyncio.sleep(8); await route.continue_()
            await ctx.route(re.compile(r"/api/state"), sleepy)
            t0 = time.time(); await p.reload()
            await expect(p.locator(".tabs")).to_be_visible(timeout=5000)
            await expect(p.locator(".pin-wrap .pin:not(.draft)")).to_have_count(5, timeout=5000)
            shown = time.time() - t0
            await expect(p.locator(".waking")).to_be_visible(timeout=3000)
            print(f"serveur lent (8 s) : app et 5 missions affichées en {shown:.1f} s, bandeau « Réveil du serveur » visible")
            await expect(p.locator(".waking")).to_have_count(0, timeout=15000)
            print("données fraîches reçues : le bandeau disparaît")
            ok = ok and shown < 2.5
            await ctx.unroute(re.compile(r"/api/state"))

            # 1c) a request lost on the network (weak 5G, server waking): it never answers. The app must not stay
            #     stuck on it: coming back online / to front asks again at once, and otherwise it is cut after 25 s
            lost = []
            async def black_hole(route):
                lost.append(1)
                if len(lost) == 1: return  # never answered, like a request lost on the way
                await route.continue_()
            await ctx.route(re.compile(r"/api/state"), black_hole)
            await p.reload()
            await expect(p.locator(".waking")).to_be_visible(timeout=5000)
            await p.wait_for_timeout(4500)
            await p.evaluate("window.dispatchEvent(new Event('online'))")
            await expect(p.locator(".waking")).to_have_count(0, timeout=8000)
            print(f"requête perdue sur le réseau : nouvel essai dès le retour du réseau, données reçues ({len(lost)} requêtes)")
            await ctx.unroute(re.compile(r"/api/state"))
            lost.clear()
            await ctx.route(re.compile(r"/api/state"), black_hole)
            t0 = time.time(); await p.reload()
            await expect(p.locator(".waking")).to_be_visible(timeout=5000)
            await expect(p.locator(".waking")).to_have_count(0, timeout=45000)
            print(f"requête perdue, sans rien toucher : coupée puis relancée seule, données reçues en {time.time() - t0:.0f} s")
            await ctx.unroute(re.compile(r"/api/state"))

            # 1b) the host answers with its own "application loading" page (Render free tier waking up)
            WAKE = "<!doctype html><title>Render</title><h1>APPLICATION LOADING</h1>"
            hits = []
            async def wake(route):
                if route.request.resource_type == "document" or route.request.url.rstrip("/") == URL:
                    hits.append(1); await route.fulfill(status=200, content_type="text/html", body=WAKE)
                else: await route.continue_()
            await ctx.route(re.compile(r"^http://localhost:3989/(\?.*)?$"), wake)
            await p.reload()
            await expect(p.locator(".tabs")).to_be_visible(timeout=5000)
            assert "APPLICATION LOADING" not in await p.content()
            await ctx.unroute(re.compile(r"^http://localhost:3989/(\?.*)?$"))
            cached = await p.evaluate("caches.keys().then(ks => Promise.all(ks.map(k => caches.open(k).then(c => c.match('/'))))).then(rs => Promise.all(rs.filter(Boolean).map(r => r.text())))")
            assert hits, "la page de réveil n'a pas été servie"
            assert cached and all("APPLICATION LOADING" not in c and 'id="root"' in c for c in cached), cached
            print(f"page « Application loading » de l'hébergeur : ignorée ({len(hits)}×), l'app s'ouvre et la copie sur le téléphone reste saine")

            # 2) the server is completely down (or the phone offline): the app still opens
            srv.terminate(); srv.wait(10)
            t0 = time.time(); await p.reload()
            await expect(p.locator(".tabs")).to_be_visible(timeout=6000)
            await expect(p.locator(".pin-wrap .pin:not(.draft)")).to_have_count(5, timeout=6000)
            print(f"serveur arrêté : l'app s'ouvre quand même en {time.time() - t0:.1f} s avec les dernières missions")
            srv = start(dbdir)
            await br.close()
    finally:
        srv.terminate()
    print("erreurs :", errs or "aucune")
    ok = ok and not errs
    print("OK" if ok else "ÉCHEC"); raise SystemExit(0 if ok else 1)
asyncio.run(main())
