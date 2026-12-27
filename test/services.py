"""Services: Moi passes by a café, offers Léa a coffee (menu from Google shown), she answers with her order, he marks it bought.
Was: map search (nearest pharmacy opens at once, others in a list), Google opening hours on the place card,
and live presence ("En ligne" / "Vu à l'instant") between the two phones.
Run after `npm run build`:  python3 test/search_presence.py   (SHOTS=dir for screenshots)"""
import asyncio, json, os, re, subprocess, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL, GPORT = 3990, "http://localhost:3990", 3991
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
            body = {"places": [P("cafe", "Café Nikis", 35.1765, 33.3606, ALL_DAY, "cafe")]}
        else:
            menu = "servesCoffee" in (self.headers.get("X-Goog-FieldMask") or "")
            body = {"places": [{"id": "cafe", "displayName": {"text": q["textQuery"]}, "utcOffsetMinutes": 120, "regularOpeningHours": {"periods": ALL_DAY, "weekdayDescriptions": WEEK},
                                **({"servesCoffee": True, "servesDessert": True, "servesBreakfast": True, "takeout": True, "websiteUri": "https://nikis.example/carte", "priceLevel": "PRICE_LEVEL_INEXPENSIVE"} if menu else {})}]}
        b = json.dumps(body).encode()
        self.send_response(200); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass

def step(t): print("•", t)

async def toast(page, *subs, timeout=8000):
    """a toast with all these words was shown (even briefly)"""
    end = time.time() + timeout / 1000
    while time.time() < end:
        if any(all(x in t for x in subs) for t in await page.evaluate("window.__toasts || []")): return
        await page.wait_for_timeout(150)
    raise AssertionError(f"pas de toast {subs}: {await page.evaluate('window.__toasts || []')}")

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
                await p.add_init_script("""window.__toasts = []; new MutationObserver(() => document.querySelectorAll('.toast').forEach(t => window.__toasts.includes(t.innerText) || window.__toasts.push(t.innerText))).observe(document, {subtree: true, childList: true, characterData: true})""")
                return ctx, p
            cm, moi = await phone(MOI, "moi")
            cl, lea = await phone(LEA, "léa")
            await moi.goto(f"{URL}/demo?key=k"); await lea.goto(f"{URL}/demo?key=k&as=lea")
            await expect(moi.locator(".tabs")).to_be_visible(); await expect(lea.locator(".tabs")).to_be_visible()

            step("Moi trouve un café : sa fiche montre ce qu'on y sert (Google) et la carte en ligne")
            await moi.get_by_role("button", name="Rechercher un lieu autour de moi").click()
            await moi.locator(".msquick .chip", has_text="Café").click()
            card = moi.locator(".placecard")
            await expect(card).to_contain_text("Café Nikis", timeout=8000)
            menu = card.get_by_test_id("menu")
            await expect(menu).to_contain_text("Cafés"); await expect(menu).to_contain_text("Desserts"); await expect(menu).to_contain_text("À emporter")
            await expect(menu).to_contain_text("€")
            await menu.get_by_role("button", name="Voir la carte du lieu ↗").click()
            await expect(menu.locator("a[href*='nikis.example']").first).to_be_visible()
            await moi.screenshot(path=str(SHOTS / "sv1-menu.png"))

            step("« Je passe ici : je lui prends quelque chose ? » → choix tirés du menu")
            await card.get_by_role("button", name=re.compile("je lui prends quelque chose")).click()
            await expect(card.locator(".opicks .chip")).to_have_count(3)  # café, petit-déj, dessert
            await card.get_by_role("radio", name="Un café ☕").click()
            await card.get_by_label("Petit mot").fill("J'y suis dans 10 min")
            await moi.screenshot(path=str(SHOTS / "sv2-proposer.png"))
            await card.get_by_role("button", name="Proposer à Léa (test)").click()
            await toast(moi, "Proposition envoyée")

            step("Léa reçoit la proposition tout de suite, avec le menu, et répond avec sa commande")
            prompt = lea.get_by_test_id("offer-prompt")
            await expect(prompt).to_be_visible(timeout=8000)
            await expect(prompt).to_contain_text("Café Nikis"); await expect(prompt).to_contain_text("Un café ☕"); await expect(prompt).to_contain_text("J'y suis dans 10 min")
            await expect(prompt.get_by_test_id("menu")).to_contain_text("Desserts")
            await lea.screenshot(path=str(SHOTS / "sv3-reponse.png"))
            await prompt.get_by_label("Ta commande").fill("Un latte vanille 🥰")
            await prompt.get_by_role("button", name="Oui stp 🥰").click()
            await expect(prompt).to_have_count(0)

            step("Moi : « Léa dit oui » avec la commande ; il marque « acheté » → Léa est prévenue")
            await toast(moi, "dit oui", "latte vanille")
            await moi.get_by_test_id("people-btn").click(); await moi.get_by_test_id("open-nous").click()
            offer = moi.get_by_test_id("offer").first
            await expect(offer).to_contain_text("latte vanille")
            await offer.get_by_role("button", name="C'est acheté ✓").click()
            await expect(offer).to_contain_text("Acheté ✓")
            await toast(lea, "a ta commande")
            await moi.screenshot(path=str(SHOTS / "sv4-achete.png"))

            step("Sans lieu : Léa propose une glace depuis « Nous », Moi dit non merci")
            await lea.get_by_test_id("people-btn").click(); await lea.get_by_test_id("open-nous").click()
            await lea.get_by_role("button", name=re.compile("Je sors")).click()
            await lea.get_by_label("Autre chose à proposer").fill("Une glace 🍦")
            await lea.get_by_role("button", name="Proposer à Moi", exact=True).click()
            p2 = moi.get_by_test_id("offer-prompt")
            await expect(p2).to_contain_text("Une glace", timeout=8000)
            await p2.get_by_role("button", name="Non merci").click()
            await toast(lea, "passe son tour")

            assert not errors, errors
            ok = True
            print("services OK")
    finally:
        srv.terminate(); g.shutdown()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
