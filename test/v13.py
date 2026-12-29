"""Balisou v13 dans de vrais navigateurs : la roue du jour (un tour, un vrai lot), les thèmes à débloquer (verrouillés
avec la façon de les gagner), les stickers rares verrouillés, le profil public (pseudo, page publique, QR),
l'assistant de sortie (3 questions → 3 étapes sur une mini-carte → envoyé comme une quête).
Google Places est remplacé par un faux serveur local. Run after `npm run build`:  python3 test/v13.py"""
import asyncio, os, subprocess, time, json, urllib.request, re, tempfile, sys, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL, GPORT = 3977, "http://localhost:3977", 3978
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
            c = await br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale="fr-FR",
                                     geolocation={"latitude": 35.17, "longitude": 33.36}, permissions=["geolocation"])
            await mock_ofm(c); await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
            await c.route("https://tile.openstreetmap.org/**", lambda r: r.fulfill(status=200, content_type="image/png", body=PNG))
            p = await c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
            await p.goto(URL); await p.evaluate(f"localStorage.setItem('dm_token', '{a}')"); await p.goto(URL)
            await expect(p.locator(".tabs")).to_be_visible(timeout=20000)
            await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click()

            print("• Roue du jour : un tour, un lot réel, pas de deuxième tour")
            await expect(p.get_by_test_id("wheel-row")).to_contain_text("Ton tour t'attend")
            await p.get_by_test_id("wheel-row").click()
            await p.get_by_test_id("wheel-spin").click()
            prize = p.get_by_test_id("wheel-prize")
            await expect(prize).to_be_visible(timeout=8000)
            await expect(p.get_by_test_id("wheel-spin")).to_be_disabled()
            got = api("GET", "/api/wheel", None, a)[1]["today"]
            kind = got["prize"]["kind"]
            print(f"  lot : {kind}")
            if kind == "mission":
                title = got["prize"]["mission"]["title"]
                await p.get_by_test_id("wheel-mission").click()
                await expect(p.locator("#mt")).to_have_value(title[:60], timeout=8000)
                await p.locator(".sheet.on").get_by_role("button", name=re.compile("Fermer")).first.click()
                await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click()
            else:
                await p.locator(".sheet.on").get_by_role("button", name=re.compile("Fermer")).first.click()
            await expect(p.get_by_test_id("wheel-row")).to_contain_text("reviens demain", timeout=8000)

            print("• Thèmes : couleurs, cadres, fonds ; verrouillés avec la façon de les gagner")
            await p.get_by_test_id("personalize-row").click(); await p.get_by_test_id("themes-row").click()
            th = p.get_by_test_id("themes")
            await expect(th.locator(".th-item")).to_have_count(11)
            await expect(th.get_by_test_id("th-accent-emeraude")).to_contain_text("5 missions réussies")
            await th.get_by_test_id("th-frame-fire").click()
            await expect(p.locator(".toast", has_text="Cadre Flamme")).to_be_visible()
            for _ in range(2): await p.locator(".sheet.on button.x").last.click(); await p.wait_for_timeout(300)  # « Mes thèmes », then « Personnaliser »

            print("• Profil public : pseudo, page publique avec le bouton pour m'ajouter, QR code")
            await p.get_by_test_id("profile-row").click()
            pp = p.get_by_test_id("public-profile")
            await pp.locator("#pub-handle").fill("deuj.cy")
            await pp.get_by_test_id("pub-save").click()
            await expect(pp.get_by_test_id("pub-toggle")).to_be_enabled()
            await pp.get_by_test_id("pub-toggle").check()
            await expect(pp.get_by_test_id("pub-link")).to_contain_text("/u/deuj.cy")
            await expect(pp.locator(".qr")).to_be_visible()
            page2 = await c.new_page(); await page2.goto(URL + "/u/deuj.cy")
            await expect(page2.locator("h1")).to_have_text("Deuj")
            await expect(page2.get_by_role("link", name=re.compile("Ajouter Deuj sur Balisou"))).to_have_attribute("href", re.compile(r"^/i/"))
            await page2.close()
            await p.locator(".sheet.on").get_by_role("button", name=re.compile("Fermer")).first.click()

            print("• Stickers rares : verrouillés « Roue » tant qu'ils ne sont pas gagnés")
            await p.get_by_role("button", name=re.compile("^Messages")).first.click()
            await p.wait_for_timeout(500)
            if not await p.get_by_test_id("chat").count(): await p.locator(".hub [data-testid=conv]").first.click()
            chat = p.get_by_test_id("chat")
            await chat.locator(".chat-plus").click(); await chat.locator(".chat-tray button", has_text="Stickers").click()
            stk = chat.get_by_test_id("stickers")
            owned = api("GET", "/api/state", None, a)[1]["me"]["owned"]
            want = 6 - len([o for o in owned if o.startswith("sticker-")])
            await expect(stk.locator("button.rare.locked")).to_have_count(want)
            await stk.locator(".stk-x").click()
            await chat.locator(".chat-back").click(); await p.wait_for_timeout(300)
            if await p.locator(".hub").count(): await p.locator(".hub .xbtn").click()

            print("• Idée de sortie : 3 questions → 3 étapes sur une mini-carte → quête envoyée à Lyna")
            await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click()
            await p.get_by_test_id("plan-btn").click()
            pl = p.get_by_test_id("planner")
            await pl.get_by_role("radio", name="Bouger").click()
            await pl.get_by_role("radio", name="🚶 À pied").click()
            await pl.get_by_role("radio", name="Petit budget").click()
            await pl.get_by_role("button", name="Maintenant").click()
            await pl.get_by_test_id("plan-go").click()
            steps = pl.get_by_test_id("plan-steps").locator("li")
            await expect(steps).to_have_count(3, timeout=10000)
            await expect(steps.first).to_contain_text("Activité")
            await expect(pl.locator(".pm-pin")).to_have_count(3)
            await pl.get_by_test_id("plan-quest").click()
            await expect(p.locator(".toast", has_text="Sortie envoyée à Lyna")).to_be_visible(timeout=8000)
            ms = api("GET", "/api/state", None, b)[1]["missions"]
            assert any(m.get("title", "").startswith("Activité") for m in ms), [m.get("title") for m in ms]

            print("• Musique : un lien Spotify devient un lecteur dans la discussion ; la playlist du duo dans « Nous »")
            await c.route("https://open.spotify.com/**", lambda r: r.fulfill(status=200, content_type="text/html", body="<html><body>lecteur</body></html>"))
            await p.get_by_role("button", name=re.compile("^Messages")).first.click(); await p.wait_for_timeout(500)
            if not await p.get_by_test_id("chat").count(): await p.locator(".hub [data-testid=conv]").first.click()
            chat = p.get_by_test_id("chat")
            await chat.locator(".chat-in textarea").fill("Notre chanson 💕 https://open.spotify.com/intl-fr/track/4uLU6hMCjMI75M1A2tKUQC?si=x")
            await chat.get_by_role("button", name="Envoyer", exact=True).click()
            mu = chat.get_by_test_id("music").last
            await expect(mu).to_contain_text("Morceau Spotify", timeout=8000)
            await mu.get_by_test_id("music-play").click()
            await expect(mu.locator("iframe")).to_have_attribute("src", re.compile(r"^https://open\.spotify\.com/embed/track/4uLU6hMCjMI75M1A2tKUQC"))
            await chat.locator(".chat-back").click(); await p.wait_for_timeout(300)
            if await p.locator(".hub").count(): await p.locator(".hub .xbtn").click()
            await p.get_by_test_id("music-btn").click()
            pl = p.get_by_test_id("playlist")
            await pl.get_by_test_id("music-q").fill("https://youtu.be/dQw4w9WgXcQ")
            await pl.get_by_test_id("music-go").click()
            await expect(pl.get_by_test_id("music-now").locator("iframe")).to_have_attribute("src", re.compile(r"youtube-nocookie\.com/embed/dQw4w9WgXcQ\?autoplay=1"))
            await pl.get_by_test_id("music-share").click()
            await expect(p.locator(".toast").last).to_contain_text("Envoyé", timeout=6000)
            # no YouTube key on this server: a search opens YouTube in a new tab
            await p.context.route("https://www.youtube.com/**", lambda r: r.fulfill(status=200, content_type="text/html", body="<title>YouTube</title>"))
            async with p.context.expect_page() as yt:
                await pl.get_by_role("button", name="Chill").click()
            assert "youtube.com/results?search_query=chill" in (await yt.value).url
            await (await yt.value).close()
            await expect(pl.get_by_test_id("music-out")).to_contain_text("chill music")

            print("• Collection : nouvel onglet, les pièces gagnées se dévoilent une par une, puis la grille et le détail")
            await expect(p.locator(".tabs .nav-collection .badge")).to_be_visible(timeout=10000)
            await p.locator(".tabs .nav-collection").click()
            rv = p.get_by_test_id("reveal")
            await expect(rv).to_be_visible(timeout=10000)
            await expect(rv).to_contain_text("Nouvelle carte")
            for _ in range(12):
                if not await rv.count(): break
                await p.get_by_test_id("reveal-next").click(); await p.wait_for_timeout(250)
            await expect(rv).to_have_count(0)
            col = p.get_by_test_id("collection")
            await expect(col.locator(".pc.have").first).to_be_visible()
            await expect(col.locator(".col-count")).to_contain_text("sur 494")
            await expect(p.locator(".tabs .nav-collection .badge")).to_have_count(0)
            await col.locator(".pc.have").first.click()
            await expect(p.get_by_test_id("piece-sheet")).to_contain_text("Trouvée le")
            await p.get_by_test_id("piece-sheet").get_by_role("button", name="Fermer").click()
            await col.get_by_test_id("bd-chip").filter(has_text="Secrets").click(); await p.wait_for_timeout(900)
            await col.locator(".bd-page.cur .pc.secret").first.click()
            await expect(p.get_by_test_id("piece-sheet")).to_contain_text("Carte secrète")
            await p.get_by_test_id("piece-sheet").get_by_role("button", name="Fermer").click()

            errs = [e for e in errs if "Access is denied for this document" not in e]  # blocked player frames (no network here)
            assert not errs, errs
            ok = True
            await br.close()
    finally:
        srv.terminate(); gs.shutdown()
    print("OK v13" if ok else "ÉCHEC v13")
    sys.exit(0 if ok else 1)

asyncio.run(main())
