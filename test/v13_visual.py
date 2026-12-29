"""(visuel) Balisou v13 dans de vrais navigateurs : la roue du jour (un tour, un vrai lot), les thèmes à débloquer (verrouillés
avec la façon de les gagner), les stickers rares verrouillés, le profil public (pseudo, page publique, QR),
l'assistant de sortie (3 questions → 3 étapes sur une mini-carte → envoyé comme une quête).
Google Places est remplacé par un faux serveur local. Run after `npm run build`:  python3 test/v13.py"""
import asyncio, os, subprocess, time, json, urllib.request, re, tempfile, sys, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from playwright.async_api import async_playwright, expect
from visual_check import CHECK
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL, GPORT = 3979, "http://localhost:3979", 3980
OUT = "/tmp/v13_visual"; os.makedirs(OUT, exist_ok=True)
PNG = bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010806000000" "1f15c4890000000d49444154789c63f8ffff3f0005fe02fea7d6a4c80000000049454e44ae426082")

class FakePlaces(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers["content-length"])))
        q, c = b["textQuery"], b["locationBias"]["circle"]["center"]
        places = [{"id": f"{q}-{i}", "displayName": {"text": f"{q.title()} {['du Port', 'Ledra', 'Makariou'][i]}"}, "location": {"latitude": c["latitude"] + 0.002 * (i + 1), "longitude": c["longitude"] + 0.001 * i},
                   "shortFormattedAddress": f"{i + 3} rue Ledra, Nicosie", "rating": 4.2 + i / 10, "userRatingCount": 200, "priceLevel": "PRICE_LEVEL_MODERATE"} for i in range(3)]
        out = json.dumps({"places": places}).encode()
        self.send_response(200); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(out))); self.end_headers(); self.wfile.write(out)

def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

async def main():
    gs = HTTPServer(("127.0.0.1", GPORT), FakePlaces); threading.Thread(target=gs.serve_forever, daemon=True).start()
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "WEATHER_URL": "off",
           "GOOGLE_PLACES_KEY": "test", "PLACES_BASE": f"http://127.0.0.1:{GPORT}/v1"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = False
    try:
        for _ in range(60):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        a = api("POST", "/api/auth/register", {"email": "d@v13.fr", "name": "Deuj", "password": "motdepasse1", "birthYear": 1994})[1]["token"]
        b = api("POST", "/api/auth/register", {"email": "l@v13.fr", "name": "Lyna", "password": "motdepasse1", "birthYear": 1997})[1]["token"]
        api("POST", "/api/couple/join", {"code": api("POST", "/api/couple", None, a)[1]["code"]}, b)
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox"])
            problems = []
            for lang, tag, tok in (("fr-FR", "fr", a), ("ar", "ar", b)):
                c = await br.new_context(viewport={"width": 375, "height": 740}, device_scale_factor=2, has_touch=True, is_mobile=True, locale=lang,
                                         geolocation={"latitude": 35.17, "longitude": 33.36}, permissions=["geolocation"])
                await mock_ofm(c); await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
                await c.route("https://tile.openstreetmap.org/**", lambda r: r.fulfill(status=200, content_type="image/png", body=PNG))
                p = await c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
                await p.goto(URL); await p.evaluate(f"localStorage.setItem('dm_token', '{tok}')"); await p.goto(URL)
                await expect(p.locator(".tabs")).to_be_visible(timeout=20000)
                async def shot(name, sel):
                    await p.wait_for_timeout(450)
                    await p.screenshot(path=f"{OUT}/{tag}-{name}.png")
                    for x in await p.evaluate(CHECK, sel): problems.append(f"[{tag}] {name}: {x}")
                close = lambda: p.locator(".sheet.on .sheet-h button, .sheet.on button.x").first.click()
                await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click(); await p.wait_for_timeout(600)
                await p.get_by_test_id("wheel-row").scroll_into_view_if_needed()
                await shot("1-nous", ".souv-row")
                await p.get_by_test_id("wheel-row").click(); await expect(p.get_by_test_id("wheel")).to_be_visible()
                await shot("2-roue", ".sheet.on")
                await p.get_by_test_id("wheel-spin").click(); await expect(p.get_by_test_id("wheel-prize")).to_be_visible(timeout=8000)
                await shot("3-roue-lot", ".sheet.on")
                await close()
                await p.get_by_test_id("personalize-row").click(); await p.get_by_test_id("themes-row").click(); await expect(p.get_by_test_id("themes").locator(".th-item").first).to_be_visible()
                await shot("4-themes", ".sheet.on")
                for _ in range(2): await p.locator(".sheet.on button.x").last.click(); await p.wait_for_timeout(300)  # « Mes thèmes », then « Personnaliser »
                await p.get_by_test_id("profile-row").click(); await expect(p.locator("#pub-handle")).to_be_visible()
                await p.locator("#pub-handle").fill(f"deuj.{tag}"); await p.get_by_test_id("pub-save").click()
                await expect(p.get_by_test_id("pub-toggle")).to_be_enabled(); await p.get_by_test_id("pub-toggle").check()
                await expect(p.get_by_test_id("pub-link")).to_be_visible()
                await shot("5-profil", ".sheet.on")
                await close()
                await p.get_by_test_id("plan-btn").click(); pl = p.get_by_test_id("planner")
                await shot("6-sortie", "[data-testid=planner]")
                await pl.get_by_test_id("plan-go").click(); await expect(pl.get_by_test_id("plan-steps").locator("li")).to_have_count(3, timeout=10000)
                await shot("7-sortie-plan", "[data-testid=planner]")
                await pl.get_by_role("button", name=re.compile(".")).first.click()
                pg = await c.new_page(); await pg.goto(f"{URL}/u/deuj.{tag}"); await pg.wait_for_timeout(300)
                await pg.screenshot(path=f"{OUT}/{tag}-8-page-publique.png")
                for x in await pg.evaluate(CHECK, "main"): problems.append(f"[{tag}] page publique: {x}")
                await p.locator(".tabs .nav-collection").click()
                await expect(p.locator(".col-h")).to_be_visible(timeout=8000); await p.wait_for_timeout(1200)
                if await p.get_by_test_id("reveal").count():
                    await p.wait_for_timeout(800)
                    await shot("9-nouvelle-piece", ".pc-rev-in")
                    while await p.get_by_test_id("reveal").count(): await p.get_by_test_id("reveal-next").click(); await p.wait_for_timeout(200)
                await p.wait_for_timeout(500)
                await shot("10-collection", ".collection, .tabs")
                await p.get_by_test_id("collection").locator(".pc").nth(9).click()
                await p.wait_for_timeout(1200)
                await shot("11-piece", ".pc-sheet-in")
                await p.get_by_test_id("piece-sheet").get_by_role("button").last.click()
                assert not errs, errs
                print(f"• {tag} : 11 états photographiés")
                await c.close()
            for x in problems: print("  ✗", x)
            ok = not problems
            await br.close()
    finally:
        srv.terminate(); gs.shutdown()
    print("OK v13_visual" if ok else "ÉCHEC v13_visual")
    sys.exit(0 if ok else 1)

asyncio.run(main())
