"""What the App Store asks for, on a phone: terms at sign-up, a shocking message covered, a message and a story reported,
the admin who deals with it, deleting an account. Run after `npm run build`:  python3 test/store.py"""
import asyncio, json, os, re, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3987, "http://localhost:3987"
errors = []
def step(t): print("•", t)
def call(m, path, body=None, tok=None):
    r = urllib.request.Request(URL + "/api" + path, method=m, data=json.dumps(body).encode() if body is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {tok}"} if tok else {})})
    return json.loads(urllib.request.urlopen(r, timeout=20).read() or "{}")
def reg(mail, name): return call("POST", "/auth/register", {"email": mail, "name": name, "password": "motdepasse1", "birthDate": "1994-06-14", "birthYear": 1994})["token"]
async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "ADMIN_EMAILS": "chef@x.fr", "SUPPORT_EMAIL": "aide@x.fr"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
        except Exception: time.sleep(0.2)
    time.sleep(18)
    ok = False
    try:
        chef, ana, bob = reg("chef@x.fr", "Chef"), reg("ana@x.fr", "Ana"), reg("bob@x.fr", "Bob")
        call("POST", "/friends", {"code": call("GET", "/invite", tok=ana)["code"]}, bob)
        ids = [call("GET", "/state", tok=t)["me"]["id"] for t in (ana, bob)]; conv = "dm:" + ":".join(sorted(ids))
        call("POST", "/messages", {"conv": conv, "body": "Salut Ana"}, bob); call("POST", "/messages", {"conv": conv, "body": "t'es une salope"}, bob)
        call("POST", "/stories", {"kind": "text", "caption": "Ma story du jour", "bg": 2}, bob)
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw); expect.set_options(timeout=20000)
            async def phone(tok=None):
                ctx = await br.new_context(viewport={"width": 390, "height": 760}, is_mobile=True, has_touch=True, locale="fr-FR", timezone_id="Asia/Nicosia", permissions=["geolocation"], geolocation={"latitude": 35.17, "longitude": 33.36})
                await mock_ofm(ctx); await ctx.add_init_script("localStorage.setItem('loove_test_nowelcome','1'); localStorage.setItem('loove_test_nogift','1')")
                await ctx.route(re.compile(r"nominatim|commons\.wikimedia|overpass"), lambda r: r.fulfill(json={}))
                p = await ctx.new_page(); p.set_default_timeout(20000); p.on("pageerror", lambda e: errors.append(str(e)))
                await p.goto(URL + (f"/#login={tok}" if tok else "")); return p
            z = await phone(); legal = z.locator(".gate-legal"); await expect(legal).to_contain_text("En continuant, tu acceptes")
            await legal.scroll_into_view_if_needed(); await z.screenshot(path=str(SHOTS / "st1.png"))
            await z.goto(URL + "/conditions"); await expect(z.locator("body")).to_contain_text("Tolérance zéro"); await z.screenshot(path=str(SHOTS / "st2.png")); step("conditions acceptées à l'inscription, page lisible")
            a = await phone(ana); await expect(a.locator(".tabs")).to_be_visible(); await a.wait_for_timeout(2500)
            await a.evaluate("c => window.dispatchEvent(new CustomEvent('dm-chat', { detail: { conv: c } }))", conv)
            cov = a.get_by_test_id("msg-covered"); await expect(cov).to_have_count(1); assert await a.get_by_text("salope").count() == 0
            await a.wait_for_timeout(500); await a.screenshot(path=str(SHOTS / "st3.png")); await cov.click(); await expect(a.locator(".b-text", has_text="salope")).to_be_visible(); step("message choquant masqué, lisible d'un toucher")
            await a.locator("[data-testid=msg-them]", has_text="salope").dispatch_event("contextmenu")
            m = a.locator("[data-testid=msg-them]", has_text="salope"); b = await m.bounding_box()
            await a.mouse.move(b["x"] + 20, b["y"] + 15); await a.mouse.down(); await a.wait_for_timeout(600); await a.mouse.up()
            await a.locator(".rb-report").click(); await a.get_by_role("radio", name="Harcèlement").click(); await expect(a.locator(".confirm")).to_contain_text("sous 24 heures"); await a.screenshot(path=str(SHOTS / "st4.png"))
            await a.locator(".confirm .check input").uncheck(); await a.get_by_role("button", name="Signaler", exact=True).last.click(); await expect(a.locator(".confirm")).to_have_count(0); step("message signalé")
            await a.reload(); await expect(a.locator(".tabs")).to_be_visible(); await a.wait_for_timeout(2500)
            await a.evaluate("window.dispatchEvent(new CustomEvent('dm-go-tab', { detail: 'duo' }))"); ring = a.get_by_role("button", name=re.compile("Story de Bob")).first
            await ring.click(); await a.get_by_test_id("story-report").click(); await a.get_by_role("radio", name="Autre").click(); await a.screenshot(path=str(SHOTS / "st5.png"))
            await a.locator(".confirm .check input").uncheck(); await a.locator(".confirm .btn.bad").click(); await expect(a.get_by_test_id("story-viewer")).to_have_count(0); step("story signalée")
            c = await phone(chef); await expect(c.locator(".tabs")).to_be_visible(); await c.wait_for_timeout(2500)
            async def settings(p):
                await p.evaluate("window.dispatchEvent(new CustomEvent('dm-go-tab', { detail: 'duo' }))"); await p.wait_for_timeout(600)
                await p.get_by_role("button", name=re.compile("Réglages")).first.click()
            await settings(c); rp = c.get_by_test_id("reports"); await rp.scroll_into_view_if_needed(); await expect(rp).to_contain_text("Signalements (2)"); await expect(rp).to_contain_text("t'es une salope"); await c.wait_for_timeout(300); await c.screenshot(path=str(SHOTS / "st6.png"))
            c.on("dialog", lambda d: asyncio.create_task(d.accept()))
            await rp.get_by_role("button", name="Suspendre").first.click(); await expect(rp).to_contain_text("Compte suspendu"); step("l'administrateur voit le contenu et suspend le compte")
            b2 = await phone(); await b2.get_by_role("tab", name="Se connecter").click(); await b2.fill("#email", "bob@x.fr"); await b2.fill("#pw", "motdepasse1"); await b2.get_by_role("button", name="Me connecter").click()
            await expect(b2.locator(".err")).to_contain_text("Compte suspendu"); step("le compte suspendu ne peut plus se connecter")
            await settings(a); await expect(a.get_by_test_id("filter-setting")).to_be_attached(); await a.get_by_role("button", name="Supprimer mon compte").click(); await a.fill("#delpw", "motdepasse1"); await a.screenshot(path=str(SHOTS / "st7.png"))
            await a.get_by_role("button", name="Supprimer définitivement").click(); await expect(a.locator(".gate")).to_be_visible(); step("compte supprimé")
            assert not errors, errors
            ok = True
    finally: srv.terminate()
    print("OK" if ok else "ÉCHEC"); return ok
if __name__ == "__main__": sys.exit(0 if asyncio.run(main()) else 1)
