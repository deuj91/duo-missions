"""The first minute of someone new: sign-up in two steps, who with, position, notifications, then a map that says what to do.
Run after `npm run build`:  python3 test/welcome.py"""
import asyncio, os, re, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3996, "http://localhost:3996"
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1"
errors = []
def step(t): print("•", t)
async def signup(p, name, mail, shot=None):
    await p.fill("#name", name); await p.select_option("#birth", "14"); await p.get_by_label("Mois de naissance").select_option("6"); await p.select_option("#birth-year", "1994")
    await expect(p.locator("#email")).to_have_count(0)
    await p.get_by_role("button", name="Continuer").click()
    await p.fill("#email", mail); await p.fill("#pw", "motdepasse1")
    if shot: await p.screenshot(path=str(SHOTS / shot))
    await p.get_by_role("button", name="Créer mon compte").click()

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": ""}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
        except Exception: time.sleep(0.2)
    time.sleep(18)  # a fresh test database imports its pictures
    ok = False
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw); expect.set_options(timeout=20000)
            async def phone(**o):
                ctx = await br.new_context(viewport={"width": 390, "height": 760}, is_mobile=True, has_touch=True, locale="fr-FR", timezone_id="Asia/Nicosia", geolocation={"latitude": 35.17, "longitude": 33.36}, user_agent=IPHONE, **o)
                await mock_ofm(ctx); await ctx.add_init_script("localStorage.removeItem('loove_test_nowelcome'); localStorage.setItem('loove_test_nogift','1'); if(!window.__geo){window.__geo=0; const g=navigator.geolocation, w=g.watchPosition.bind(g); g.watchPosition=(...a)=>{window.__geo++; return w(...a)}}; if (!window.__q) { window.__q=1; const P=navigator.permissions, q=P.query.bind(P); P.query=async d=>d.name==='geolocation'&&!localStorage.__asked?{state:'prompt'}:q(d) } ; delete window.PushManager;")
                await ctx.route(re.compile(r"nominatim|commons\.wikimedia|overpass"), lambda r: r.fulfill(json={}))
                p = await ctx.new_page(); p.set_default_timeout(20000); p.on("pageerror", lambda e: errors.append(str(e))); return p
            a = await phone(permissions=["geolocation"])
            await a.goto(URL); await a.screenshot(path=str(SHOTS / "w1.png"))
            await signup(a, "Nina", "nina@x.fr", "w2.png"); step("inscription en deux étapes")
            w = a.get_by_test_id("welcome")
            await expect(w).to_have_attribute("data-step", "people"); await a.wait_for_timeout(600); await a.screenshot(path=str(SHOTS / "w3.png"))
            assert await a.evaluate("window.__geo") == 0, "la position est demandée avant l'explication"
            await a.get_by_test_id("wl-friend").click()
            wa = w.locator("[data-net=wa]"); await expect(wa).to_have_attribute("href", re.compile(r"wa\.me/\?text=.*%2Fi%2F[A-Z0-9]{6,}"))
            await a.wait_for_timeout(300); await a.screenshot(path=str(SHOTS / "w4.png"))
            link = re.search(r"%2Fi%2F([A-Z0-9]+)", await wa.get_attribute("href")).group(1)
            await w.get_by_role("button", name="Changer de personne").click(); await a.get_by_test_id("wl-love").click()
            await expect(wa).to_have_attribute("href", re.compile(r"%3Fcode%3D[A-Z0-9]{6}")); step("lien d'ami et lien de couple, prêts pour WhatsApp")
            await w.get_by_role("button", name="Plus tard").click()
            await expect(w).to_have_attribute("data-step", "geo"); await a.wait_for_timeout(500); await a.screenshot(path=str(SHOTS / "w5.png"))
            await a.get_by_test_id("wl-geo").click()
            await expect(w).to_have_attribute("data-step", "push"); await expect(w).to_contain_text("Sur l'écran d'accueil"); await a.wait_for_timeout(500); await a.screenshot(path=str(SHOTS / "w6.png"))
            await w.get_by_role("button", name="J'ai compris").click(); await expect(w).to_have_count(0)
            card = a.get_by_test_id("start-card"); await expect(card).to_contain_text("Il manque quelqu'un")
            await a.wait_for_function("window.__geo > 0"); await a.wait_for_timeout(2500); await a.screenshot(path=str(SHOTS / "w7.png"))
            box, bar = await card.bounding_box(), await a.locator(".tabs").bounding_box(); assert box["y"] + box["height"] <= bar["y"], (box, bar)
            step("position expliquée puis demandée ; iPhone : écran d'accueil ; la carte vide invite, au-dessus de la barre")
            await a.get_by_test_id("start-invite").click(); await expect(w).to_have_attribute("data-step", "people"); await w.get_by_role("button", name="Plus tard").click()
            await a.reload(); await expect(a.locator(".tabs")).to_be_visible(); await a.wait_for_timeout(2500); await expect(w).to_have_count(0); step("une seule fois")

            b = await phone()
            await b.goto(f"{URL}/i/{link}"); await expect(b.locator(".invited")).to_contain_text("Nina")
            await signup(b, "Tom", "tom@x.fr")
            await b.get_by_role("button", name="Ajouter Nina").click()
            w = b.get_by_test_id("welcome"); await expect(w).to_have_attribute("data-step", "geo"); step("invité : répond à l'invitation, puis directement la position")
            await w.get_by_role("button", name="Plus tard").click(); await w.get_by_role("button", name="J'ai compris").click()
            card = b.get_by_test_id("start-card"); await expect(card).to_contain_text("Ta première mission pour Nina"); assert await b.evaluate("window.__geo") == 0
            await expect(card).to_contain_text("Activer ma position"); await b.wait_for_timeout(1500); await b.screenshot(path=str(SHOTS / "w8.png"))
            await card.get_by_role("button", name=re.compile("café")).click()
            await expect(b.locator("#mt")).to_have_value(re.compile("café")); step("sa première mission est déjà écrite ; « plus tard » est respecté")
            assert not errors, errors
            ok = True
    finally:
        srv.terminate()
    print("OK" if ok else "ÉCHEC"); return ok
if __name__ == "__main__":
    sys.exit(0 if asyncio.run(main()) else 1)
