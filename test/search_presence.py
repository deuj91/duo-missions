"""Map search (nearest pharmacy opens at once, others in a list), Google opening hours on the place card,
and live presence ("En ligne" / "Vu à l'instant") between the two phones.
Run after `npm run build`:  python3 test/search_presence.py   (SHOTS=dir for screenshots)"""
import asyncio, json, os, re, subprocess, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL, GPORT = 3988, "http://localhost:3988", 3989
MOI = {"latitude": 35.1760, "longitude": 33.3600}
LEA = {"latitude": 35.1690, "longitude": 33.3720}
ALL_DAY = [{"open": {"day": d, "hour": 0, "minute": 0}, "close": {"day": d, "hour": 23, "minute": 59}} for d in range(7)]
NEVER = [{"open": {"day": 3, "hour": 3, "minute": 0}, "close": {"day": 3, "hour": 3, "minute": 1}}]
WEEK = ["lundi: 08:00–20:00", "mardi: 08:00–20:00", "mercredi: 08:00–20:00", "jeudi: 08:00–20:00", "vendredi: 08:00–20:00", "samedi: 09:00–13:00", "dimanche: Fermé"]
seen = []
errors = []

def P(pid, name, lat, lng, periods, ptype="pharmacy"):
    return {"id": pid, "displayName": {"text": name}, "location": {"latitude": lat, "longitude": lng}, "primaryType": ptype,
            "shortFormattedAddress": f"{name}, Nicosie", "utcOffsetMinutes": 120, "regularOpeningHours": {"periods": periods, "weekdayDescriptions": WEEK}}

class Google(BaseHTTPRequestHandler):
    def do_POST(self):
        q = json.loads(self.rfile.read(int(self.headers.get("content-length", 0))))
        seen.append((self.path, q, self.headers.get("X-Goog-Api-Key")))
        if q.get("rankPreference") == "DISTANCE":
            body = {"places": [P("far", "Pharmacie du Port", 35.1890, 33.3800, ALL_DAY), P("near", "Pharmacie Ledra", 35.1765, 33.3606, ALL_DAY),
                               P("mid", "Pharmacie Nuit", 35.1800, 33.3650, NEVER)]}
        else:
            body = {"places": [{"id": "near", "displayName": {"text": q["textQuery"]}, "utcOffsetMinutes": 120, "regularOpeningHours": {"periods": ALL_DAY, "weekdayDescriptions": WEEK}}]}
        b = json.dumps(body).encode()
        self.send_response(200); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass

def step(t): print("•", t)

async def main():
    g = HTTPServer(("127.0.0.1", GPORT), Google); threading.Thread(target=g.serve_forever, daemon=True).start()
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k",
           "GOOGLE_PLACES_KEY": "CLE-TEST", "PLACES_BASE": f"http://127.0.0.1:{GPORT}/v1"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
        except Exception: time.sleep(0.2)
    ok = False
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            async def phone(geo, who):
                ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR", timezone_id="Asia/Nicosia",
                                           permissions=["geolocation"], geolocation=geo)
                await mock_ofm(ctx)
                await ctx.route(re.compile(r"nominatim"), lambda r: r.fulfill(json={"display_name": "Rue Ledra, Nicosie", "address": {"road": "Rue Ledra", "city": "Nicosie"}}))
                await ctx.route(re.compile(r"commons\.wikimedia|overpass"), lambda r: r.fulfill(json={}))
                p = await ctx.new_page()
                p.on("pageerror", lambda e: errors.append(f"{who}: {e}"))
                p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(f"{who}: {m.text}"))
                return ctx, p
            cm, moi = await phone(MOI, "moi")
            await moi.goto(f"{URL}/demo?key=k")
            await expect(moi.locator(".tabs")).to_be_visible()

            step("Présence : Léa n'a jamais ouvert l'app → rien ; elle l'ouvre → « En ligne » chez Moi, en direct")
            await moi.get_by_test_id("people-btn").click(); await moi.get_by_test_id("open-nous").click()
            await expect(moi.get_by_test_id("my-presence")).to_have_text("En ligne")
            await expect(moi.get_by_test_id("their-presence")).to_have_count(0)
            cl, lea = await phone(LEA, "léa")
            await lea.goto(f"{URL}/demo?key=k&as=lea")
            await expect(lea.locator(".tabs")).to_be_visible()
            await expect(moi.get_by_test_id("their-presence")).to_have_text("En ligne", timeout=8000)
            await expect(moi.get_by_test_id("their-presence")).to_have_class(re.compile(r"\bon\b"))
            await moi.screenshot(path=str(SHOTS / "sp1-en-ligne.png"))

            step("Léa passe l'app en arrière-plan → « Vu à l'instant » ; elle revient → « En ligne »")
            await lea.evaluate("Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange'))")
            await expect(moi.get_by_test_id("their-presence")).to_have_text("Vu à l'instant", timeout=8000)
            await lea.evaluate("Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange'))")
            await expect(moi.get_by_test_id("their-presence")).to_have_text("En ligne", timeout=8000)

            step("Léa ferme l'app → « Vu à l'instant », puis le temps avance tout seul")
            await cl.close()
            await expect(moi.get_by_test_id("their-presence")).to_have_text("Vu à l'instant", timeout=8000)
            await moi.reload()
            await moi.get_by_test_id("people-btn").click(); await moi.get_by_test_id("open-nous").click()
            await expect(moi.get_by_test_id("their-presence")).to_have_text("Vu à l'instant", timeout=8000)

            step("Recherche : « pharmacie » → la plus proche s'ouvre sur la carte avec ses horaires")
            await moi.locator(".tabs [role=tab]", has_text="Carte").click()
            await moi.get_by_role("button", name="Rechercher un lieu autour de moi").click()
            box = moi.get_by_role("searchbox", name="Rechercher un lieu autour de moi")
            await expect(box).to_be_focused()
            await expect(moi.locator(".msquick .chip", has_text="Pharmacie")).to_be_visible()
            await moi.screenshot(path=str(SHOTS / "sp2-recherche.png"))
            await box.fill("pharmacie")
            await box.press("Enter")
            card = moi.locator(".placecard")
            await expect(card).to_contain_text("Pharmacie Ledra", timeout=8000)
            await expect(card.get_by_test_id("hours")).to_contain_text("Ouvert · ferme à 23 h 59")
            srch = [x for x in seen if x[1].get("rankPreference") == "DISTANCE"]
            assert len(srch) == 1 and srch[0][2] == "CLE-TEST" and srch[0][1]["textQuery"] == "pharmacie", srch
            await card.get_by_test_id("hours").click()
            await expect(card.locator(".hweek li")).to_have_count(7)
            await expect(card.locator(".hweek li.today")).to_have_count(1)
            await expect(moi.locator(".msearch.pill")).to_contain_text("3 résultats")
            # only the results on the map while the search is open: the usual places step aside
            mapel = moi.locator(".mapview .map")
            await expect(mapel).to_have_attribute("data-found", "3")
            await expect(mapel).to_have_attribute("data-places-on", "0")
            await expect(mapel).to_have_attribute("data-places", "0", timeout=10000)
            await moi.screenshot(path=str(SHOTS / "sp3-plus-proche.png"))
            assert "CLE-TEST" not in await moi.content()

            step("Les autres résultats, du plus proche au plus loin, avec ouvert / fermé")
            await moi.locator(".mspill").click()
            items = moi.locator(".msres li")
            await expect(items).to_have_count(3)
            names = [await items.nth(i).locator("b").inner_text() for i in range(3)]
            assert names == ["Pharmacie Ledra", "Pharmacie Nuit", "Pharmacie du Port"], names
            await expect(items.nth(0)).to_contain_text("La plus proche")
            await expect(items.nth(1).locator(".msopen")).to_have_class(re.compile("closed"))
            await expect(items.nth(1).locator(".msopen")).to_contain_text("Fermé · ouvre")
            await moi.screenshot(path=str(SHOTS / "sp4-liste.png"))
            await items.nth(2).locator("button").click()
            await expect(card).to_contain_text("Pharmacie du Port")
            await expect(card.get_by_role("button", name=re.compile("Mission ici"))).to_be_visible()

            step("Commander en livraison : choix de l'appli (Chypre : Wolt, Bolt Food, Foody), puis toujours la même")
            await moi.context.route(re.compile(r"wolt\.com|apps\.apple\.com|ubereats\.com"), lambda r: r.fulfill(status=200, content_type="text/html", body="<p>ok</p>"))
            order = card.locator(".order")
            await order.get_by_role("button", name="Commander en livraison").click()
            pick = order.get_by_role("dialog", name="Commander avec quelle appli ?")
            await expect(pick.locator(".order-app")).to_have_count(3)
            await expect(pick).to_contain_text("Wolt"); await expect(pick).to_contain_text("Bolt Food"); await expect(pick).to_contain_text("Foody")
            await expect(pick).not_to_contain_text("Uber Eats")  # France only
            await moi.screenshot(path=str(SHOTS / "sp5-commander.png"))
            async with moi.context.expect_page() as pg:
                await pick.locator(".order-app", has_text="Wolt").click()
            wolt = await pg.value
            assert wolt.url.startswith("https://wolt.com/fr/cyp/nicosia/search?q=Pharmacie"), wolt.url
            await wolt.close()
            await expect(order.get_by_role("button", name="Commander sur Wolt")).to_be_visible()  # remembered
            async with moi.context.expect_page() as pg:
                await order.get_by_role("button", name="Commander sur Wolt").click()  # straight away now
            wolt = await pg.value; assert "wolt.com" in wolt.url; await wolt.close()
            # an app without a link to the shop: its App Store page opens and the name is copied to paste
            await order.get_by_role("button", name="changer d'appli").click()
            async with moi.context.expect_page() as pg:
                await order.locator(".order-app", has_text="Foody").click()
            fd = await pg.value; assert fd.url.startswith("https://apps.apple.com/app/id1071407834"), fd.url; await fd.close()
            await expect(moi.locator(".toast", has_text="Foody s'ouvre")).to_contain_text("Pharmacie")  # copied, or "cherche … dans l'appli" if the phone refuses

            step("⭐ Enregistrer un lieu trouvé dans mes lieux")
            await card.get_by_role("button", name="Enregistrer dans mes lieux").click()
            await expect(moi.locator(".toast", has_text="Ajouté à mes lieux")).to_be_visible()
            await expect(card.get_by_role("button", name="Dans mes lieux")).to_be_disabled()
            await expect(moi.get_by_role("button", name="Mon lieu : Pharmacie du Port")).to_be_visible()

            step("Recherche rapide par bouton, puis fermer la recherche ferme le lieu trouvé")
            await moi.get_by_role("button", name="Fermer la recherche").click()
            await expect(moi.locator(".msearch")).to_have_count(0)
            await expect(card).to_have_count(0)
            await expect(moi.locator(".searchpill")).to_be_visible()
            # closed: every usual place comes back
            await expect(mapel).to_have_attribute("data-found", "0")
            await expect(mapel).to_have_attribute("data-places-on", "1")
            await moi.get_by_role("button", name="Rechercher un lieu autour de moi").click()
            await expect(moi.locator(".msquick.mine .chip", has_text="Pharmacie du Port")).to_be_visible()  # my places come first
            await moi.locator(".msquick:not(.mine) .chip", has_text="Pharmacie").click()
            await expect(card).to_contain_text("Pharmacie Ledra", timeout=8000)

            assert not errors, errors
            ok = True
            print("search_presence OK")
    finally:
        srv.terminate(); g.shutdown()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
