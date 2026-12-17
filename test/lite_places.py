"""Backup map (phone where the 3D map can't start): the good addresses are still tappable icons, with the place card
and the Google page in the phone's browser. Run after `npm run build`:  python3 test/lite_places.py"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request, urllib.parse
from pathlib import Path
from playwright.async_api import async_playwright, expect
ROOT = Path(__file__).resolve().parent.parent; HERE = Path(__file__).resolve().parent
PORT, URL = 3986, "http://localhost:3986"
NO_GL2 = "HTMLCanvasElement.prototype.getContext = (o => function (t, ...a) { return t === 'webgl2' ? null : o.call(this, t, ...a); })(HTMLCanvasElement.prototype.getContext);"
PLACES = [("bar", None, "Bar Le Néon", 35.1735, 33.3655), ("cafe", None, "Café Kalimera", 35.1745, 33.3628),
          (None, "clothes", "Zara Ledra", 35.1712, 33.3640), ("restaurant", None, "Taverna Nicosia", 35.1708, 33.3670)]

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
        except Exception: time.sleep(0.2)
    errs, asked = [], []
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR",
                                       user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6.1 Mobile/15E148 Safari/604.1",
                                       permissions=["geolocation"], geolocation={"latitude": 35.1722, "longitude": 33.3650})
            await ctx.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
            tile = (HERE / "osm-tile.png").read_bytes()
            await ctx.route(re.compile(r"tile\.openstreetmap\.org"), lambda r: r.fulfill(body=tile, content_type="image/png"))
            await ctx.route(re.compile(r"openfreemap"), lambda r: r.abort())
            await ctx.route(re.compile(r"nominatim"), lambda r: r.fulfill(json={"address": {"road": "Rue Ledra", "city": "Nicosie"}}))
            async def overpass(route):
                asked.append(urllib.parse.parse_qs(route.request.post_data or "").get("data", [""])[0])
                els = [{"type": "node", "lat": la, "lon": lo, "tags": {**({"amenity": a} if a else {}), **({"shop": s} if s else {}), "name": n}} for a, s, n, la, lo in PLACES]
                await route.fulfill(json={"elements": els}, headers={"access-control-allow-origin": "*"})
            await ctx.route(re.compile(r"overpass-api\.de"), overpass)
            await ctx.add_init_script(NO_GL2)
            await ctx.add_init_script("localStorage.setItem('loove_test_nomood', '1')")
            p = await ctx.new_page()
            p.on("pageerror", lambda e: errs.append(str(e)))
            p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errs.append(m.text))
            await p.goto(f"{URL}/demo?key=k")
            await p.locator(".tabs [role=tab]", has_text="Carte").click()
            mapel = p.locator(".mapview .map[data-engine='lite']")
            await expect(mapel).to_be_attached(timeout=15000)
            await expect(mapel).to_have_attribute("data-places", "4", timeout=15000)
            assert asked and 'amenity' in asked[0] and 'shop' in asked[0], asked
            await expect(p.locator(".lplace")).to_have_count(4)
            print(f"carte de secours : {await p.locator('.lplace').count()} adresses en icônes cliquables")
            await p.locator(".lplace[title^='Bar Le Néon']").click()
            card = p.locator(".placecard")
            await expect(card).to_contain_text("Bar Le Néon")
            await expect(card).to_contain_text("Rue Ledra, Nicosie")
            await card.get_by_role("button", name="Google", exact=True).click()
            hrefs = [await a.get_attribute("href") for a in await card.locator(".webapps a").all()]
            assert hrefs[0] == "x-safari-https://www.google.com/search?q=Bar%20Le%20N%C3%A9on%20Nicosie", hrefs
            await card.get_by_role("button", name="Annuler").click()
            await card.get_by_role("button", name=re.compile("Mission ici")).click()
            await expect(p.locator("#mt")).to_have_value("Boire un verre au Bar Le Néon")
            await p.locator(".sheet.on .x").click()
            # the clothes shop is typed right
            await p.locator(".lplace[title^='Zara Ledra']").click()
            await expect(card).to_contain_text("Vêtements")
            # tapping the map closes the card
            await p.mouse.click(90, 640)
            await expect(card).to_have_count(0)
            print("fiche, page Google (Safari en premier sur iPhone), « Mission ici » : OK")
            await br.close()
    finally:
        srv.terminate()
    print("erreurs :", errs or "aucune")
    ok = not errs
    print("OK" if ok else "ÉCHEC"); raise SystemExit(0 if ok else 1)
asyncio.run(main())
