"""Place alerts on two phones (demo couple): Léa stays at a bar → Moi gets a notification in the tone he chose,
Léa is told that Moi knows; tapping the alert opens the bar on the map; switched off → nothing.
Run after `npm run build`:  python3 test/place_alert.py   (SHOTS=dir for screenshots)"""
import asyncio, json, os, re, subprocess, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL, OPORT = 3986, "http://localhost:3986", 3987
BAR = {"latitude": 35.17, "longitude": 33.36}
MOI = {"latitude": 35.1760, "longitude": 33.3600}
asked = []
errors = []

class Overpass(BaseHTTPRequestHandler):
    def do_POST(self):
        asked.append(self.rfile.read(int(self.headers.get("content-length", 0))))
        body = json.dumps({"elements": [{"type": "node", "id": 7, "lat": 35.17003, "lon": 33.36002, "tags": {"amenity": "pub", "name": "Le Néon"}}]}).encode()
        self.send_response(200); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass

def step(t): print("•", t)

async def main():
    ov = HTTPServer(("127.0.0.1", OPORT), Overpass); threading.Thread(target=ov.serve_forever, daemon=True).start()
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k",
           "DWELL_MS": "5000", "OVERPASS_URL": f"http://127.0.0.1:{OPORT}/api/interpreter"}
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
                await ctx.route(re.compile(r"nominatim"), lambda r: r.fulfill(json={"display_name": "Nicosie", "address": {"city": "Nicosie"}}))
                await ctx.route(re.compile(r"commons\.wikimedia|overpass|googleapis"), lambda r: r.fulfill(json={}))
                p = await ctx.new_page()
                p.on("pageerror", lambda e: errors.append(f"{who}: {e}"))
                p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(f"{who}: {m.text}"))
                return ctx, p
            cm, moi = await phone(MOI, "moi")
            cl, lea = await phone(BAR, "léa")
            await moi.goto(f"{URL}/demo?key=k"); await lea.goto(f"{URL}/demo?key=k&as=lea")
            await expect(moi.locator(".tabs")).to_be_visible(); await expect(lea.locator(".tabs")).to_be_visible()

            step("Réglages : le réglage d'alerte est actif par défaut (le « ton des alertes » n'est plus proposé)")
            await moi.locator(".gear:not(.chatbtn)").click()
            sheet = moi.locator(".sheet.on")
            await expect(sheet.get_by_text("Le ton des alertes que tu reçois")).to_have_count(0)
            await expect(sheet.get_by_test_id("place-alerts")).to_have_text("Désactiver")
            # an account that had chosen a tone keeps it (set here through the API)
            tok = await moi.evaluate("localStorage.dm_token")
            urllib.request.urlopen(urllib.request.Request(URL + "/api/me", method="PATCH", data=json.dumps({"gender": "m"}).encode(), headers={"content-type": "application/json", "authorization": f"Bearer {tok}"}))
            await moi.screenshot(path=str(SHOTS / "pa1-reglages.png"))
            await moi.keyboard.press("Escape")

            step("Léa partage sa position et reste au bar plus longtemps que le seuil")
            await lea.locator(".gear:not(.chatbtn)").click()
            await lea.locator(".sheet.on .setting", has_text="Partager ma position").get_by_role("button", name="Partager").click()
            await expect(lea.locator(".sheet.on .setting", has_text="Partager ma position").get_by_role("button", name="Arrêter")).to_be_visible()
            await lea.keyboard.press("Escape")
            await moi.evaluate("""window.__toasts = []; new MutationObserver(() => document.querySelectorAll('.toast').forEach(t => window.__toasts.includes(t.innerText) || window.__toasts.push(t.innerText))).observe(document.body, {subtree: true, childList: true, characterData: true})""")
            await lea.evaluate("""window.__toasts = []; new MutationObserver(() => document.querySelectorAll('.toast').forEach(t => window.__toasts.includes(t.innerText) || window.__toasts.push(t.innerText))).observe(document.body, {subtree: true, childList: true, characterData: true})""")
            for _ in range(5):  # the app re-sends its position at each heartbeat; a returning app sends it at once
                await lea.wait_for_timeout(4200)
                await lea.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
                await lea.wait_for_timeout(700)
                if asked: break
            assert asked, "aucune recherche de lieu"
            assert b"around%3A45" in asked[0] or b"around:45" in asked[0], asked[0][:200]

            step("Moi reçoit l'alerte (ton mec), Léa sait qu'il est prévenu")
            t = moi.locator(".toast", has_text="Néon").first
            try: await expect(t).to_be_visible(timeout=8000)
            except Exception:
                print("MOI toasts", await moi.evaluate("window.__toasts"), "LEA", await lea.evaluate("window.__toasts"), len(asked)); raise
            await lea.wait_for_function("window.__toasts.some(x => x.includes('Moi sait que tu es là'))", timeout=8000)
            txt = await t.inner_text()
            assert "Léa" in txt, txt
            tone = subprocess.run(["node", "-e", "import('./shared/placeAlerts.js').then(m => { const out = new Set(); for (let i = 0; i < 40; i++) out.add(m.alertFor('bar', 'm', 'X', 'Y', i).title); console.log([...out].join('\\n')); })"], cwd=ROOT, capture_output=True, text=True).stdout.split("\n")
            assert any(x and txt.startswith(x) for x in tone), (txt, tone)
            print("   ", txt.replace("\n", " | "))
            await moi.screenshot(path=str(SHOTS / "pa2-alerte.png"))

            step("Toucher l'alerte ouvre le bar sur la carte")
            await t.click()
            await expect(moi.locator(".placecard, .place-card, [data-testid=placecard]").first).to_contain_text("Le Néon", timeout=8000)
            await moi.screenshot(path=str(SHOTS / "pa3-carte.png"))

            step("Une seule alerte pour le même séjour")
            n = len(asked)
            for _ in range(2):
                await lea.wait_for_timeout(4200); await lea.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
            await lea.wait_for_timeout(800)
            assert len(asked) == n, "le lieu a été recherché à nouveau"
            assert await moi.locator(".toast", has_text="Néon").count() <= 1

            step("Lien de notification (/?pl=…) ouvre aussi le lieu")
            pl = json.dumps({"name": "Le Néon", "kind": "bar", "lat": 35.17003, "lng": 33.36002})
            await moi.goto(f"{URL}/?pl={urllib.parse.quote(pl)}")
            await expect(moi.locator(".placecard, .place-card, [data-testid=placecard]").first).to_contain_text("Le Néon", timeout=10000)
            assert moi.url.rstrip("/") == URL, moi.url

            step("Léa désactive les alertes")
            await lea.locator(".gear:not(.chatbtn)").click()
            await lea.locator(".sheet.on").get_by_test_id("place-alerts").click()
            await expect(lea.locator(".sheet.on").get_by_test_id("place-alerts")).to_have_text("Activer")
            await expect(lea.locator(".sheet.on")).to_contain_text("Désactivé : personne n'est prévenu")

            assert not errors, errors
            ok = True
            print("place_alert OK")
    finally:
        srv.terminate(); ov.shutdown()
    return ok

import urllib.parse
if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
