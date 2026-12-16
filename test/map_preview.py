"""Screenshots of the map (day / night, partner, route) with stand-in tiles. Run after `npm run build`:
python3 test/map_preview.py  →  test/screens/map-*.png
"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parent.parent
HERE = Path(__file__).resolve().parent
PORT, URL = 3995, "http://localhost:3995"
SHOTS = HERE / "screens"

def call(m, u, b=None, t=None):
    r = urllib.request.Request(URL + "/api" + u, method=m, data=json.dumps(b).encode() if b is not None else None,
                               headers={"content-type": "application/json", **({"authorization": "Bearer " + t} if t else {})})
    return json.loads(urllib.request.urlopen(r).read() or "{}")

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": ""}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    errs = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
            except Exception: time.sleep(0.2)
        a = call("POST", "/auth/register", {"email": "lucas@x.fr", "name": "Lucas", "password": "motdepasse1"})["token"]
        b = call("POST", "/auth/register", {"email": "lea@x.fr", "name": "Léa", "password": "motdepasse1"})["token"]
        code = call("POST", "/couple", None, a)["code"]; call("POST", "/couple/join", {"code": code}, b)
        import base64
        for t, f in ((a, "lucas.jpg"), (b, "lea.jpg")):
            call("POST", "/images", {"kind": "avatar", "data": "data:image/jpeg;base64," + base64.b64encode((HERE / "fixtures" / f).read_bytes()).decode()}, t)
        for title, cat, lat, lng, pts in [("Lui apporter un café", "cafe", 35.1712, 33.3650, 250), ("Récupérer son pressing", "pressing", 35.1760, 33.3590, 500),
                                          ("Rapporter des fleurs", "romance", 35.1690, 33.3580, 500)]:
            call("POST", "/missions", {"title": title, "category": cat, "points": pts, "lat": lat, "lng": lng, "address": "Rue Ledra"}, b)
        call("POST", "/missions", {"title": "Footing ensemble", "category": "sport", "points": 250, "lat": 35.1745, "lng": 33.3672}, a)
        call("PATCH", "/me", {"shareLocation": True}, b)
        call("PUT", "/location", {"lat": 35.1748, "lng": 33.3640, "acc": 15}, b)
        tiles = {k: (HERE / f"tile-{k}.png").read_bytes() for k in ("day", "night", "labels-day", "labels-night")}
        pick = lambda u: tiles[("labels-" if "only_labels" in u else "") + ("night" if "dark" in u else "day")]
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            SHOTS.mkdir(parents=True, exist_ok=True)
            for style in ("day", "night"):
                ctx = await br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="fr-FR",
                                           permissions=["geolocation"], geolocation={"latitude": 35.1725, "longitude": 33.3617})
                await ctx.route(re.compile(r"basemaps\.cartocdn\.com|tile\.openstreetmap\.org"), lambda r: r.fulfill(body=pick(r.request.url), content_type="image/png"))
                await ctx.route(re.compile(r"fonts\.(googleapis|gstatic)\.com"), lambda r: r.abort())
                await ctx.add_init_script(f"localStorage.setItem('dm_token','{a}');localStorage.setItem('dm_mapstyle','{style}');localStorage.setItem('dm_tab','map');localStorage.setItem('dm_askshare_x','1')")
                p = await ctx.new_page()
                p.on("pageerror", lambda e: errs.append(str(e)))
                await p.goto(URL)
                await expect(p.locator(".mate")).to_be_visible(timeout=10000)
                await p.wait_for_timeout(1500)
                await p.screenshot(path=str(SHOTS / f"map-{style}.png"))
                await p.locator(".leaflet-marker-icon .pin", has=p.locator("svg")).first.click()
                await expect(p.locator(".route-line")).to_have_count(1)
                await p.wait_for_timeout(900)
                await p.screenshot(path=str(SHOTS / f"map-{style}-route.png"))
                await ctx.close()
            await br.close()
    finally:
        srv.terminate()
    print("erreurs :", errs or "aucune")

asyncio.run(main())
