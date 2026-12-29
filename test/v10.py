"""Balisou v10 dans un vrai navigateur : messages éphémères, guidage GPS dans l'app (sans Waze), fêtes du monde sur la carte,
pluie / neige selon la météo, et l'app en anglais. Run after `npm run build`:  python3 test/v10.py"""
import asyncio, os, subprocess, time, json, urllib.request, re, tempfile, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from playwright.async_api import async_playwright, expect
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3971, "http://localhost:3971"
def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

# a fake OpenStreetMap router: north 300 m, then right
START, END = (35.1700, 33.3600), (35.1727, 33.3640)
class Router(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        body = {"code": "Ok", "routes": [{"distance": 640, "duration": 460, "geometry": {"coordinates": [[33.36, 35.17], [33.36, 35.1727], [33.364, 35.1727]]},
            "legs": [{"steps": [
                {"distance": 300, "duration": 210, "name": "Rue Makarios", "maneuver": {"type": "depart", "location": [33.36, 35.17]}},
                {"distance": 340, "duration": 250, "name": "Avenue Ledra", "maneuver": {"type": "turn", "modifier": "right", "location": [33.36, 35.1727]}},
                {"distance": 0, "duration": 0, "name": "", "maneuver": {"type": "arrive", "location": [33.364, 35.1727]}}]}]}]}
        self.send_response(200); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(json.dumps(body).encode())

async def open_chat(pg):
    await pg.wait_for_timeout(600)
    if not await pg.get_by_test_id("chat").count():
        await pg.locator(".hub").get_by_text("Lyna").first.click()
    await expect(pg.get_by_test_id("chat")).to_be_visible()

async def main():
    router = HTTPServer(("127.0.0.1", 0), Router); threading.Thread(target=router.serve_forever, daemon=True).start()
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "DEMO_KEY": "k",
           "ROUTER_URL": f"http://127.0.0.1:{router.server_port}", "WEATHER_URL": "off"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = False
    try:
        for _ in range(60):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        a = api("POST", "/api/auth/register", {"birthYear": 1994, "email": "va@v.fr", "name": "Deuj", "password": "motdepasse1"})[1]["token"]
        b = api("POST", "/api/auth/register", {"birthYear": 1994, "email": "vb@v.fr", "name": "Lyna", "password": "motdepasse1"})[1]["token"]
        api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, a)[1]["code"]}, b)
        ib = api("GET", "/api/state", None, b)[1]["me"]["id"]
        async with async_playwright() as p:
            br = await p.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
            c = await br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale="fr-FR",
                                     geolocation={"latitude": START[0], "longitude": START[1], "accuracy": 8}, permissions=["geolocation"])
            await mock_ofm(c)
            await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1'); window.__spoken = []; if (window.speechSynthesis) speechSynthesis.speak = u => window.__spoken.push(u.text);")
            pg = await c.new_page(); errors = []
            pg.on("pageerror", lambda e: errors.append(str(e)))
            await pg.goto(URL); await pg.evaluate(f"localStorage.setItem('dm_token', '{a}')"); await pg.goto(URL)
            await expect(pg.locator(".tabs")).to_be_visible(timeout=15000)

            print("• Messages éphémères : 24 h choisi, visible chez l'autre, le message porte sa date de fin")
            await pg.get_by_role("button", name=re.compile("^Messages")).first.click()
            await open_chat(pg)
            await pg.get_by_test_id("ttl-btn").click()
            await pg.get_by_test_id("ttl-menu").get_by_role("radio", name="24 heures").click()
            await expect(pg.get_by_test_id("ttl-note")).to_contain_text("24 heures")
            await pg.get_by_role("textbox", name=re.compile("^Message à")).fill("Ce soir 20h ?")
            await pg.locator(".chat-send").click()
            await expect(pg.locator(".b-text").filter(has_text="Ce soir 20h ?").first).to_be_visible()
            conv = api("GET", "/api/state", None, b)  # Lyna's side
            convid = "dm:" + ":".join(sorted([ib, api("GET", "/api/state", None, a)[1]["me"]["id"]]))
            got = api("GET", f"/api/messages?conv={urllib.parse.quote(convid)}", None, b)[1]
            assert got["ttl"] == 24, got
            assert got["messages"][-1].get("expiresAt"), got["messages"][-1]
            await pg.keyboard.press("Escape")
            await expect(pg.get_by_test_id("chat")).to_have_count(0)
            await pg.keyboard.press("Escape")

            print("• Guidage dans l'app : la route, la prochaine consigne, la voix, l'arrivée")
            await pg.evaluate("window.dispatchEvent(new CustomEvent('dm-navigate', { detail: { lat: %f, lng: %f, name: 'Chez Lyna' } }))" % END)
            navi = pg.get_by_test_id("navi")
            await expect(navi).to_be_visible()
            await expect(pg.get_by_test_id("navi-turn")).to_contain_text("Tourne à droite sur Avenue Ledra", timeout=8000)
            await expect(pg.get_by_test_id("navi-dist")).to_contain_text("m")
            await expect(pg.get_by_test_id("navi-eta")).to_have_text(re.compile(r"^\d\d:\d\d$"))
            await expect(pg.locator(".map[data-route=nav], [data-route=nav]").first).to_be_attached()
            await pg.wait_for_timeout(1200)
            await pg.screenshot(path="/tmp/v10nav.png")
            spoken = await pg.evaluate("window.__spoken")
            assert any("C'est parti" in s for s in spoken), spoken
            # walking up to the turn: the instruction is said
            await c.set_geolocation({"latitude": 35.1726, "longitude": 33.3600, "accuracy": 8})
            await pg.wait_for_timeout(1500)
            spoken = await pg.evaluate("window.__spoken")
            assert any("Tourne à droite" in s for s in spoken), spoken
            # arriving
            await c.set_geolocation({"latitude": END[0], "longitude": END[1], "accuracy": 8})
            await expect(navi).to_contain_text("Tu es arrivé·e", timeout=8000)
            await pg.get_by_test_id("navi-stop").click()
            await expect(navi).to_have_count(0)
            await expect(pg.locator("[data-route=nav]")).to_have_count(0)

            print("• Fêtes du monde : Octobre rose met la carte en rose, Pâques fait tomber des chocolats")
            await pg.evaluate("localStorage.setItem('loove_fete_force', 'rose')"); await pg.reload()
            await expect(pg.locator(".tabs")).to_be_visible(timeout=15000)
            tint = await pg.evaluate("getComputedStyle(document.querySelector('.map-tint')).backgroundColor")
            assert tint in ("rgb(255, 95, 174)",), tint
            assert float(await pg.evaluate("getComputedStyle(document.querySelector('.map-tint')).opacity")) > 0.2
            await expect(pg.get_by_test_id("fete-fx")).to_have_class(re.compile("rose"))
            await pg.evaluate("localStorage.setItem('loove_fete_force', 'paques')"); await pg.reload()
            await expect(pg.get_by_test_id("fete-fx")).to_contain_text("🍫", timeout=15000)

            print("• Météo : il pleut ici → de la pluie sur la carte, il neige → de la neige, et ça se coupe")
            await pg.evaluate("localStorage.setItem('loove_wx_force', 'rain')"); await pg.reload()
            await expect(pg.get_by_test_id("map-wx")).to_have_class(re.compile("rain"), timeout=15000)
            await expect(pg.get_by_text("🌧️ Il pleut ici")).to_be_visible()
            await pg.evaluate("localStorage.setItem('loove_wx_force', 'snow')"); await pg.reload()
            await expect(pg.get_by_test_id("map-wx")).to_have_class(re.compile("snow"), timeout=15000)
            await pg.evaluate("localStorage.setItem('loove_wx', 'off')"); await pg.reload()
            await expect(pg.locator(".tabs")).to_be_visible(timeout=15000)
            await expect(pg.get_by_test_id("map-wx")).to_have_count(0)

            print("• English : the app speaks English on a phone that isn't in French")
            await pg.evaluate("localStorage.setItem('loove_lang', 'en'); localStorage.removeItem('loove_fete_force')"); await pg.reload()
            await expect(pg.locator(".tabs")).to_be_visible(timeout=15000)
            await pg.wait_for_timeout(800)
            html = await pg.evaluate("document.documentElement.lang")
            assert html == "en", html
            await pg.get_by_role("button", name=re.compile("^Messages")).first.click()
            await open_chat(pg)
            await expect(pg.get_by_test_id("ttl-note")).to_contain_text("Disappearing messages")
            await expect(pg.locator(".b-text").filter(has_text="Ce soir 20h ?").first).to_be_visible()  # what people write stays as is
            st, er = api("PUT", "/api/messages/ttl", {"conv": convid, "hours": 3}, a)
            assert st == 400
            fr_left = await pg.evaluate("""() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const out = [];
              for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.nodeValue.trim(); if (/\\b(Messages éphémères|Rechercher|Annuler|Envoyer)\\b/.test(t) && !n.parentElement.closest('.b-text,.msg')) out.push(t); } return out; }""")
            assert not fr_left, fr_left

            assert not errors, errors
            ok = True
            await br.close()
    finally:
        srv.terminate(); router.shutdown()
    print("OK v10" if ok else "ÉCHEC")

if __name__ == "__main__":
    import urllib.parse
    asyncio.run(main())
