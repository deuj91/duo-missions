"""« Qui voit ma position »: one switch per person; the friend appears on the map and disappears at once. Also checks that the
functions put aside (shared/features.js) show nowhere. Run after `npm run build`:  python3 test/location_who.py"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3996, "http://localhost:3996"
errors = []

def step(t): print("•", t)

def api(method, path, body=None, token=None):
    req = urllib.request.Request(URL + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"content-type": "application/json", **({"authorization": f"Bearer {token}"} if token else {})})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

async def until(page, js, timeout=15000):
    end = time.time() + timeout / 1000
    while time.time() < end:
        if await page.evaluate(js): return
        await page.wait_for_timeout(200)
    raise AssertionError(f"jamais vrai : {js}")

async def toast(page, *subs, timeout=8000):
    end = time.time() + timeout / 1000
    while time.time() < end:
        if any(all(x in t for x in subs) for t in await page.evaluate("window.__toasts || []")): return
        await page.wait_for_timeout(150)
    raise AssertionError(f"pas de toast {subs}: {await page.evaluate('window.__toasts || []')}")

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k"}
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
            async def phone(who):
                ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR", timezone_id="Asia/Nicosia",
                                           permissions=["geolocation"], geolocation={"latitude": 35.176, "longitude": 33.36})
                await mock_ofm(ctx)
                await ctx.route(re.compile(r"nominatim|commons\.wikimedia|overpass"), lambda r: r.fulfill(json={}))
                p = await ctx.new_page()
                p.on("pageerror", lambda e: errors.append(f"{who}: {e}"))
                p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(f"{who}: {m.text}"))
                await p.add_init_script("""window.__toasts = []; new MutationObserver(() => document.querySelectorAll('.toast').forEach(t => window.__toasts.includes(t.innerText) || window.__toasts.push(t.innerText))).observe(document, {subtree: true, childList: true, characterData: true})""")
                return ctx, p
            cm, moi = await phone("moi"); cl, lea = await phone("léa")
            await moi.goto(f"{URL}/demo?key=k"); await lea.goto(f"{URL}/demo?key=k&as=lea")
            await expect(moi.locator(".tabs")).to_be_visible(); await expect(lea.locator(".tabs")).to_be_visible()
            mtok = await moi.evaluate("localStorage.dm_token"); ltok = await lea.evaluate("localStorage.dm_token")
            me_id = api("GET", "/api/state", None, mtok)[1]["me"]["id"]; lea_id = api("GET", "/api/state", None, ltok)[1]["me"]["id"]
            otok = api("POST", "/api/auth/register", {"birthYear": 1994, "email": "oujdi@test.fr", "password": "motdepasse1", "name": "Oujdi"})[1]["token"]
            assert api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, mtok)[1]["code"]}, otok)[0] == 201
            oid = api("GET", "/api/state", None, otok)[1]["me"]["id"]
            oc, oujdi = await phone("oujdi")
            await oujdi.goto(URL); await oujdi.evaluate(f"localStorage.setItem('dm_token', '{otok}')"); await oujdi.goto(URL)
            await expect(oujdi.locator(".mapview .map")).to_have_attribute("data-ready", "1", timeout=20000)
            assert api("PATCH", "/api/me", {"shareLocation": True}, mtok)[0] == 200
            await moi.reload(); await expect(moi.locator(".mapview .map")).to_have_attribute("data-ready", "1", timeout=20000)
            pin = oujdi.get_by_test_id("friend-pin")
            step("Par défaut : mon couple me voit, mon ami non")
            await moi.wait_for_timeout(2500)
            st = api("GET", "/api/state", None, ltok)[1]; assert st["partner"]["location"], st["partner"]
            await expect(pin).to_have_count(0)
            step("Réglages › Qui voit ma position : j'active mon ami")
            await moi.get_by_role("button", name=re.compile("Réglages")).first.click()
            await expect(moi.get_by_text("Partager ma position en direct")).to_be_visible()
            await moi.get_by_test_id("loc-who-open").scroll_into_view_if_needed()
            await moi.screenshot(path=str(SHOTS / "loc_set.png"))
            await moi.get_by_test_id("loc-who-open").click()
            lst = moi.get_by_test_id("loc-who"); await expect(lst.get_by_role("switch")).to_have_count(2)
            sw = lst.get_by_role("switch", name=re.compile("Oujdi")); lsw = lst.get_by_role("switch", name=re.compile("Léa"))
            await expect(sw).to_have_attribute("aria-checked", "false"); await expect(lsw).to_have_attribute("aria-checked", "true")
            await sw.click(); await expect(sw).to_have_attribute("aria-checked", "true")
            await moi.wait_for_timeout(500); await moi.screenshot(path=str(SHOTS / "loc_who.png"))
            await expect(pin).to_have_count(1, timeout=8000); await expect(pin).to_contain_text("Moi")
            await oujdi.wait_for_timeout(500); await oujdi.screenshot(path=str(SHOTS / "loc_friend_map.png"))
            step("Je coupe : il ne me voit plus, tout de suite ; pareil pour mon couple")
            await sw.click(); await expect(pin).to_have_count(0, timeout=5000)
            await lsw.click(); await expect(lsw).to_have_attribute("aria-checked", "false")
            await expect(lea.locator(".mate-wrap")).to_have_count(0, timeout=5000)
            assert api("GET", "/api/state", None, ltok)[1]["partner"]["location"] is None
            step("Les fonctions mises de côté n'apparaissent plus")
            bad = re.compile(r"roue du jour|fidélité|taxi|livraison|à mi-chemin|carnet de voyage|sondage|prochain événement|palier (argent|or|diamant)", re.I)
            await moi.goto(URL); await expect(moi.locator(".tabs")).to_be_visible()
            for tab in ["Nous", "Collection", "Compagnon", "Missions"]:
                if tab == "Nous":
                    await moi.get_by_test_id("people-btn").click(); await moi.get_by_test_id("open-nous").click()
                else: await moi.locator(".tabs [role=tab]", has_text=tab).first.click()
                await moi.wait_for_timeout(2500)
                t = await moi.locator("main.views > .view:not(.off)").inner_text(); m = bad.search(t); assert not m, (tab, m)
                await moi.screenshot(path=str(SHOTS / f"light_{tab}.png"), full_page=False)
            await moi.get_by_role("button", name=re.compile("Réglages")).first.click(); await moi.wait_for_timeout(800)
            t = await moi.locator("body").inner_text(); m = bad.search(t); assert not m, m
            ok = True
            await br.close()
    finally:
        srv.terminate()
    assert ok and not errors, errors
    print("\nOK : position partagée personne par personne ; appli allégée.")

asyncio.run(main())
