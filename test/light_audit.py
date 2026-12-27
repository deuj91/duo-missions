"""Light theme: axe colour contrast on the main screens, plus screenshots. Run after `npm run build`: python3 test/light_audit.py"""
import asyncio, json, os, re, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(__file__).resolve().parent / "screens"
AXE = (ROOT / "node_modules" / "axe-core" / "axe.min.js").read_text()
PORT, URL = 3996, "http://localhost:3996"
def api(method, path, body=None, token=None):
    req = urllib.request.Request(URL + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"content-type": "application/json", **({"authorization": f"Bearer {token}"} if token else {})})
    with urllib.request.urlopen(req) as r: return json.loads(r.read() or b"{}")
bad = []
async def audit(p, name, theme):
    await p.wait_for_timeout(450)
    if not await p.evaluate("!!window.axe"): await p.evaluate(AXE)
    r = await p.evaluate("""async () => { const r = await axe.run(document, { resultTypes: ['violations'], runOnly: ['color-contrast'] });
      return r.violations.flatMap(v => v.nodes.map(n => n.target.join(' ') + ' :: ' + (n.any[0]?.message || '').slice(0, 140))); }""")
    for x in r: bad.append(f"[{theme}/{name}] {x}")
    await p.screenshot(path=str(SHOTS / f"la-{theme}-{name}.png"))
async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
        except Exception: time.sleep(0.2)
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            themes = sys.argv[1:] or ["light"]
            for theme in themes:
                ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR",
                                           permissions=["geolocation"], geolocation={"latitude": 35.176, "longitude": 33.36})
                await mock_ofm(ctx)
                await ctx.route(re.compile(r"nominatim|commons\.wikimedia|overpass"), lambda r: r.fulfill(json={}))
                await ctx.add_init_script(f"localStorage.setItem('loove_theme', '{theme}')")
                p = await ctx.new_page()
                await p.goto(f"{URL}/demo?key=k"); await expect(p.locator(".tabs")).to_be_visible()
                tok = await p.evaluate("localStorage.dm_token"); st = api("GET", "/api/state", None, tok)
                otok = api("POST", "/api/auth/register", {"birthYear": 1994, "email": f"o{theme}@t.fr", "password": "motdepasse1", "name": "Oujdi"})["token"]
                api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, tok)["code"]}, otok)
                g = api("POST", "/api/circles", {"name": "Potes", "members": [st["partner"]["id"], api("GET", "/api/state", None, otok)["me"]["id"]]}, tok)
                api("POST", "/api/polls", {"circleId": g["id"] if "id" in g else g["circle"]["id"], "question": "Quel soir ?", "options": ["Vendredi", "Samedi"]}, tok)
                api("POST", "/api/lists", {"scope": f"couple:{st['couple']['id']}", "text": "Lait"}, tok)
                await p.reload(); await expect(p.locator(".tabs")).to_be_visible()
                await audit(p, "carte", theme)
                await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click(); await audit(p, "duo", theme)
                await p.get_by_role("button", name=re.compile("Liste de courses")).click(); await p.get_by_role("button", name=re.compile("Liste de courses")).scroll_into_view_if_needed(); await audit(p, "liste", theme)
                await p.locator(".tabs [role=tab]", has_text="Missions").click(); await audit(p, "missions", theme)
                await p.get_by_role("tab", name="Passées").click(); await audit(p, "missions-passees", theme)
                await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click()
                await p.get_by_test_id("parcours-succes").click(); await p.locator("[data-fold=progress]").scroll_into_view_if_needed(); await audit(p, "progres", theme)
                await p.locator(".tabs [role=tab]", has_text="Carte").click(); await p.locator(".ctl.layers").click(); await audit(p, "calques", theme); await p.locator(".ctl.layers").click()
                await p.locator(".fab.add").click(); await p.locator(".more-opts > summary").click(); await audit(p, "creer", theme); await p.keyboard.press("Escape")
                await p.get_by_test_id("people-btn").click(); await audit(p, "proches", theme)
                m = p.locator("#people-menu")
                await m.get_by_role("button", name=re.compile("Sondages du cercle")).first.click(); await audit(p, "sondages", theme)
                await m.get_by_role("button", name="Fermer le menu").click()
                await p.get_by_test_id("people-btn").click(); await m.get_by_role("button", name=re.compile("Je rentre")).click(); await audit(p, "jerentre", theme)
                await m.get_by_role("button", name="Fermer le menu").click()
                await p.get_by_role("button", name="Réglages", exact=True).click(); await audit(p, "reglages", theme)
                await p.keyboard.press("Escape")
                await p.locator(".chatbtn").click(); await audit(p, "chat", theme)
                await p.get_by_role("dialog", name="Discussions").get_by_test_id("conv").first.click()
                await p.get_by_role("button", name="Fond d'écran de la discussion").click(); await audit(p, "fond", theme)
                await p.get_by_role("radio", name="Plage").click(); await p.get_by_role("button", name="Fermer le choix du fond").click(); await audit(p, "chat-fond", theme)
                await ctx.close()
    finally:
        srv.terminate()
    print("\n".join(bad) or "contraste OK"); print(len(bad), "problèmes")
asyncio.run(main())
