"""Achat de pièces dans la boutique (faux Stripe) : offres, case de consentement, page de paiement, retour dans l'app → pièces créditées.
Run after `npm run build`:  python3 test/coins.py"""
import asyncio, os, subprocess, time, json, urllib.request, tempfile, sys, threading, re
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from visual_check import CHECK
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL, SPORT = 3997, "http://localhost:3997", 3998
SESS = {}
class Stripe(BaseHTTPRequestHandler):
    def _j(self, o, code=200):
        b = json.dumps(o).encode(); self.send_response(code); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        f = parse_qs(self.rfile.read(int(self.headers["content-length"])).decode())
        sid = f"cs_test_{len(SESS) + 1}"; SESS[sid] = {"id": sid, "payment_status": "unpaid", "success": f["success_url"][0]}
        self._j({"id": sid, "url": f"https://checkout.stripe.test/{sid}"})
    def do_GET(self):
        sid = self.path.split("/")[-1]
        self._j(SESS[sid]) if sid in SESS else self._j({}, 404)
    def log_message(self, *a): pass

def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    with urllib.request.urlopen(r) as x: return json.loads(x.read() or b"{}")

async def main():
    st = HTTPServer(("127.0.0.1", SPORT), Stripe); threading.Thread(target=st.serve_forever, daemon=True).start()
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "WEATHER_URL": "off",
           "STRIPE_SECRET_KEY": "sk_test_x", "STRIPE_API": f"http://127.0.0.1:{SPORT}"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = False
    try:
        for _ in range(60):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        a = api("POST", "/api/auth/register", {"email": "c@coins.fr", "name": "Deuj", "password": "motdepasse1", "birthYear": 1994})["token"]
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox"])
            c = await br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale="fr-FR")
            await mock_ofm(c); await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
            async def checkout(route):  # the payment page: the customer pays, then Stripe sends them back
                sid = route.request.url.split("/")[-1]; SESS[sid]["payment_status"] = "paid"
                await route.fulfill(status=302, headers={"location": SESS[sid]["success"].replace("{CHECKOUT_SESSION_ID}", sid)})
            await c.route("https://checkout.stripe.test/**", checkout)
            p = await c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
            await p.goto(URL); await p.evaluate(f"localStorage.setItem('dm_token', '{a}')"); await p.goto(URL)
            await expect(p.locator(".tabs")).to_be_visible(timeout=20000)
            await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click()
            print("• Boutique : 6 offres, la première recharge doublée")
            await p.get_by_test_id("shop-row").click()
            cp = p.get_by_test_id("coin-packs")
            await expect(cp.locator(".cp-pack")).to_have_count(6)
            await expect(cp).to_contain_text("première recharge est doublée")
            before = int(await p.get_by_test_id("coins").inner_text())
            bad = await p.evaluate(CHECK, ".shop"); assert not bad, bad[:6]
            await cp.scroll_into_view_if_needed(); await p.screenshot(path="/tmp/coins.png")
            print("• Sans la case cochée : un message ; avec : la page de paiement, puis le retour avec les pièces")
            await cp.get_by_test_id("pack-p1600").click()
            await expect(p.locator(".toast").last).to_contain_text("Coche la case", timeout=4000)
            await cp.get_by_test_id("coin-consent").check()
            await cp.get_by_test_id("pack-p1600").click()
            await expect(p.locator(".toast").last).to_contain_text("+3200 pièces", timeout=15000)
            assert "paid=" not in p.url
            await expect(p.get_by_test_id("coins")).to_have_text(str(before + 3200), timeout=8000)
            print("• Paiement annulé : rien n'est débité")
            await p.goto(URL + "/?paid=cancel")
            await expect(p.locator(".toast").last).to_contain_text("Paiement annulé", timeout=10000)
            assert not errs, errs
            ok = True
            await br.close()
    finally:
        srv.terminate(); st.shutdown()
    print("OK pièces" if ok else "ÉCHEC pièces")
    sys.exit(0 if ok else 1)

asyncio.run(main())
