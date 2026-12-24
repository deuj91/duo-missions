"""Chat between the two phones: unread badge, toast, live messages both ways, "vu", quick replies, history, notification link.
Run after `npm run build`:  python3 test/chat.py   (SHOTS=dir for screenshots)"""
import asyncio, json, os, re, subprocess, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL, GPORT = 3992, "http://localhost:3992", 3993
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

            step("Moi ouvre le chat : vide, avec l'état de Léa")
            await moi.get_by_role("button", name=re.compile("^Messages")).click()
            await moi.get_by_role("dialog", name="Discussions").get_by_test_id("conv").filter(has_text="Léa (test)").click()
            dlg = moi.get_by_role("dialog", name="Messages avec Léa (test)")
            await expect(dlg).to_be_visible()
            await expect(dlg).to_contain_text("Pas encore de message")
            await expect(dlg.locator(".chat-who small")).to_have_text("En ligne", timeout=8000)

            step("Moi écrit ; Léa a un toast et un badge 1, sans recharger")
            box = dlg.get_by_role("textbox", name="Message à Léa (test)")
            await box.fill("Tu rentres à quelle heure ? 😘")
            await dlg.get_by_role("button", name="Envoyer", exact=True).click()
            await expect(dlg.get_by_test_id("msg-me")).to_have_count(1)
            await expect(dlg.get_by_test_id("msg-me")).not_to_have_class(re.compile("pending"))
            await toast(lea, "Moi 💬", "Tu rentres à quelle heure")
            await expect(lea.get_by_test_id("chat-unread")).to_have_text("1")
            assert await dlg.locator(".chat-quick").count() == 0  # quick replies removed
            await box.fill("J'arrive !")
            await dlg.get_by_role("button", name="Envoyer", exact=True).click()
            await expect(lea.get_by_test_id("chat-unread")).to_have_text("2", timeout=8000)
            # the alert dot on the centre "Proches" button: its number is shown, readable (it was blank on iPhone)
            dot = lea.get_by_test_id("people-btn").locator(".badge")
            await expect(dot).to_have_text("2")
            fs = await dot.evaluate("e => parseFloat(getComputedStyle(e).fontSize)")
            assert fs >= 10, fs
            box = await dot.bounding_box(); assert box["width"] >= 18 and box["height"] >= 18, box
            await expect(lea.get_by_test_id("people-btn").locator("small")).to_be_hidden()  # no second dot on top of it

            step("Léa ouvre : les messages sont là, le badge disparaît, Moi voit « Vu »")
            await lea.get_by_role("button", name=re.compile("^Messages, 2 non lus")).click()
            lh = lea.get_by_role("dialog", name="Discussions")
            await expect(lh.get_by_test_id("conv").first.locator(".badge")).to_have_text("2")
            await lh.get_by_test_id("conv").filter(has_text="Moi").click()
            dl = lea.get_by_role("dialog", name="Messages avec Moi")
            await expect(dl.get_by_test_id("msg-them")).to_have_count(2)
            await expect(dl.get_by_test_id("msg-them").first).to_contain_text("Tu rentres à quelle heure ? 😘")
            await expect(dl).to_contain_text("Aujourd'hui")
            await expect(moi.get_by_test_id("seen")).to_be_visible(timeout=8000)

            step("Léa répond (sur téléphone, Entrée = retour à la ligne) : arrive en direct chez Moi, chat ouvert, sans toast")
            n = len(await moi.evaluate("window.__toasts"))
            await dl.get_by_role("textbox").fill("Vers 19 h, tu prends du pain ?")
            await dl.get_by_role("textbox").press("Enter")
            await expect(dl.get_by_test_id("msg-me")).to_have_count(0)
            await dl.get_by_role("textbox").press("Backspace")
            await dl.get_by_role("button", name="Envoyer", exact=True).click()
            await expect(dlg.get_by_test_id("msg-them")).to_contain_text("Vers 19 h", timeout=8000)
            await moi.wait_for_timeout(400)
            assert not any("💬" in t for t in (await moi.evaluate("window.__toasts"))[n:]), "pas de toast quand le chat est ouvert"
            await expect(moi.get_by_test_id("chat-unread")).to_have_count(0)
            await moi.screenshot(path=str(SHOTS / "ch1-moi.png"))
            await lea.screenshot(path=str(SHOTS / "ch2-lea.png"))

            step("Fermer, rouvrir : l'historique est gardé ; un lien de notification rouvre le chat")
            await dlg.get_by_role("button", name="Retour aux discussions").click()
            await expect(dlg).to_have_count(0)
            await moi.get_by_role("button", name="Fermer les discussions").click()
            await expect(moi.get_by_role("dialog", name="Discussions")).to_have_count(0)
            conv = await moi.evaluate("JSON.parse(localStorage.getItem('dm_state')).circle.convs[0].id")
            await moi.goto(f"{URL}/?chat=1&conv={conv}")
            await expect(moi.get_by_role("dialog", name="Messages avec Léa (test)").locator(".msg")).to_have_count(3, timeout=10000)
            assert moi.url.rstrip("/") == URL

            step("Recherche dans la discussion : « pain » trouve le message de Léa, le toucher l'y amène")
            dm = moi.get_by_role("dialog", name="Messages avec Léa (test)")
            await dm.get_by_role("button", name="Rechercher dans la discussion").click()
            await dm.get_by_role("searchbox", name="Chercher dans les messages").fill("PAIN")
            res = dm.get_by_test_id("find-results")
            await expect(res.locator("li button")).to_have_count(1)
            await expect(res.locator("mark")).to_have_text("pain")
            await res.locator("li button").click()
            await expect(dm.locator(".chat-row-wrap.marked")).to_contain_text("tu prends du pain")
            await dm.get_by_role("button", name="Rechercher dans la discussion").click()
            await dm.get_by_role("searchbox").fill("zzzz")
            await expect(res).to_contain_text("Aucun message")
            await dm.get_by_role("button", name="Rechercher dans la discussion").click()

            step("Hors connexion : le message attend sur le téléphone, part tout seul au retour du réseau, une seule fois")
            await cm.set_offline(True)
            await dm.get_by_role("textbox").fill("Écrit dans le métro 🚇")
            await dm.get_by_role("button", name="Envoyer", exact=True).click()
            await expect(dm.get_by_test_id("queued")).to_have_text(re.compile("Partira avec le réseau"))
            assert len(await moi.evaluate("JSON.parse(localStorage.getItem('loove_outbox'))")) == 1
            await moi.wait_for_timeout(500)
            await expect(dl.locator(".msg", has_text="Écrit dans le métro")).to_have_count(0)
            await cm.set_offline(False)
            await moi.evaluate("window.dispatchEvent(new Event('online'))")
            await expect(dl.locator(".msg", has_text="Écrit dans le métro")).to_have_count(1, timeout=12000)
            await expect(dm.get_by_test_id("queued")).to_have_count(0)
            await expect(dm.locator(".msg", has_text="Écrit dans le métro")).to_have_count(1)
            assert await moi.evaluate("JSON.parse(localStorage.getItem('loove_outbox') || '[]').length") == 0
            await moi.wait_for_timeout(800)
            await expect(dl.locator(".msg", has_text="Écrit dans le métro")).to_have_count(1)
            errors[:] = [e for e in errors if "ERR_INTERNET_DISCONNECTED" not in e and "EventSource" not in e]

            assert not errors, errors
            ok = True
            print("chat OK")
    finally:
        srv.terminate(); g.shutdown()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
