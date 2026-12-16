"""Good addresses on the map: game-style icons from the map tiles, tap → card → mission prefilled; can be hidden.
Run after `npm run build`:  python3 test/places.py   (SHOTS=dir for screenshots)"""
import asyncio, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3987, "http://localhost:3987"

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
                                       permissions=["geolocation"], geolocation={"latitude": 35.1722, "longitude": 33.3650})
            await mock_ofm(ctx)
            await ctx.route(re.compile(r"nominatim"), lambda r: r.fulfill(json={"display_name": "Nicosie"}))
            p = await ctx.new_page()
            p.on("pageerror", lambda e: errs.append(str(e)))
            p.on("console", lambda m: m.type == "error" and errs.append(m.text))
            await p.goto(f"{URL}/demo?key=k")
            await p.locator(".tabs [role=tab]", has_text="Carte").click()
            mapel = p.locator(".mapview .map[data-ready='1']")
            await expect(mapel).to_be_attached(timeout=20000)
            await p.evaluate("document.querySelector('.mapview .map')._map.jumpTo({center:[33.3655,35.1730], zoom:15.3})")
            await expect(mapel).to_have_attribute("data-places", re.compile(r"^\d+$"), timeout=15000); await p.wait_for_timeout(2500)
            n = await mapel.get_attribute("data-places")
            kinds = await p.evaluate("[...new Set(document.querySelector('.mapview .map')._map.queryRenderedFeatures({layers:['places']}).map(f => f.properties.name))]")
            print(f"{n} adresses affichées :", ", ".join(sorted(kinds)))
            assert "Banque (non affichée)" not in kinds, kinds
            assert "Bar Le Néon" in kinds and "Zara Ledra" in kinds, kinds
            await p.screenshot(path=str(SHOTS / "places-jour.png"))

            # tap the bar icon
            pt = await p.evaluate("(() => { const m = document.querySelector('.mapview .map')._map; const r = m.getContainer().getBoundingClientRect(); const q = m.project([33.3655,35.1735]); return {x: r.left + q.x, y: r.top + q.y}; })()")
            await p.mouse.click(pt["x"], pt["y"])
            card = p.locator(".placecard")
            await expect(card).to_contain_text("Bar Le Néon")
            await expect(card).to_contain_text("Bar")
            await expect(card.locator(".km")).to_have_text(re.compile(r"\d+ m"))
            g = await card.locator("a.gl").get_attribute("href")
            assert g.startswith("https://www.google.com/maps/search/?api=1&query=Bar%20Le%20N"), g
            await card.get_by_role("button", name="Itinéraire").click()
            hrefs = [await a.get_attribute("href") for a in await card.locator(".navapps a").all()]
            assert len(hrefs) == 3 and any("35.1735" in h for h in hrefs), hrefs
            await card.get_by_role("button", name="Annuler").click()
            await p.screenshot(path=str(SHOTS / "places-fiche.png"))
            print("fiche de l'adresse : nom, type, distance, itinéraire, lien Google")

            # tap elsewhere closes it; tapping a mission pin replaces it
            empty = await p.evaluate("""(() => { const m = document.querySelector('.mapview .map')._map; const r = m.getContainer().getBoundingClientRect();
              for (let y = 200; y < 560; y += 23) for (let x = 30; x < 360; x += 29) {
                if (m.queryRenderedFeatures([[x - 30, y - 30], [x + 30, y + 30]], { layers: ['places'] }).length) continue;
                const el = document.elementFromPoint(r.left + x, r.top + y); if (el && el.tagName === 'CANVAS') return { x: r.left + x, y: r.top + y };
              } return null; })()""")
            assert empty, "pas de zone vide trouvée"
            await p.mouse.click(empty["x"], empty["y"])
            await expect(card).to_have_count(0)
            await p.mouse.click(pt["x"], pt["y"])
            await expect(card).to_be_visible()

            # make it a mission
            await card.get_by_role("button", name=re.compile("Mission ici")).click()
            await expect(p.locator("#mt")).to_have_value("Boire un verre au Bar Le Néon")
            await expect(p.locator(".place.set")).to_contain_text("Bar Le Néon")
            await expect(p.locator(".opts input[name=cat]:checked + span")).to_contain_text("Sortie")
            await p.get_by_role("button", name=re.compile("Envoyer la mission")).click()
            await expect(p.locator(".toast", has_text="Mission envoyée")).to_be_visible()
            await expect(p.locator(".pin-wrap .pin:not(.draft)")).to_have_count(6)
            print("« Mission ici » : titre, catégorie et lieu préremplis, mission envoyée")

            # night: the neon glow under the big roads
            await p.locator(".gear").click()
            await p.locator(".sheet.on .opts label").filter(has_text=re.compile(r"^Nuit$")).click()
            await p.locator(".sheet.on .x").click()
            await p.evaluate("document.querySelector('.mapview .map')._map.jumpTo({center:[33.3655,35.1730], zoom:15})")
            await expect(mapel).to_have_attribute("data-style", "night")
            glow = await p.evaluate("document.querySelector('.mapview .map')._map.getStyle().layers.filter(l => l.id.endsWith('-glow')).map(l => document.querySelector('.mapview .map')._map.getPaintProperty(l.id, 'line-opacity'))")
            assert glow and all(o == 0.45 for o in glow), glow
            await p.wait_for_timeout(800)
            await p.screenshot(path=str(SHOTS / "places-nuit.png"))

            # can be hidden
            await p.locator(".gear").click()
            await p.locator(".setting", has_text="Bonnes adresses").get_by_role("button", name="Masquer").click()
            await p.locator(".sheet.on .x").click()
            await expect(mapel).to_have_attribute("data-places", "0", timeout=8000)
            await p.reload()
            await p.locator(".tabs [role=tab]", has_text="Carte").click()
            await expect(p.locator(".mapview .map[data-ready='1']")).to_be_attached(timeout=20000)
            await p.wait_for_timeout(1500)
            assert await p.locator(".mapview .map").get_attribute("data-places") in ("0", None)
            print("masquées dans les réglages : plus aucune icône, même après rechargement")
            await br.close()
    finally:
        srv.terminate()
    errs = [e for e in errs if "Failed to load resource" not in e]
    print("erreurs :", errs or "aucune")
    ok = ok and not errs
    print("OK" if ok else "ÉCHEC"); raise SystemExit(0 if ok else 1)
asyncio.run(main())
