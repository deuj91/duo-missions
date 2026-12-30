"""Good addresses on the map: game-style icons from the map tiles, tap → card → mission prefilled; can be hidden.
Run after `npm run build`:  python3 test/places.py   (SHOTS=dir for screenshots)"""
import asyncio, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3987, "http://localhost:3987"

async def until(p, js, ms=8000):
    for _ in range(ms // 100):
        if await p.evaluate(js): return
        await p.wait_for_timeout(100)
    raise AssertionError(f"jamais vrai : {js}")

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
        except Exception: time.sleep(0.2)
    errs, ok = [], True
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            ctx = await br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="fr-FR",
                                       user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1",
                                       permissions=["geolocation"], geolocation={"latitude": 35.1722, "longitude": 33.3650})
            await mock_ofm(ctx)
            # Google photos of a place, as the server answers when a Google key is configured
            jpg = (Path(__file__).resolve().parent / "fixtures" / "proof.jpg").read_bytes()
            async def gphotos(r):
                if "Zara" in r.request.url:  # no Google result for this one → free photos around it
                    return await r.fulfill(json={"found": False, "photos": []})
                await r.fulfill(json={"found": True, "name": "Bar Le Néon", "rating": 4.6, "reviews": 128,
                    "mapsUrl": "https://maps.google.com/?cid=1", "photos": [{"url": "https://lh3.googleusercontent.com/p/a", "by": "Nikos"}, {"url": "https://lh3.googleusercontent.com/p/b", "by": ""}]})
            await ctx.route(re.compile(r"/api/places/photos\?"), gphotos)
            commons = {"query": {"pages": {
                "1": {"index": 2, "title": "File:Ledra street shop.jpg", "imageinfo": [{"mime": "image/jpeg", "thumburl": "https://upload.wikimedia.org/w/thumb/a/640px-Ledra.jpg", "descriptionurl": "https://commons.wikimedia.org/wiki/File:Ledra.jpg", "extmetadata": {"Artist": {"value": "<a href='x'>Eleni</a>"}, "LicenseShortName": {"value": "CC BY-SA 4.0"}}}]},
                "2": {"index": 1, "title": "File:Nicosia old town.jpg", "imageinfo": [{"mime": "image/jpeg", "thumburl": "https://upload.wikimedia.org/w/thumb/b/640px-Old.jpg", "descriptionurl": "https://commons.wikimedia.org/wiki/File:Old.jpg", "extmetadata": {}}]},
                "3": {"index": 3, "title": "File:Nicosia map.png", "imageinfo": [{"mime": "image/png", "thumburl": "https://upload.wikimedia.org/w/thumb/c/640px-Map.png", "extmetadata": {}}]},
                "4": {"index": 4, "title": "File:Plan.svg", "imageinfo": [{"mime": "image/svg+xml", "thumburl": "https://upload.wikimedia.org/w/thumb/d/640px-Plan.svg.png", "extmetadata": {}}]}}}}
            await ctx.route(re.compile(r"commons\.wikimedia\.org/w/api\.php"), lambda r: r.fulfill(json=commons, headers={"access-control-allow-origin": "*"}))
            await ctx.route(re.compile(r"upload\.wikimedia\.org"), lambda r: r.fulfill(body=jpg, content_type="image/jpeg"))
            await ctx.route(re.compile(r"lh3\.googleusercontent\.com"), lambda r: r.fulfill(body=jpg, content_type="image/jpeg"))
            await ctx.route(re.compile(r"nominatim"), lambda r: r.fulfill(json={"display_name": "Rue Ledra, Nicosie", "address": {"road": "Rue Ledra", "city": "Nicosie"}}))
            p = await ctx.new_page()
            p.on("pageerror", lambda e: errs.append(str(e)))
            p.on("console", lambda m: m.type == "error" and errs.append(m.text))
            await p.goto(f"{URL}/demo?key=k")
            await p.locator(".tabs [role=tab]", has_text="Carte").click()
            mapel = p.locator(".mapview .map[data-ready='1']")
            await expect(mapel).to_be_attached(timeout=20000)
            # 3D view by default: tilted camera and buildings standing up
            await expect(mapel).to_have_attribute("data-view", "3d")
            await until(p, "Math.round(document.querySelector('.mapview .map')._map.getPitch()) === 45")
            assert await p.evaluate("document.querySelector('.mapview .map')._map.getLayoutProperty('building-3d','visibility')") == "visible"
            await p.evaluate("document.querySelector('.mapview .map')._map.jumpTo({center:[33.3655,35.1730], zoom:15.3})")
            await expect(mapel).to_have_attribute("data-places", re.compile(r"^\d+$"), timeout=15000); await p.wait_for_timeout(2500)
            n = await mapel.get_attribute("data-places")
            kinds = await p.evaluate("[...new Set(document.querySelector('.mapview .map')._map.queryRenderedFeatures({layers:['places']}).map(f => f.properties.name))]")
            print(f"{n} adresses affichées :", ", ".join(sorted(kinds)))
            assert "Banque (non affichée)" not in kinds, kinds
            assert "Bar Le Néon" in kinds and "Zara Ledra" in kinds, kinds
            await p.screenshot(path=str(SHOTS / "places-jour.png"))
            # the side button hides every place icon, and shows them again
            if not await p.locator(".layers-pop").count(): await p.locator(".ctl.layers").click()
            await p.get_by_role("button", name=re.compile("Masquer les lieux")).click()
            await expect(mapel).to_have_attribute("data-places", "0", timeout=10000)
            await expect(p.get_by_role("button", name="Afficher les lieux")).to_have_attribute("aria-pressed", "true")
            await p.get_by_role("button", name="Afficher les lieux").click()
            await expect(mapel).to_have_attribute("data-places", re.compile(r"^[1-9]"), timeout=10000)
            await p.wait_for_timeout(800)
            # icons are fixed: every place on screen keeps its icon at every zoom, even when icons touch
            for z in (14, 15, 16.5, 18):
                await p.evaluate(f"document.querySelector('.mapview .map')._map.jumpTo({{center:[33.3655,35.1730], zoom:{z}}})")
                await p.wait_for_timeout(1200)
                got, want = await p.evaluate("""(() => { const m = document.querySelector('.mapview .map')._map, c = m.getCanvas();
                  const W = c.clientWidth, H = c.clientHeight;
                  const pts = [[33.3655,35.1735],[33.3612,35.1712],[33.3690,35.1760],[33.3628,35.1745],[33.3670,35.1708],[33.3600,35.1760],[33.3705,35.1725],[33.3640,35.1695],[33.3585,35.1690],[33.3720,35.1748],[33.3622,35.1770],[33.3740,35.1700]];
                  const inside = pts.filter(q => { const s = m.project(q); return s.x > 4 && s.y > 4 && s.x < W - 4 && s.y < H - 4; }).length;
                  const names = new Set(m.queryRenderedFeatures({ layers: ['places'] }).map(f => f.properties.name));
                  return [names.size, inside]; })()""")
                assert got >= want, f"zoom {z} : {got} icônes pour {want} adresses à l'écran"
            print("icônes fixes : chaque adresse à l'écran garde son icône, du zoom 14 au zoom 18")
            await p.evaluate("document.querySelector('.mapview .map')._map.jumpTo({center:[33.3655,35.1730], zoom:15.3})")
            await p.wait_for_timeout(800)

            # tap the bar icon
            pt = await p.evaluate("(() => { const m = document.querySelector('.mapview .map')._map; const r = m.getContainer().getBoundingClientRect(); const q = m.project([33.3655,35.1735]); return {x: r.left + q.x, y: r.top + q.y}; })()")
            await p.mouse.click(pt["x"], pt["y"])
            card = p.locator(".placecard")
            await expect(card).to_contain_text("Bar Le Néon")
            await expect(card).to_contain_text("Bar")
            await expect(card.locator(".km")).to_have_text(re.compile(r"\d+ m"))
            await expect(card).to_contain_text("Rue Ledra, Nicosie")
            # Google photos strip, rating and credits
            await expect(card.locator(".gstrip img")).to_have_count(2)
            await expect(card.locator(".gmeta")).to_contain_text("★ 4,6")
            await expect(card.locator(".gmeta")).to_contain_text("128 avis")
            await expect(card.locator(".gmeta")).to_contain_text("Photos : Nikos")
            ok_imgs = await card.locator(".gstrip img").evaluate_all("imgs => imgs.every(i => i.complete && i.naturalWidth > 0)")
            for _ in range(30):
                if ok_imgs: break
                await p.wait_for_timeout(100)
                ok_imgs = await card.locator(".gstrip img").evaluate_all("imgs => imgs.every(i => i.complete && i.naturalWidth > 0)")
            assert ok_imgs, "photos Google non affichées (sécurité de la page ?)"
            await p.screenshot(path=str(SHOTS / "places-photos.png"))
            # "Photos" opens Google Images of the place in the chosen browser
            # tap a photo: full screen, next / previous, close
            await card.locator(".gph").first.click()
            z = p.locator(".gzoom")
            await expect(z).to_be_visible()
            await expect(z).to_contain_text("Google")
            await z.get_by_role("button", name="Photo suivante").click()
            await expect(z.get_by_role("button", name="Photo suivante")).to_be_disabled()
            await z.get_by_role("button", name="Fermer").click()
            await expect(z).to_have_count(0)
            # the "Photos" button opens the gallery inside the app (no redirection)
            await card.get_by_role("button", name="Photos (2)").click()
            await expect(z).to_be_visible()
            assert await card.locator(".webapps a").count() == 0
            await z.get_by_role("button", name="Fermer").click()
            await card.get_by_role("button", name="Google", exact=True).click()
            web = {await a.inner_text(): await a.get_attribute("href") for a in await card.locator(".webapps a").all()}
            q = "www.google.com/search?q=Bar%20Le%20N%C3%A9on%20Nicosie"
            assert web == {"Safari": f"x-safari-https://{q}", "Chrome": f"googlechromes://{q}",
                           "Firefox": "firefox://open-url?url=" + __import__("urllib.parse").parse.quote(f"https://{q}", safe=""), "Par défaut": f"https://{q}"}, web
            await card.locator(".webapps a", has_text="Chrome").evaluate("a => a.addEventListener('click', e => e.preventDefault(), { once: true })")
            await card.locator(".webapps a", has_text="Chrome").click()
            await card.get_by_role("button", name="Google", exact=True).click()
            first = await card.locator(".webapps a").first.inner_text()
            assert first == "Chrome", first  # the browser used last comes first
            await card.get_by_role("button", name="Annuler").click()
            await p.screenshot(path=str(SHOTS / "places-fiche.png"))
            print("fiche de l'adresse : nom, rue, distance, itinéraire ; page Google dans Safari / Chrome / Firefox / par défaut")

            # tap elsewhere closes it; tapping a mission pin replaces it
            empty = await p.evaluate("""(() => { const m = document.querySelector('.mapview .map')._map; const r = m.getContainer().getBoundingClientRect();
              for (let y = 200; y < 780; y += 23) for (let x = 30; x < 300; x += 29) {
                if (m.queryRenderedFeatures([[x - 30, y - 30], [x + 30, y + 30]], { layers: ['places'] }).length) continue;
                const el = document.elementFromPoint(r.left + x, r.top + y); if (el && el.tagName === 'CANVAS') return { x: r.left + x, y: r.top + y };
              } return null; })()""")
            assert empty, "pas de zone vide trouvée"
            await p.mouse.click(empty["x"], empty["y"])
            await expect(card).to_have_count(0)
            await p.mouse.click(pt["x"], pt["y"])
            await expect(card).to_be_visible()

            # a place with no Google photos: free photos taken around it, labelled as such (maps, plans and SVG left out)
            zpt = await p.evaluate("(() => { const m = document.querySelector('.mapview .map')._map; const r = m.getContainer().getBoundingClientRect(); const q = m.project([33.3640,35.1695]); return {x: r.left + q.x, y: r.top + q.y}; })()")
            await p.mouse.click(empty["x"], empty["y"]); await expect(card).to_have_count(0)  # the card is tall: close it first
            if await p.locator(".askshare").count(): await p.locator(".askshare").get_by_role("button", name="Plus tard").click()  # the location reminder sits there
            await p.mouse.click(zpt["x"], zpt["y"])
            await expect(card).to_contain_text("Zara Ledra")
            await expect(card.locator(".gphotos")).to_have_attribute("data-source", "commons")
            await expect(card.locator(".gstrip img")).to_have_count(2)
            assert (await card.locator(".gstrip img").first.get_attribute("src")).endswith("640px-Old.jpg")
            await expect(card.locator(".gmeta")).to_contain_text("Photos prises autour du lieu")
            await card.locator(".gph").first.click()
            await expect(p.locator(".gzoom img")).to_have_attribute("src", re.compile(r"1280px-Old\.jpg$"))
            await p.locator(".gzoom").get_by_role("button", name="Photo suivante").click()
            await expect(p.locator(".gzoom")).to_contain_text("Eleni · CC BY-SA 4.0 · Wikimedia Commons")
            await p.locator(".gzoom").get_by_role("button", name="Fermer").click()
            print("photos dans l'app : Google si configuré, sinon photos prises autour du lieu ; plein écran")
            await card.locator(".x").click()
            await p.mouse.click(pt["x"], pt["y"])
            await expect(card).to_contain_text("Bar Le Néon")

            # order from it: the sites of the country, then straight to the one chosen
            await p.context.route(re.compile(r"wolt\.com|foody\.com\.cy|food\.bolt\.eu|deliveroo|ubereats"), lambda r: r.fulfill(status=200, content_type="text/html", body="<p>ok</p>"))
            order = card.locator(".order"); await order.get_by_role("button", name="Commander ici").click()
            await order.scroll_into_view_if_needed(); await p.wait_for_timeout(500); await p.screenshot(path="/tmp/order.png")
            sites = await order.locator(".order-app b").all_inner_texts(); print("  sites :", sites); assert len(sites) == 3, sites
            for nth, start in ((0, None), (1, "https://food.bolt.eu/"), (2, None)):
                if nth: await order.get_by_role("button", name=re.compile("changer")).click()
                async with p.context.expect_page() as pg: await order.locator(".order-app").nth(nth).click()
                w = await pg.value; print("  →", w.url); await w.close()
            async with p.context.expect_page() as pg: await order.get_by_role("button", name="Commander ici").click()  # remembered
            w = await pg.value; await w.close()

            # make it a mission
            await card.get_by_role("button", name=re.compile("Mission ici")).click()
            await expect(p.locator("#mt")).to_have_value("Boire un verre au Bar Le Néon")
            await expect(p.locator(".place.set")).to_contain_text("Bar Le Néon")
            await p.get_by_role("button", name=re.compile("Envoyer la mission")).click()
            await expect(p.locator(".toast", has_text="Mission envoyée")).to_be_visible()
            await expect(p.locator(".pin-wrap .pin:not(.draft)")).to_have_count(6)
            print("« Mission ici » : titre, catégorie et lieu préremplis, mission envoyée")

            # night: the neon glow under the big roads
            # (the style is chosen in the map's « Calques » menu: auto → jour → nuit)
            if not await p.locator(".layers-pop").count(): await p.locator(".ctl.layers").click()
            for _ in range(3):
                if await mapel.get_attribute("data-style") == "night" and "nuit" in (await p.locator(".mapctl [aria-label^='Style de carte']").get_attribute("aria-label")): break
                await p.locator(".mapctl [aria-label^='Style de carte']").click(); await p.wait_for_timeout(300)
            await p.locator(".ctl.layers").click()
            await p.evaluate("document.querySelector('.mapview .map')._map.jumpTo({center:[33.3655,35.1730], zoom:15})")
            await expect(mapel).to_have_attribute("data-style", "night")
            glow = await p.evaluate("document.querySelector('.mapview .map')._map.getStyle().layers.filter(l => l.id.endsWith('-glow')).map(l => document.querySelector('.mapview .map')._map.getPaintProperty(l.id, 'line-opacity'))")
            assert glow and all(o == 0.45 for o in glow), glow
            await p.wait_for_timeout(800)
            await p.screenshot(path=str(SHOTS / "places-nuit.png"))

            # 2D / 3D switch
            if not await p.locator(".layers-pop").count(): await p.locator(".ctl.layers").click()
            await p.locator(".ctl.v3d").click()
            await expect(mapel).to_have_attribute("data-view", "2d")
            await until(p, "document.querySelector('.mapview .map')._map.getPitch() < 1")
            assert await p.evaluate("document.querySelector('.mapview .map')._map.getLayoutProperty('building-3d','visibility')") == "none"
            await p.locator(".ctl.v3d").click()
            await until(p, "Math.round(document.querySelector('.mapview .map')._map.getPitch()) === 45")
            # the route to a mission is animated
            await p.locator(".pin-wrap").first.click()
            await expect(mapel).to_have_attribute("data-route", "1", timeout=8000)
            d1 = await p.evaluate("JSON.stringify(document.querySelector('.mapview .map')._map.getPaintProperty('route-line','line-dasharray'))")
            await p.wait_for_timeout(300)
            d2 = await p.evaluate("JSON.stringify(document.querySelector('.mapview .map')._map.getPaintProperty('route-line','line-dasharray'))")
            assert d1 != d2, (d1, d2)
            await p.screenshot(path=str(SHOTS / "carte-3d-trajet.png"))
            await p.locator(".mcard .x").click()
            print("vue 3D (bâtiments, caméra inclinée) ↔ 2D, trajet animé")

            # can be hidden
            if not await p.locator(".layers-pop").count(): await p.locator(".ctl.layers").click()
            await p.get_by_role("button", name=re.compile("Masquer les lieux")).click()
            await expect(mapel).to_have_attribute("data-places", "0", timeout=8000)
            await p.reload()
            await p.locator(".tabs [role=tab]", has_text="Carte").click()
            await expect(p.locator(".mapview .map[data-ready='1']")).to_be_attached(timeout=20000)
            await p.wait_for_timeout(1500)
            assert await p.locator(".mapview .map").get_attribute("data-places") in ("0", None)
            print("masquées depuis Calques : plus aucune icône, même après rechargement")

            # « Itinéraire » guides inside the app; Waze & co and taxis stay one tap away in the guidance
            await p.evaluate("window.dispatchEvent(new CustomEvent('dm-navigate', { detail: { lat: 35.1735, lng: 33.3633, name: 'Bar Le Néon' } }))")
            await expect(p.get_by_test_id("navi")).to_be_visible()
            await p.get_by_role("button", name="Autres applis").click()
            hrefs = [await a.get_attribute("href") for a in await p.get_by_test_id("navi-apps").locator(".navapps a").all()]
            assert len(hrefs) == 3 and any("35.1735" in h for h in hrefs), hrefs
            await p.get_by_test_id("navi-stop").click()
            await expect(p.get_by_test_id("navi")).to_have_count(0)
            print("guidage dans l'app, avec Waze / Maps / taxis à un tap")
            await br.close()
    finally:
        srv.terminate()
    errs = [e for e in errs if "Failed to load resource" not in e]
    print("erreurs :", errs or "aucune")
    ok = ok and not errs
    print("OK" if ok else "ÉCHEC"); raise SystemExit(0 if ok else 1)
asyncio.run(main())
